/**
 * Procedural background music. A tiny lookahead sequencer plays two original
 * loops written as data: a dusty town theme (A minor, plucked guitar + harmonica)
 * and a sparse, echoing Cave theme (D phrygian drone). No samples.
 */

export type MusicKind = "town" | "forest" | "cave" | "fight";

const midi = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);

interface Voice {
  ctx: AudioContext;
  out: AudioNode;
  noise: AudioBuffer;
}

/** Short filtered noise tick: hi-hat / snare / shaker. */
function tick(v: Voice, t: number, peak: number, filter: BiquadFilterType, freq: number, dur: number): void {
  const src = v.ctx.createBufferSource();
  src.buffer = v.noise;
  const f = v.ctx.createBiquadFilter();
  f.type = filter;
  f.frequency.value = freq;
  const g = v.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f);
  f.connect(g);
  g.connect(v.out);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
  src.onended = () => {
    src.disconnect();
    f.disconnect();
    g.disconnect();
  };
}

function pluck(v: Voice, note: number, t: number, peak: number, dur = 0.5): void {
  const f = midi(note);
  const osc = v.ctx.createOscillator();
  const lp = v.ctx.createBiquadFilter();
  const g = v.ctx.createGain();
  osc.type = "sawtooth";
  osc.frequency.value = f;
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(Math.min(5000, f * 6), t);
  lp.frequency.exponentialRampToValueAtTime(Math.max(200, f * 1.3), t + dur * 0.6);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(lp);
  lp.connect(g);
  g.connect(v.out);
  osc.start(t);
  osc.stop(t + dur + 0.05);
  osc.onended = () => {
    osc.disconnect();
    lp.disconnect();
    g.disconnect();
  };
}

function harmonica(v: Voice, note: number, t: number, len: number, peak: number): void {
  const f = midi(note);
  const osc = v.ctx.createOscillator();
  const osc2 = v.ctx.createOscillator();
  const lfo = v.ctx.createOscillator();
  const lfoG = v.ctx.createGain();
  const lp = v.ctx.createBiquadFilter();
  const g = v.ctx.createGain();
  osc.type = "sawtooth";
  osc2.type = "square";
  osc.frequency.value = f;
  osc2.frequency.value = f * 1.004; // slight beating, reedy
  lfo.frequency.value = 5.2;
  lfoG.gain.value = f * 0.006;
  lfo.connect(lfoG);
  lfoG.connect(osc.frequency);
  lfoG.connect(osc2.frequency);
  lp.type = "lowpass";
  lp.frequency.value = 2200;
  lp.Q.value = 1.2;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.07);
  g.gain.setValueAtTime(peak * 0.8, t + len - 0.08);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.1);
  osc.connect(lp);
  osc2.connect(lp);
  lp.connect(g);
  g.connect(v.out);
  const end = t + len + 0.15;
  for (const o of [osc, osc2, lfo]) {
    o.start(t);
    o.stop(end);
  }
  osc.onended = () => {
    for (const n of [osc, osc2, lfo, lfoG, lp, g]) n.disconnect();
  };
}

function pad(v: Voice, note: number, t: number, len: number, peak: number): void {
  const osc = v.ctx.createOscillator();
  const lp = v.ctx.createBiquadFilter();
  const g = v.ctx.createGain();
  osc.type = "triangle";
  osc.frequency.value = midi(note);
  lp.type = "lowpass";
  lp.frequency.value = 500;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + len * 0.45);
  g.gain.linearRampToValueAtTime(0.0001, t + len);
  osc.connect(lp);
  lp.connect(g);
  g.connect(v.out);
  osc.start(t);
  osc.stop(t + len + 0.05);
  osc.onended = () => {
    osc.disconnect();
    lp.disconnect();
    g.disconnect();
  };
}

function thump(v: Voice, t: number, peak: number): void {
  const osc = v.ctx.createOscillator();
  const g = v.ctx.createGain();
  osc.frequency.setValueAtTime(70, t);
  osc.frequency.exponentialRampToValueAtTime(38, t + 0.25);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  osc.connect(g);
  g.connect(v.out);
  osc.start(t);
  osc.stop(t + 0.35);
  osc.onended = () => {
    osc.disconnect();
    g.disconnect();
  };
}

interface Track {
  bpm: number;
  /** Eighth-note steps in one full loop. */
  steps: number;
  /** Called once per eighth note. */
  step(i: number, t: number, eighth: number, v: Voice): void;
}

// ---- Town: G major, bright and bouncy, 8 bars ----

interface Chord {
  root: number;
  fifth: number;
  strum: number[];
}
const G_: Chord = { root: 43, fifth: 50, strum: [59, 62, 67] };
const C_: Chord = { root: 48, fifth: 55, strum: [60, 64, 67] };
const D_: Chord = { root: 50, fifth: 57, strum: [62, 66, 69] };
const TOWN_CHORDS: Chord[] = [G_, C_, G_, D_, G_, C_, D_, G_];

/** Harmonica melody: [startEighth, midi, lengthInEighths]. */
const TOWN_MELODY: Array<[number, number, number]> = [
  [0, 74, 2], [2, 71, 1], [3, 74, 1], [4, 76, 4],
  [8, 79, 2], [10, 76, 2], [12, 74, 2], [14, 72, 2],
  [16, 71, 2], [18, 74, 2], [20, 79, 3], [23, 76, 1],
  [24, 74, 3], [27, 69, 1], [28, 74, 4],
  [32, 74, 2], [34, 71, 1], [35, 74, 1], [36, 76, 2], [38, 79, 2],
  [40, 79, 2], [42, 76, 2], [44, 72, 2], [46, 76, 2],
  [48, 74, 2], [50, 78, 2], [52, 74, 2], [54, 69, 2],
  [56, 74, 2], [58, 71, 2], [60, 67, 4],
];
const TOWN_AT = new Map(TOWN_MELODY.map((m) => [m[0], m] as const));

const TOWN: Track = {
  bpm: 116,
  steps: 64,
  step(i, t, eighth, v) {
    const s = i % 8;
    const c = TOWN_CHORDS[Math.floor(i / 8)]!;
    // Boom-chick: bass on 1 and 3, strum on the off-beats, shaker on every eighth.
    if (s === 0) pluck(v, c.root, t, 0.17, 0.5);
    if (s === 4) pluck(v, c.fifth, t, 0.14, 0.45);
    if (s === 2 || s === 6) {
      c.strum.forEach((n, k) => pluck(v, n, t + k * 0.01, 0.05, 0.25));
    }
    tick(v, t, s % 2 ? 0.02 : 0.035, "highpass", 6000, 0.04);
    const m = TOWN_AT.get(i);
    if (m) harmonica(v, m[1], t, m[2] * eighth * 0.92, 0.055);
  },
};

// ---- Forest: D major, light picked arpeggios + whistle-like lead ----

interface ArpChord {
  bass: number;
  tones: number[];
}
const FD: ArpChord = { bass: 38, tones: [57, 62, 66] };
const FA: ArpChord = { bass: 45, tones: [57, 61, 64] };
const FG: ArpChord = { bass: 43, tones: [59, 62, 67] };
const FB: ArpChord = { bass: 47, tones: [59, 62, 66] };
const FOREST_CHORDS: ArpChord[] = [FD, FA, FG, FA, FD, FB, FG, FA];
const FOREST_MELODY: Array<[number, number, number]> = [
  [0, 78, 2], [2, 81, 2], [4, 78, 2], [6, 74, 2],
  [8, 76, 2], [10, 73, 2], [12, 76, 4],
  [16, 74, 2], [18, 79, 2], [20, 78, 2], [22, 74, 2],
  [24, 76, 3], [27, 73, 1], [28, 69, 4],
  [32, 81, 2], [34, 78, 2], [36, 74, 4],
  [40, 78, 2], [42, 74, 2], [44, 71, 2], [46, 74, 2],
  [48, 79, 2], [50, 78, 2], [52, 74, 2], [54, 71, 2],
  [56, 73, 2], [58, 76, 2], [60, 81, 4],
];
const FOREST_AT = new Map(FOREST_MELODY.map((m) => [m[0], m] as const));
const ARP_PATTERN = [-1, 0, 1, 2, -2, 2, 1, 0];

const FOREST: Track = {
  bpm: 100,
  steps: 64,
  step(i, t, eighth, v) {
    const c = FOREST_CHORDS[Math.floor(i / 8)]!;
    const a = ARP_PATTERN[i % 8]!;
    if (a === -1) pluck(v, c.bass, t, 0.15, 0.5);
    else if (a === -2) pluck(v, c.bass + 7, t, 0.11, 0.4);
    else pluck(v, c.tones[a]!, t, 0.06, 0.32);
    if (i % 8 === 4) tick(v, t, 0.03, "bandpass", 3500, 0.05);
    const m = FOREST_AT.get(i);
    if (m) harmonica(v, m[1] + 0, t, m[2] * eighth * 0.9, 0.035);
  },
};

// ---- Fight: A minor, fast, drums + bass + stabs ----

const FIGHT_ROOTS = [33, 33, 29, 31, 33, 33, 38, 40];
const BASS_PATTERN = [0, 0, 12, 0, 0, 0, 12, 7];
const FIGHT: Track = {
  bpm: 148,
  steps: 64,
  step(i, t, eighth, v) {
    const s = i % 8;
    const bar = Math.floor(i / 8);
    const root = FIGHT_ROOTS[bar]!;
    pluck(v, root + BASS_PATTERN[s]!, t, 0.13, 0.22);
    if (s === 0 || s === 4) thump(v, t, 0.24);
    if (s === 2 || s === 6) tick(v, t, 0.1, "bandpass", 1800, 0.12);
    tick(v, t, 0.025, "highpass", 7000, 0.03);
    if (s === 3 || s === 7) {
      [root + 24, root + 27, root + 31].forEach((n) => pluck(v, n, t, 0.04, 0.18));
    }
    if (bar % 2 === 0) {
      const riff: Array<[number, number, number]> = [[0, 76, 2], [2, 76, 1], [3, 79, 1], [4, 81, 3]];
      for (const [at, n, len] of riff) if (s === at) harmonica(v, n, t, len * eighth * 0.9, 0.045);
    }
  },
};

// ---- Cave: D phrygian, drone + sparse bells, 8 bars at a crawl ----

const CAVE_NOTES = [62, 63, 65, 67, 69]; // D Eb F G A
const CAVE: Track = {
  bpm: 54,
  steps: 64,
  step(i, t, eighth, v) {
    if (i % 32 === 0) {
      pad(v, 38, t, eighth * 32, 0.13); // D2
      pad(v, 45, t, eighth * 32, 0.09); // A2
    }
    if (i === 16 || i === 48) pad(v, 39, t, eighth * 16, 0.07); // Eb2 shade
    if (i % 8 === 0) thump(v, t, i % 16 === 0 ? 0.2 : 0.1);
    // Deterministic sparse "bells" so the loop is stable, not random.
    const bellAt = [6, 13, 21, 22, 29, 38, 45, 53, 54, 61];
    if (bellAt.includes(i)) {
      const n = CAVE_NOTES[(i * 7 + 3) % CAVE_NOTES.length]! + (i % 3 === 0 ? 12 : 0);
      pluck(v, n, t, 0.05, 1.4);
    }
  },
};

const TRACKS: Record<MusicKind, Track> = { town: TOWN, forest: FOREST, cave: CAVE, fight: FIGHT };

/** Plays one looping track through its own gain so it can fade in/out. */
export class MusicPlayer {
  private timer: number | null = null;
  private nextTime = 0;
  private stepIdx = 0;
  private readonly out: GainNode;
  private readonly voice: Voice;
  private echo: DelayNode | null = null;

  constructor(
    private readonly ctx: AudioContext,
    destination: AudioNode,
    readonly kind: MusicKind,
    noise: AudioBuffer,
  ) {
    this.out = ctx.createGain();
    this.out.gain.value = 0.0001;
    this.out.connect(destination);
    let voiceOut: AudioNode = this.out;
    if (kind === "cave") {
      // Cheap cave reverb: feedback delay.
      const d = ctx.createDelay(1);
      d.delayTime.value = 0.42;
      const fb = ctx.createGain();
      fb.gain.value = 0.42;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 1400;
      const dry = ctx.createGain();
      dry.connect(this.out);
      dry.connect(d);
      d.connect(lp);
      lp.connect(fb);
      fb.connect(d);
      lp.connect(this.out);
      this.echo = d;
      voiceOut = dry;
    }
    this.voice = { ctx, out: voiceOut, noise };
  }

  start(): void {
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(0.0001, now);
    this.out.gain.linearRampToValueAtTime(1, now + 1.2);
    this.nextTime = now + 0.12;
    this.stepIdx = 0;
    const tick = () => {
      const track = TRACKS[this.kind];
      const eighth = 60 / track.bpm / 2;
      while (this.nextTime < this.ctx.currentTime + 0.35) {
        track.step(this.stepIdx, this.nextTime, eighth, this.voice);
        this.stepIdx = (this.stepIdx + 1) % track.steps;
        this.nextTime += eighth;
      }
    };
    tick();
    this.timer = window.setInterval(tick, 60);
  }

  /** Fade out, then free the nodes. */
  stop(): void {
    if (this.timer != null) window.clearInterval(this.timer);
    this.timer = null;
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(this.out.gain.value, now);
    this.out.gain.linearRampToValueAtTime(0.0001, now + 0.8);
    window.setTimeout(() => {
      this.out.disconnect();
      this.echo?.disconnect();
    }, 3500);
  }
}
