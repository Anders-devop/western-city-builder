/**
 * Procedural background music. A tiny lookahead sequencer plays original songs
 * written as data. Each area (town, forest, Cave, fight) has several songs that
 * shuffle, and town/forest songs change with the time of day. No samples.
 */

export type MusicKind = "town" | "forest" | "cave" | "fight";

const midi = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);

export type MusicPeriod = "day" | "evening" | "night";

interface Voice {
  ctx: AudioContext;
  out: AudioNode;
  noise: AudioBuffer;
  /** Live time of day; town and forest songs soften and slow down after dark. */
  period: MusicPeriod;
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

type Note = [start: number, midi: number, len: number];

/** Triad in guitar range from a bass note: placed between MIDI 57 and 68. */
function chord(bass: number, q: "M" | "m") {
  const pcs = [0, q === "M" ? 4 : 3, 7].map((o) => (bass + o) % 12);
  const strum = pcs.map((p) => 57 + (((p - 57) % 12) + 12) % 12).sort((a, b) => a - b);
  return { root: bass, bass, fifth: bass + 7, strum, tones: strum };
}
type Chord = ReturnType<typeof chord>;

/** Melody voice: harmonica by day, softer by evening, a music-box pluck at night. */
function lead(v: Voice, note: number, t: number, len: number, peak: number): void {
  if (v.period === "night") pluck(v, note, t, peak * 1.3, Math.max(0.5, len * 1.4));
  else harmonica(v, note, t, len, v.period === "evening" ? peak * 0.75 : peak);
}

const asMap = (m: Note[]): Map<number, Note> => new Map(m.map((n) => [n[0], n] as const));

/** Bouncy boom-chick folk song (town). */
function folkBoom(bpm: number, chords: Chord[], melody: Note[]): Track {
  const at = asMap(melody);
  return {
    bpm,
    steps: 64,
    step(i, t, eighth, v) {
      const s = i % 8;
      const c = chords[Math.floor(i / 8)]!;
      const night = v.period === "night";
      if (s === 0) pluck(v, c.root, t, 0.17, 0.5);
      if (s === 4) pluck(v, c.fifth, t, 0.14, 0.45);
      if (s === 2 || s === 6) c.strum.forEach((n, k) => pluck(v, n, t + k * 0.01, night ? 0.035 : 0.05, 0.25));
      if (!night) tick(v, t, s % 2 ? 0.02 : 0.035, "highpass", 6000, 0.04);
      const m = at.get(i);
      if (m) lead(v, m[1], t, m[2] * eighth * 0.92, 0.055);
    },
  };
}

/** Light picked-arpeggio folk song (forest). */
function folkArp(bpm: number, chords: Chord[], melody: Note[]): Track {
  const at = asMap(melody);
  const pattern = [-1, 0, 1, 2, -2, 2, 1, 0];
  return {
    bpm,
    steps: 64,
    step(i, t, eighth, v) {
      const c = chords[Math.floor(i / 8)]!;
      const a = pattern[i % 8]!;
      if (a === -1) pluck(v, c.bass, t, 0.15, 0.5);
      else if (a === -2) pluck(v, c.bass + 7, t, 0.11, 0.4);
      else pluck(v, c.tones[a]!, t, v.period === "night" ? 0.045 : 0.06, 0.32);
      if (i % 8 === 4 && v.period !== "night") tick(v, t, 0.03, "bandpass", 3500, 0.05);
      const m = at.get(i);
      if (m) lead(v, m[1], t, m[2] * eighth * 0.9, 0.04);
    },
  };
}

/** Steady-march adventure song (Cave). */
function caveMarch(bpm: number, chords: Chord[], melody: Note[]): Track {
  const at = asMap(melody);
  return {
    bpm,
    steps: 64,
    step(i, t, eighth, v) {
      const s = i % 8;
      const c = chords[Math.floor(i / 8)]!;
      if (s === 0 || s === 4) pluck(v, c.root, t, 0.16, 0.5);
      if (s === 2 || s === 6) pluck(v, c.fifth, t, 0.12, 0.4);
      if (s === 3 || s === 7) c.strum.forEach((n, k) => pluck(v, n, t + k * 0.01, 0.04, 0.25));
      if (s === 0 || s === 4) thump(v, t, 0.12);
      if (s === 2 || s === 6) tick(v, t, 0.04, "bandpass", 1300, 0.06);
      const m = at.get(i);
      if (m) {
        pluck(v, m[1], t, 0.075, Math.max(0.45, m[2] * eighth * 1.3));
        harmonica(v, m[1], t, m[2] * eighth * 0.9, 0.022);
      }
    },
  };
}

// ---- Chiptune helpers (fight theme) ----

const pulseWaves = new WeakMap<AudioContext, Map<number, PeriodicWave>>();
function pulseWave(ctx: AudioContext, duty: number): PeriodicWave {
  let m = pulseWaves.get(ctx);
  if (!m) pulseWaves.set(ctx, (m = new Map()));
  let w = m.get(duty);
  if (!w) {
    const n = 32;
    const real = new Float32Array(n);
    const imag = new Float32Array(n);
    for (let k = 1; k < n; k++) real[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
    w = ctx.createPeriodicWave(real, imag);
    m.set(duty, w);
  }
  return w;
}

/** NES-style pulse-wave voice with a snappy envelope. */
function chip(v: Voice, note: number, t: number, len: number, peak: number, duty = 0.25): void {
  const osc = v.ctx.createOscillator();
  const g = v.ctx.createGain();
  osc.setPeriodicWave(pulseWave(v.ctx, duty));
  osc.frequency.value = midi(note);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.004);
  g.gain.setValueAtTime(peak * 0.7, t + Math.max(0.01, len * 0.5));
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  osc.connect(g);
  g.connect(v.out);
  osc.start(t);
  osc.stop(t + len + 0.02);
  osc.onended = () => {
    osc.disconnect();
    g.disconnect();
  };
}

function triBass(v: Voice, note: number, t: number, len: number, peak: number): void {
  const osc = v.ctx.createOscillator();
  const g = v.ctx.createGain();
  osc.type = "triangle";
  osc.frequency.value = midi(note);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  osc.connect(g);
  g.connect(v.out);
  osc.start(t);
  osc.stop(t + len + 0.02);
  osc.onended = () => {
    osc.disconnect();
    g.disconnect();
  };
}

/** Chiptune western-rock fight song: gallop bass, pulse arps, drums, twangy riff. */
function fightSong(
  bpm: number,
  chords: Array<{ root: number; tones: number[] }>,
  riffA: Note[],
  riffB: Note[],
  riffEnd: Note[],
): Track {
  const leadMap = new Map<number, Note>();
  for (let bar = 0; bar < 8; bar++) {
    const riff = bar === 7 ? riffEnd : bar % 2 === 0 ? riffA : riffB;
    for (const r of riff) leadMap.set(bar * 8 + r[0], r);
  }
  return {
    bpm,
    steps: 64,
    step(i, t, eighth, v) {
      const s = i % 8;
      const c = chords[Math.floor(i / 8)]!;
      const half = eighth / 2;
      const bn = s >= 6 ? c.root + 12 : c.root;
      if (s % 2 === 0) {
        triBass(v, bn, t, eighth * 0.9, 0.2);
      } else {
        triBass(v, bn, t, half * 0.9, 0.17);
        triBass(v, bn, t + half, half * 0.9, 0.17);
      }
      if (s === 0 || s === 4) thump(v, t, 0.26);
      if (s === 2 || s === 6) tick(v, t, 0.13, "bandpass", 2200, 0.1);
      tick(v, t, 0.03, "highpass", 8000, 0.025);
      tick(v, t + half, 0.018, "highpass", 8000, 0.02);
      chip(v, c.tones[(s * 2) % 3]!, t, half * 0.8, 0.028, 0.125);
      chip(v, c.tones[(s * 2 + 1) % 3]!, t + half, half * 0.8, 0.028, 0.125);
      const m = leadMap.get(i);
      if (m) {
        chip(v, m[1], t, m[2] * eighth * 0.95, 0.055, 0.25);
        pluck(v, m[1] - 12, t, 0.05, m[2] * eighth);
      }
    },
  };
}

// ---- Songs ----

const G = chord(43, "M"), C3 = chord(48, "M"), D3 = chord(50, "M");

const TOWN_SUNNY = folkBoom(112, [G, C3, G, D3, G, C3, D3, G], [
  [0, 74, 2], [2, 71, 1], [3, 74, 1], [4, 76, 4],
  [8, 79, 2], [10, 76, 2], [12, 74, 2], [14, 72, 2],
  [16, 71, 2], [18, 74, 2], [20, 79, 3], [23, 76, 1],
  [24, 74, 3], [27, 69, 1], [28, 74, 4],
  [32, 74, 2], [34, 71, 1], [35, 74, 1], [36, 76, 2], [38, 79, 2],
  [40, 79, 2], [42, 76, 2], [44, 72, 2], [46, 76, 2],
  [48, 74, 2], [50, 78, 2], [52, 74, 2], [54, 69, 2],
  [56, 74, 2], [58, 71, 2], [60, 67, 4],
]);

const TOWN_MORNING = folkBoom(112, [
  chord(48, "M"), chord(41, "M"), chord(48, "M"), chord(43, "M"),
  chord(45, "m"), chord(41, "M"), chord(43, "M"), chord(48, "M"),
], [
  [0, 76, 2], [2, 79, 2], [4, 76, 2], [6, 72, 2],
  [8, 77, 2], [10, 81, 2], [12, 77, 2], [14, 72, 2],
  [16, 76, 1], [17, 79, 1], [18, 84, 2], [20, 79, 2], [22, 76, 2],
  [24, 74, 2], [26, 79, 2], [28, 74, 4],
  [32, 81, 2], [34, 79, 2], [36, 76, 2], [38, 72, 2],
  [40, 77, 3], [43, 76, 1], [44, 72, 4],
  [48, 74, 2], [50, 79, 2], [52, 83, 2], [54, 79, 2],
  [56, 84, 4], [60, 76, 4],
]);

const TOWN_TRADING = folkBoom(112, [
  chord(38, "M"), chord(43, "M"), chord(38, "M"), chord(45, "M"),
  chord(47, "m"), chord(43, "M"), chord(45, "M"), chord(38, "M"),
], [
  [0, 81, 1], [1, 78, 1], [2, 74, 2], [4, 78, 2], [6, 81, 2],
  [8, 79, 2], [10, 83, 2], [12, 79, 2], [14, 74, 2],
  [16, 78, 2], [18, 74, 2], [20, 81, 4],
  [24, 81, 1], [25, 78, 1], [26, 76, 2], [28, 73, 4],
  [32, 83, 2], [34, 78, 2], [36, 74, 2], [38, 78, 2],
  [40, 79, 2], [42, 83, 2], [44, 79, 4],
  [48, 81, 2], [50, 85, 2], [52, 81, 2], [54, 76, 2],
  [56, 78, 2], [58, 74, 2], [60, 74, 4],
]);

const FOREST_BROOK = folkArp(100, [
  chord(38, "M"), chord(45, "M"), chord(43, "M"), chord(45, "M"),
  chord(38, "M"), chord(47, "m"), chord(43, "M"), chord(45, "M"),
], [
  [0, 78, 2], [2, 81, 2], [4, 78, 2], [6, 74, 2],
  [8, 76, 2], [10, 73, 2], [12, 76, 4],
  [16, 74, 2], [18, 79, 2], [20, 78, 2], [22, 74, 2],
  [24, 76, 3], [27, 73, 1], [28, 69, 4],
  [32, 81, 2], [34, 78, 2], [36, 74, 4],
  [40, 78, 2], [42, 74, 2], [44, 71, 2], [46, 74, 2],
  [48, 79, 2], [50, 78, 2], [52, 74, 2], [54, 71, 2],
  [56, 73, 2], [58, 76, 2], [60, 81, 4],
]);

const FOREST_MEADOW = folkArp(100, [
  chord(43, "M"), chord(40, "m"), chord(48, "M"), chord(50, "M"),
  chord(43, "M"), chord(47, "m"), chord(48, "M"), chord(50, "M"),
], [
  [0, 79, 2], [2, 83, 2], [4, 79, 2], [6, 74, 2],
  [8, 76, 2], [10, 79, 2], [12, 83, 4],
  [16, 79, 2], [18, 76, 2], [20, 72, 4],
  [24, 74, 2], [26, 78, 2], [28, 81, 4],
  [32, 83, 2], [34, 79, 2], [36, 74, 2], [38, 79, 2],
  [40, 78, 2], [42, 74, 2], [44, 71, 4],
  [48, 76, 2], [50, 79, 2], [52, 84, 2], [54, 79, 2],
  [56, 78, 2], [58, 81, 2], [60, 79, 4],
]);

const FOREST_CREEK = folkArp(100, [
  chord(45, "M"), chord(50, "M"), chord(45, "M"), chord(40, "M"),
  chord(42, "m"), chord(50, "M"), chord(40, "M"), chord(45, "M"),
], [
  [0, 81, 2], [2, 85, 2], [4, 81, 2], [6, 76, 2],
  [8, 78, 2], [10, 81, 2], [12, 78, 4],
  [16, 76, 2], [18, 81, 2], [20, 85, 2], [22, 81, 2],
  [24, 83, 2], [26, 80, 2], [28, 76, 4],
  [32, 78, 2], [34, 81, 2], [36, 85, 2], [38, 81, 2],
  [40, 78, 2], [42, 74, 2], [44, 78, 4],
  [48, 76, 2], [50, 80, 2], [52, 83, 2], [54, 80, 2],
  [56, 81, 4], [60, 76, 4],
]);

const CAVE_MARCH = caveMarch(108, [
  chord(38, "m"), chord(36, "M"), chord(34, "M"), chord(36, "M"),
  chord(38, "m"), chord(36, "M"), chord(31, "m"), chord(33, "M"),
], [
  [0, 74, 1], [1, 77, 1], [2, 81, 2], [4, 79, 1], [5, 77, 1], [6, 76, 2],
  [8, 76, 1], [9, 79, 1], [10, 79, 2], [12, 76, 2], [14, 72, 2],
  [16, 70, 1], [17, 74, 1], [18, 77, 2], [20, 74, 2], [22, 70, 2],
  [24, 72, 2], [26, 76, 2], [28, 79, 4],
  [32, 74, 1], [33, 77, 1], [34, 81, 2], [36, 84, 2], [38, 81, 2],
  [40, 79, 2], [42, 76, 2], [44, 72, 2], [46, 76, 2],
  [48, 74, 2], [50, 70, 2], [52, 67, 2], [54, 70, 2],
  [56, 73, 2], [58, 76, 2], [60, 81, 4],
]);

const CAVE_LANTERN = caveMarch(108, [
  chord(40, "m"), chord(36, "M"), chord(43, "M"), chord(38, "M"),
  chord(40, "m"), chord(36, "M"), chord(45, "m"), chord(47, "M"),
], [
  [0, 76, 1], [1, 79, 1], [2, 83, 2], [4, 81, 1], [5, 79, 1], [6, 78, 2],
  [8, 79, 1], [9, 76, 1], [10, 72, 2], [12, 76, 2], [14, 79, 2],
  [16, 79, 2], [18, 83, 2], [20, 86, 2], [22, 83, 2],
  [24, 81, 2], [26, 78, 2], [28, 74, 4],
  [32, 76, 1], [33, 79, 1], [34, 83, 2], [36, 88, 2], [38, 83, 2],
  [40, 84, 2], [42, 79, 2], [44, 76, 2], [46, 72, 2],
  [48, 81, 2], [50, 76, 2], [52, 72, 2], [54, 76, 2],
  [56, 83, 2], [58, 78, 2], [60, 83, 4],
]);

const CAVE_JAUNT = caveMarch(108, [
  chord(45, "m"), chord(43, "M"), chord(41, "M"), chord(43, "M"),
  chord(45, "m"), chord(43, "M"), chord(41, "M"), chord(40, "M"),
], [
  [0, 81, 2], [2, 84, 2], [4, 83, 2], [6, 81, 2],
  [8, 79, 2], [10, 83, 2], [12, 79, 4],
  [16, 77, 2], [18, 81, 2], [20, 84, 2], [22, 81, 2],
  [24, 79, 2], [26, 74, 2], [28, 79, 4],
  [32, 84, 2], [34, 83, 2], [36, 81, 2], [38, 76, 2],
  [40, 79, 2], [42, 83, 2], [44, 86, 2], [46, 83, 2],
  [48, 81, 2], [50, 77, 2], [52, 72, 2], [54, 77, 2],
  [56, 76, 2], [58, 80, 2], [60, 83, 4],
]);

/** The town's main theme: plays first whenever you arrive, then the shuffle takes over. */
const TOWN_MAIN = folkBoom(112, [
  chord(45, "M"), chord(38, "M"), chord(45, "M"), chord(40, "M"),
  chord(45, "M"), chord(38, "M"), chord(40, "M"), chord(45, "M"),
], [
  [0, 76, 1], [1, 81, 1], [2, 85, 2], [4, 83, 1], [5, 81, 1], [6, 81, 2],
  [8, 78, 1], [9, 81, 1], [10, 74, 2], [12, 85, 1], [13, 83, 1], [14, 81, 2],
  [16, 76, 1], [17, 81, 1], [18, 85, 2], [20, 76, 2], [22, 85, 2],
  [24, 83, 2], [26, 80, 2], [28, 83, 4],
  [32, 85, 2], [34, 81, 1], [35, 85, 1], [36, 76, 4],
  [40, 74, 2], [42, 85, 1], [43, 83, 1], [44, 81, 4],
  [48, 83, 1], [49, 80, 1], [50, 83, 1], [51, 85, 1], [52, 83, 2], [54, 80, 2],
  [56, 81, 4], [60, 76, 4],
]);

/** The Cave's main theme: plays first on every descent, then the shuffle takes over. */
const CAVE_MAIN = caveMarch(108, [
  chord(48, "m"), chord(44, "M"), chord(46, "M"), chord(48, "m"),
  chord(48, "m"), chord(44, "M"), chord(46, "M"), chord(43, "M"),
], [
  [0, 72, 1], [1, 75, 1], [2, 79, 2], [4, 82, 2], [6, 79, 2],
  [8, 80, 2], [10, 79, 1], [11, 77, 1], [12, 75, 4],
  [16, 77, 1], [17, 79, 1], [18, 82, 2], [20, 84, 2], [22, 82, 2],
  [24, 79, 2], [26, 75, 2], [28, 72, 4],
  [32, 72, 1], [33, 75, 1], [34, 79, 2], [36, 84, 2], [38, 82, 2],
  [40, 80, 2], [42, 84, 2], [44, 80, 4],
  [48, 82, 2], [50, 79, 2], [52, 77, 2], [54, 74, 2],
  [56, 74, 2], [58, 79, 2], [60, 83, 4],
]);

const FIGHT_DUST = fightSong(
  158,
  [
    { root: 33, tones: [69, 72, 76] }, { root: 33, tones: [69, 72, 76] },
    { root: 29, tones: [65, 69, 72] }, { root: 31, tones: [67, 71, 74] },
    { root: 33, tones: [69, 72, 76] }, { root: 33, tones: [69, 72, 76] },
    { root: 29, tones: [65, 69, 72] }, { root: 40, tones: [68, 71, 76] },
  ],
  [[0, 81, 2], [2, 79, 1], [3, 76, 1], [4, 72, 2], [6, 76, 2]],
  [[0, 79, 3], [3, 76, 1], [4, 74, 2], [6, 72, 2]],
  [[0, 80, 2], [2, 76, 2], [4, 83, 4]],
);

const FIGHT_SHOWDOWN = fightSong(
  158,
  [
    { root: 40, tones: [64, 67, 71] }, { root: 40, tones: [64, 67, 71] },
    { root: 36, tones: [60, 64, 67] }, { root: 38, tones: [62, 66, 69] },
    { root: 40, tones: [64, 67, 71] }, { root: 40, tones: [64, 67, 71] },
    { root: 36, tones: [60, 64, 67] }, { root: 35, tones: [59, 63, 66] },
  ],
  [[0, 83, 2], [2, 81, 1], [3, 78, 1], [4, 76, 2], [6, 79, 2]],
  [[0, 86, 3], [3, 83, 1], [4, 81, 2], [6, 79, 2]],
  [[0, 87, 2], [2, 83, 2], [4, 86, 4]],
);

/** Every area's songs; they shuffle without repeating back to back. */
const POOLS: Record<MusicKind, Track[]> = {
  town: [TOWN_MAIN, TOWN_SUNNY, TOWN_MORNING, TOWN_TRADING],
  forest: [FOREST_BROOK, FOREST_MEADOW, FOREST_CREEK],
  cave: [CAVE_MAIN, CAVE_MARCH, CAVE_LANTERN, CAVE_JAUNT],
  fight: [FIGHT_DUST, FIGHT_SHOWDOWN],
};

/** Evening and night slow the song down. */
const TEMPO: Record<MusicPeriod, number> = { day: 1, evening: 0.88, night: 0.74 };
const LEVEL: Record<MusicPeriod, number> = { day: 1, evening: 0.9, night: 0.7 };

/** Index 0 of these pools is the area's main theme; it opens every arrival. */
const OPENS_WITH_MAIN = new Set<MusicKind>(["town", "cave"]);

/** Last song index per area, so re-entering a scene picks something different. */
const lastSong: Partial<Record<MusicKind, number>> = {};
function pickSong(kind: MusicKind): number {
  const n = POOLS[kind].length;
  if (n === 1) return 0;
  const prev = lastSong[kind] ?? -1;
  let next = Math.floor(Math.random() * n);
  if (next === prev) next = (next + 1 + Math.floor(Math.random() * (n - 1))) % n;
  lastSong[kind] = next;
  return next;
}

/** Plays a shuffled sequence of songs through its own gain so it can fade in/out. */
export class MusicPlayer {
  private timer: number | null = null;
  private nextTime = 0;
  private stepIdx = 0;
  private song = 0;
  private readonly out: GainNode;
  /** Dips between songs so a changeover is a fade, not a cut. */
  private readonly songGain: GainNode;
  private readonly voice: Voice;
  private echo: DelayNode | null = null;

  constructor(
    private readonly ctx: AudioContext,
    destination: AudioNode,
    readonly kind: MusicKind,
    noise: AudioBuffer,
    period: MusicPeriod = "day",
  ) {
    this.out = ctx.createGain();
    this.out.gain.value = 0.0001;
    this.out.connect(destination);
    let voiceOut: AudioNode = this.out;
    if (kind === "cave") {
      // Light cave slap-back echo (short, so it sounds roomy, not eerie).
      const d = ctx.createDelay(1);
      d.delayTime.value = 0.28;
      const fb = ctx.createGain();
      fb.gain.value = 0.26;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 2400;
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
    this.songGain = ctx.createGain();
    this.songGain.connect(voiceOut);
    this.voice = { ctx, out: this.songGain, noise, period };
  }

  /** Time of day changed: tempo and softness follow, no restart. */
  setPeriod(period: MusicPeriod): void {
    this.voice.period = period;
    if (this.timer == null) return;
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(this.out.gain.value, now);
    this.out.gain.linearRampToValueAtTime(this.level(), now + 1.5);
  }

  private level(): number {
    return this.kind === "town" || this.kind === "forest" ? LEVEL[this.voice.period] : 1;
  }

  start(): void {
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(0.0001, now);
    this.out.gain.linearRampToValueAtTime(this.level(), now + 1.2);
    this.nextTime = now + 0.12;
    this.stepIdx = 0;
    if (OPENS_WITH_MAIN.has(this.kind)) {
      this.song = 0;
      lastSong[this.kind] = 0;
    } else {
      this.song = pickSong(this.kind);
    }
    const tick = () => {
      const pool = POOLS[this.kind];
      const slow = this.kind === "town" || this.kind === "forest" ? TEMPO[this.voice.period] : 1;
      while (this.nextTime < this.ctx.currentTime + 0.35) {
        const track = pool[this.song]!;
        const eighth = 60 / (track.bpm * slow) / 2;
        const fade = pool.length > 1;
        if (fade && this.stepIdx === track.steps - 8) {
          // Last bar: ease the song down.
          const g = this.songGain.gain;
          g.cancelScheduledValues(this.nextTime);
          g.setValueAtTime(1, this.nextTime);
          g.linearRampToValueAtTime(0.25, this.nextTime + eighth * 8);
        }
        track.step(this.stepIdx, this.nextTime, eighth, this.voice);
        this.stepIdx += 1;
        this.nextTime += eighth;
        if (this.stepIdx >= track.steps) {
          this.stepIdx = 0;
          this.song = pickSong(this.kind); // shuffle: next song each loop
          if (fade) {
            // First bar of the next song: ease back up.
            const g = this.songGain.gain;
            g.setValueAtTime(0.25, this.nextTime);
            g.linearRampToValueAtTime(1, this.nextTime + eighth * 8);
          }
        }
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
      this.songGain.disconnect();
      this.out.disconnect();
      this.echo?.disconnect();
    }, 3500);
  }
}
