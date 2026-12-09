/**
 * B4 — lightweight procedural audio for Dustwell (Web Audio API).
 *
 * Town: filtered wind bed (day/evening/night timbre).
 * Dungeon: quiet canyon rumble + enter/boss stings + soft combat/loot cues.
 *
 * No asset files (license-clear). Volumes stay under UI. Mute persists in
 * localStorage (DEBUG toggle) and survives save wipe.
 */

import type { TownPeriod } from "../systems/townTime";
import { MusicPlayer, type MusicKind, type MusicPeriod } from "./music";
import { SFX, SFX_GAP_MS, type SfxName } from "./sfx";

const MUTE_KEY = "western-city-builder-mute";
const MODE_KEY = "western-city-builder-audio";

/** full = music + effects, sfx = effects only, off = silent. */
export type AudioMode = "full" | "sfx" | "off";
const MODE_ORDER: AudioMode[] = ["full", "sfx", "off"];

type AmbienceKind = "none" | "town" | "dungeon";

interface AmbienceHandles {
  stop: () => void;
  filter?: BiquadFilterNode;
  gain?: GainNode;
}

function readMode(): AudioMode {
  try {
    const m = window.localStorage.getItem(MODE_KEY);
    if (m === "full" || m === "sfx" || m === "off") return m;
    // Older saves only stored a mute flag.
    return window.localStorage.getItem(MUTE_KEY) === "1" ? "off" : "full";
  } catch {
    return "full";
  }
}

function writeMode(mode: AudioMode): void {
  try {
    window.localStorage.setItem(MODE_KEY, mode);
    window.localStorage.setItem(MUTE_KEY, mode === "off" ? "1" : "0");
  } catch {
    /* private mode / quota — ignore */
  }
}

/** Fill a buffer with soft noise (not harsh white). */
function fillSoftNoise(buf: AudioBuffer): void {
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const data = buf.getChannelData(ch);
    let prev = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      // Light pink-ish filter so phone speakers don't hiss
      prev = prev * 0.92 + white * 0.08;
      data[i] = prev * 2.2;
    }
  }
}

class GameAudioController {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private mode: AudioMode = readMode();
  private musicBus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private music: MusicPlayer | null = null;
  private wantedMusic: MusicKind | null = null;
  private inCombat = false;
  private combatUntil = 0;
  private lastPlayed = new Map<SfxName, number>();
  private ambience: AmbienceHandles | null = null;
  private ambienceKind: AmbienceKind = "none";
  private townPeriod: TownPeriod = "day";
  private unlocked = false;

  /** Call from first user gesture (Boot tap) so mobile browsers allow sound. */
  unlock(): void {
    // iOS: use the "playback" session so the ring/silent switch doesn't mute
    // Web Audio (it otherwise does), and keep a silent <audio> element alive.
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = "playback";
    } catch {
      /* unsupported */
    }
    this.startSilentElement();
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.unlocked = true;
    const state = ctx.state as string;
    if (state === "suspended" || state === "interrupted") {
      void ctx.resume();
    }
    // Playing one silent sample inside the gesture fully unlocks old WebKit.
    const b = ctx.createBuffer(1, 1, ctx.sampleRate);
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.connect(ctx.destination);
    src.start(0);
    this.applyMuteGain();
    this.syncMusic();
  }

  /** Any tap keeps retrying the unlock until the context is really running. */
  constructor() {
    if (typeof window === "undefined") return;
    const retry = () => {
      this.unlock();
      if (this.ctx?.state === "running") {
        for (const ev of ["pointerdown", "touchend", "click", "keydown"]) {
          window.removeEventListener(ev, retry, true);
        }
      }
    };
    for (const ev of ["pointerdown", "touchend", "click", "keydown"]) {
      window.addEventListener(ev, retry, true);
    }
  }

  private silentEl: HTMLAudioElement | null = null;
  private startSilentElement(): void {
    if (this.silentEl) return;
    try {
      // 0.1s of silence as a WAV data URI, looped.
      const n = 800;
      const buf = new ArrayBuffer(44 + n * 2);
      const v = new DataView(buf);
      const w = (o: number, t: string) => {
        for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i));
      };
      w(0, "RIFF");
      v.setUint32(4, 36 + n * 2, true);
      w(8, "WAVEfmt ");
      v.setUint32(16, 16, true);
      v.setUint16(20, 1, true);
      v.setUint16(22, 1, true);
      v.setUint32(24, 8000, true);
      v.setUint32(28, 16000, true);
      v.setUint16(32, 2, true);
      v.setUint16(34, 16, true);
      w(36, "data");
      v.setUint32(40, n * 2, true);
      const el = new Audio(URL.createObjectURL(new Blob([buf], { type: "audio/wav" })));
      el.loop = true;
      el.volume = 0.01;
      this.silentEl = el;
      void el.play().catch(() => {
        this.silentEl = null;
      });
    } catch {
      /* ignore */
    }
  }

  isMuted(): boolean {
    return this.mode === "off";
  }

  getMode(): AudioMode {
    return this.mode;
  }

  setMode(mode: AudioMode): void {
    this.mode = mode;
    writeMode(mode);
    this.applyMuteGain();
    this.syncMusic();
  }

  /** HUD speaker: music + effects → effects only → silent → … */
  cycleMode(): AudioMode {
    const next = MODE_ORDER[(MODE_ORDER.indexOf(this.mode) + 1) % MODE_ORDER.length]!;
    this.setMode(next);
    return next;
  }

  setMuted(muted: boolean): void {
    this.setMode(muted ? "off" : "full");
  }

  toggleMute(): boolean {
    this.setMuted(!this.isMuted());
    return this.isMuted();
  }

  /** Loop the town or Cave theme. Safe to call every scene start. */
  playMusic(kind: MusicKind): void {
    this.wantedMusic = kind;
    this.syncMusic();
  }

  /**
   * Scenes call this each frame with "is an enemy close?". Fight music starts at
   * once and lingers a few seconds after the last threat so it doesn't flap.
   */
  noteCombat(near: boolean): void {
    if (!near) return;
    this.combatUntil = performance.now() + 3500;
    if (!this.inCombat) {
      this.inCombat = true;
      this.syncMusic();
      this.watchCombat();
    }
  }

  private watchCombat(): void {
    window.setTimeout(() => {
      if (performance.now() >= this.combatUntil) {
        this.inCombat = false;
        this.syncMusic();
      } else {
        this.watchCombat();
      }
    }, 500);
  }

  stopMusic(): void {
    this.wantedMusic = null;
    this.syncMusic();
  }

  /** Play a named effect (throttled per cue). */
  play(name: SfxName): void {
    if (this.mode === "off") return;
    const now = performance.now();
    const last = this.lastPlayed.get(name) ?? -1e9;
    if (now - last < SFX_GAP_MS[name]) return;
    this.lastPlayed.set(name, now);
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.noise) return;
    SFX[name]({ ctx, bus: this.sfxBus, noise: this.noise });
  }

  private syncMusic(): void {
    const base = this.inCombat && this.wantedMusic ? "fight" : this.wantedMusic;
    const want = this.mode === "full" ? base : null;
    if (this.music?.kind === want) return;
    this.music?.stop();
    this.music = null;
    if (!want) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.musicBus) return;
    this.music = new MusicPlayer(ctx, this.musicBus, want, this.noise!, this.townPeriod as MusicPeriod);
    this.music.start();
  }

  /** Soft Dustwell wind — day brighter, night darker/quieter. */
  playTownAmbience(period: TownPeriod = "day"): void {
    this.townPeriod = period;
    if (this.ambienceKind === "town" && this.ambience) {
      this.applyTownPeriodGains();
      return;
    }
    this.stopAmbience();
    const ctx = this.ensureContext();
    if (!ctx || !this.ambienceBus) return;

    const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    fillSoftNoise(noiseBuf);

    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 0.65;

    const gain = ctx.createGain();
    gain.gain.value = 0.0001;

    // Slow LFO for gusts
    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ambienceBus);

    src.start();
    lfo.start();

    this.ambienceKind = "town";
    this.ambience = {
      filter,
      gain,
      stop: () => {
        try {
          src.stop();
          lfo.stop();
        } catch {
          /* already stopped */
        }
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
        lfo.disconnect();
        lfoGain.disconnect();
      },
    };

    this.applyTownPeriodGains(true);
  }

  /** Retune town wind when Day → Evening → Night (or DEBUG pin). */
  setTownPeriod(period: TownPeriod): void {
    this.townPeriod = period;
    this.music?.setPeriod(period as MusicPeriod);
    if (this.ambienceKind === "town") this.applyTownPeriodGains();
  }

  /** Quiet canyon bed under combat — stays below UI / toasts. */
  playDungeonAmbience(): void {
    if (this.ambienceKind === "dungeon" && this.ambience) return;
    this.stopAmbience();
    const ctx = this.ensureContext();
    if (!ctx || !this.ambienceBus) return;

    const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    fillSoftNoise(noiseBuf);

    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 220;
    filter.Q.value = 0.5;

    const gain = ctx.createGain();
    gain.gain.value = 0.0001;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ambienceBus);
    src.start();

    // Occasional soft drip (scheduled, not a UI label)
    let dripTimer: number | null = null;
    const scheduleDrip = () => {
      dripTimer = window.setTimeout(() => {
        this.playTone({
          freq: 780 + Math.random() * 220,
          dur: 0.09,
          type: "sine",
          peak: 0.035,
          slide: -120,
          bus: "ambience",
        });
        scheduleDrip();
      }, 2800 + Math.random() * 4200);
    };
    scheduleDrip();

    const now = ctx.currentTime;
    gain.gain.linearRampToValueAtTime(0.045, now + 0.8);

    this.ambienceKind = "dungeon";
    this.ambience = {
      stop: () => {
        if (dripTimer != null) window.clearTimeout(dripTimer);
        try {
          src.stop();
        } catch {
          /* already stopped */
        }
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      },
    };
  }

  stopAmbience(): void {
    if (this.ambience) {
      this.ambience.stop();
      this.ambience = null;
    }
    this.ambienceKind = "none";
  }

  /** Short western-tinged sting when entering the Cave. */
  caveEnterSting(): void {
    this.playChord([110, 165, 220], 0.55, 0.12, "triangle");
  }

  /** Stronger sting when a milestone boss appears. */
  bossAppearSting(): void {
    this.playChord([82, 110, 164], 0.7, 0.16, "sawtooth");
    window.setTimeout(() => {
      this.playTone({
        freq: 55,
        dur: 0.45,
        type: "sine",
        peak: 0.1,
        slide: -20,
      });
    }, 120);
  }

  swingSfx(): void {
    this.play("swing");
  }

  hitSfx(): void {
    this.play("hit");
  }

  lootSfx(): void {
    this.play("loot");
  }

  // --- internals ---

  private applyTownPeriodGains(fadeIn = false): void {
    const filter = this.ambience?.filter;
    const gain = this.ambience?.gain;
    if (!filter || !gain || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Day: brighter air. Evening: warmer. Night: hush + lower band.
    const byPeriod: Record<
      TownPeriod,
      { freq: number; vol: number }
    > = {
      day: { freq: 920, vol: 0.07 },
      evening: { freq: 640, vol: 0.055 },
      night: { freq: 380, vol: 0.04 },
    };
    const target = byPeriod[this.townPeriod];
    filter.frequency.cancelScheduledValues(now);
    filter.frequency.setValueAtTime(filter.frequency.value, now);
    filter.frequency.linearRampToValueAtTime(target.freq, now + 0.6);

    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(
      target.vol,
      now + (fadeIn ? 1.1 : 0.55),
    );
  }

  private playChord(
    freqs: number[],
    dur: number,
    peak: number,
    type: OscillatorType,
  ): void {
    for (let i = 0; i < freqs.length; i++) {
      this.playTone({
        freq: freqs[i]!,
        dur,
        type,
        peak: peak * (1 - i * 0.15),
        slide: -30 - i * 12,
        delay: i * 0.03,
      });
    }
  }

  private playTone(opts: {
    freq: number;
    dur: number;
    type: OscillatorType;
    peak: number;
    slide?: number;
    delay?: number;
    bus?: "sfx" | "ambience";
  }): void {
    const ctx = this.ensureContext();
    const bus =
      opts.bus === "ambience" ? this.ambienceBus : this.sfxBus;
    if (!ctx || !bus || this.mode === "off") return;

    const osc = ctx.createOscillator();
    osc.type = opts.type;
    const g = ctx.createGain();
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    osc.frequency.setValueAtTime(opts.freq, t0);
    if (opts.slide) {
      osc.frequency.linearRampToValueAtTime(
        Math.max(40, opts.freq + opts.slide),
        t0 + opts.dur,
      );
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(opts.peak, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);

    osc.connect(g);
    g.connect(bus);
    osc.start(t0);
    osc.stop(t0 + opts.dur + 0.02);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.ambienceBus = this.ctx.createGain();
      this.sfxBus = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.ambienceBus.gain.value = 1;
      this.sfxBus.gain.value = 1;
      this.musicBus.gain.value = 0.55; // sits under effects and UI
      this.ambienceBus.connect(this.master);
      this.sfxBus.connect(this.master);
      this.musicBus.connect(this.master);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // Don't burn battery while the tab is in the background.
      document.addEventListener("visibilitychange", () => {
        if (!this.ctx) return;
        if (document.hidden) void this.ctx.suspend();
        else if (this.unlocked) void this.ctx.resume();
      });
      this.master.connect(this.ctx.destination);
      this.applyMuteGain();
    }
    if (this.ctx.state === "suspended" && this.unlocked) {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private applyMuteGain(): void {
    if (!this.master || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(this.mode === "off" ? 0 : 1, now + 0.08);
  }
}

/** Shared singleton — scenes call this; Boot unlocks on first tap. */
export const GameAudio = new GameAudioController();
