/**
 * Procedural background music. A tiny lookahead sequencer plays two original
 * loops written as data: a dusty town theme (A minor, plucked guitar + harmonica)
 * and a sparse, echoing Cave theme (D phrygian drone). No samples.
 */

export type MusicKind = "town" | "cave";

const midi = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);

interface Voice {
  ctx: AudioContext;
  out: AudioNode;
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

// ---- Town: A minor, 8 bars, "boom-chick" guitar + harmonica lead ----

/** [root, third, fifth] MIDI of the guitar chord per bar. */
const TOWN_CHORDS: Array<{ root: number; fifth: number; arp: number[] }> = [
  { root: 45, fifth: 52, arp: [57, 60, 64] }, // Am
  { root: 45, fifth: 52, arp: [57, 60, 64] }, // Am
  { root: 50, fifth: 57, arp: [57, 62, 65] }, // Dm
  { root: 45, fifth: 52, arp: [57, 60, 64] }, // Am
  { root: 41, fifth: 48, arp: [57, 60, 65] }, // F
  { root: 43, fifth: 50, arp: [59, 62, 67] }, // G
  { root: 45, fifth: 52, arp: [57, 60, 64] }, // Am
  { root: 40, fifth: 47, arp: [56, 59, 64] }, // E
];

/** Harmonica melody: [startEighth, midi, lengthInEighths]. */
const TOWN_MELODY: Array<[number, number, number]> = [
  [8, 76, 3], [11, 74, 1], [12, 72, 4],
  [16, 74, 2], [18, 72, 2], [20, 69, 4],
  [24, 72, 3], [27, 69, 1], [28, 64, 4],
  [32, 77, 3], [35, 76, 1], [36, 72, 4],
  [40, 74, 2], [42, 71, 2], [44, 74, 4],
  [48, 76, 3], [51, 72, 1], [52, 69, 4],
  [56, 71, 2], [58, 68, 2], [60, 69, 4],
];
const MELODY_AT = new Map(TOWN_MELODY.map((m) => [m[0], m] as const));

const TOWN: Track = {
  bpm: 84,
  steps: 64,
  step(i, t, eighth, v) {
    const bar = Math.floor(i / 8);
    const s = i % 8;
    const c = TOWN_CHORDS[bar]!;
    if (s === 0) pluck(v, c.root, t, 0.16, 0.7);
    if (s === 4) pluck(v, c.fifth, t, 0.13, 0.6);
    if (s === 2 || s === 6) {
      for (let k = 0; k < c.arp.length; k++) {
        pluck(v, c.arp[k]!, t + k * 0.012, 0.045, 0.35);
      }
    }
    // Lead plays on the second pass of the loop's bars 2-8 (silent bar 1 = breathing room).
    const m = MELODY_AT.get(i);
    if (m) harmonica(v, m[1], t, m[2] * eighth * 0.95, 0.05);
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

const TRACKS: Record<MusicKind, Track> = { town: TOWN, cave: CAVE };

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
    this.voice = { ctx, out: voiceOut };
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
