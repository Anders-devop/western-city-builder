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

const MUTE_KEY = "western-city-builder-mute";

type AmbienceKind = "none" | "town" | "dungeon";

interface AmbienceHandles {
  stop: () => void;
  filter?: BiquadFilterNode;
  gain?: GainNode;
}

function readMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeMuted(muted: boolean): void {
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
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
  private muted = readMuted();
  private ambience: AmbienceHandles | null = null;
  private ambienceKind: AmbienceKind = "none";
  private townPeriod: TownPeriod = "day";
  private unlocked = false;
  /** Throttle rapid SFX so phone CPU / ears stay calm. */
  private lastSfxAt = 0;

  /** Call from first user gesture (Boot tap) so mobile browsers allow sound. */
  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    this.unlocked = true;
    this.applyMuteGain();
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    writeMuted(muted);
    this.applyMuteGain();
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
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

  /** Quiet whoosh on melee swing. */
  swingSfx(): void {
    if (!this.allowSfx(70)) return;
    this.playTone({
      freq: 420,
      dur: 0.08,
      type: "triangle",
      peak: 0.05,
      slide: -280,
    });
  }

  /** Soft hit tick when an enemy takes damage. */
  hitSfx(): void {
    if (!this.allowSfx(40)) return;
    this.playTone({
      freq: 180,
      dur: 0.06,
      type: "square",
      peak: 0.04,
      slide: -80,
    });
  }

  /** Bright little cue for chest / kill loot (never loud). */
  lootSfx(): void {
    if (!this.allowSfx(90)) return;
    this.playTone({
      freq: 520,
      dur: 0.07,
      type: "sine",
      peak: 0.06,
      slide: 80,
    });
    window.setTimeout(() => {
      this.playTone({
        freq: 780,
        dur: 0.1,
        type: "sine",
        peak: 0.05,
        slide: 40,
      });
    }, 55);
  }

  // --- internals ---

  private allowSfx(minGapMs: number): boolean {
    const now = performance.now();
    if (now - this.lastSfxAt < minGapMs) return false;
    this.lastSfxAt = now;
    return true;
  }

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
    if (!ctx || !bus || this.muted) return;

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
      this.ambienceBus.gain.value = 1;
      this.sfxBus.gain.value = 1;
      this.ambienceBus.connect(this.master);
      this.sfxBus.connect(this.master);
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
    this.master.gain.linearRampToValueAtTime(this.muted ? 0 : 1, now + 0.08);
  }
}

/** Shared singleton — scenes call this; Boot unlocks on first tap. */
export const GameAudio = new GameAudioController();
