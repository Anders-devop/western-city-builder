/**
 * Procedural sound-effect recipes (Web Audio). No asset files — every cue is
 * synthesized, so there is nothing to license and nothing to download.
 * Recipes only schedule nodes; GameAudio owns the context, buses and mute.
 */

export interface SfxOut {
  ctx: AudioContext;
  bus: AudioNode;
  noise: AudioBuffer;
}

interface ToneOpts {
  freq: number;
  dur: number;
  type?: OscillatorType;
  peak: number;
  /** Frequency at the end of the note (linear ramp). */
  to?: number;
  delay?: number;
}

interface NoiseOpts {
  dur: number;
  peak: number;
  filter: BiquadFilterType;
  freq: number;
  /** Filter cutoff at the end of the burst (exponential). */
  freqTo?: number;
  q?: number;
  delay?: number;
}

function tone(o: SfxOut, t: ToneOpts): void {
  const { ctx } = o;
  const t0 = ctx.currentTime + (t.delay ?? 0);
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = t.type ?? "sine";
  osc.frequency.setValueAtTime(t.freq, t0);
  if (t.to) {
    osc.frequency.linearRampToValueAtTime(Math.max(30, t.to), t0 + t.dur);
  }
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(t.peak, t0 + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + t.dur);
  osc.connect(g);
  g.connect(o.bus);
  osc.start(t0);
  osc.stop(t0 + t.dur + 0.02);
  osc.onended = () => {
    osc.disconnect();
    g.disconnect();
  };
}

function burst(o: SfxOut, n: NoiseOpts): void {
  const { ctx } = o;
  const t0 = ctx.currentTime + (n.delay ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = o.noise;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = n.filter;
  f.Q.value = n.q ?? 0.8;
  f.frequency.setValueAtTime(n.freq, t0);
  if (n.freqTo) {
    f.frequency.exponentialRampToValueAtTime(Math.max(30, n.freqTo), t0 + n.dur);
  }
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(n.peak, t0 + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.dur);
  src.connect(f);
  f.connect(g);
  g.connect(o.bus);
  src.start(t0, Math.random() * 0.5);
  src.stop(t0 + n.dur + 0.02);
  src.onended = () => {
    src.disconnect();
    f.disconnect();
    g.disconnect();
  };
}

export type SfxName =
  | "uiTap"
  | "swing"
  | "hit"
  | "hurt"
  | "loot"
  | "revolverShot"
  | "revolverReload"
  | "revolverDry"
  | "chop"
  | "pickup"
  | "buildPlace"
  | "fishCast"
  | "fishBite"
  | "fishCatch"
  | "fishFail"
  | "chestOpen"
  | "torchLight";

/** Minimum gap (ms) between two plays of the same cue, so spam stays calm. */
export const SFX_GAP_MS: Record<SfxName, number> = {
  uiTap: 40,
  swing: 70,
  hit: 40,
  hurt: 150,
  loot: 90,
  revolverShot: 120,
  revolverReload: 400,
  revolverDry: 150,
  chop: 120,
  pickup: 80,
  buildPlace: 200,
  fishCast: 300,
  fishBite: 300,
  fishCatch: 300,
  fishFail: 300,
  chestOpen: 300,
  torchLight: 500,
};

export const SFX: Record<SfxName, (o: SfxOut) => void> = {
  uiTap(o) {
    tone(o, { freq: 880, dur: 0.05, peak: 0.05, to: 1100 });
  },
  swing(o) {
    burst(o, { dur: 0.1, peak: 0.07, filter: "bandpass", freq: 1800, freqTo: 500, q: 0.9 });
  },
  hit(o) {
    tone(o, { freq: 180, dur: 0.07, type: "square", peak: 0.04, to: 100 });
    burst(o, { dur: 0.05, peak: 0.06, filter: "highpass", freq: 1500 });
  },
  hurt(o) {
    tone(o, { freq: 240, dur: 0.16, type: "sawtooth", peak: 0.06, to: 110 });
  },
  loot(o) {
    tone(o, { freq: 520, dur: 0.08, peak: 0.06, to: 600 });
    tone(o, { freq: 780, dur: 0.12, peak: 0.05, to: 820, delay: 0.055 });
  },
  revolverShot(o) {
    burst(o, { dur: 0.22, peak: 0.28, filter: "lowpass", freq: 3200, freqTo: 250, q: 0.5 });
    burst(o, { dur: 0.05, peak: 0.16, filter: "highpass", freq: 2500 });
    tone(o, { freq: 150, dur: 0.14, peak: 0.2, to: 45 });
    // Canyon slap-back echo.
    burst(o, { dur: 0.3, peak: 0.07, filter: "lowpass", freq: 1200, freqTo: 200, delay: 0.16 });
  },
  revolverReload(o) {
    const click = (delay: number, f: number) =>
      tone(o, { freq: f, dur: 0.025, type: "square", peak: 0.07, delay });
    click(0, 1400);
    click(0.16, 1500);
    click(0.32, 1600);
    click(0.48, 1700);
    click(0.64, 1800);
    tone(o, { freq: 600, dur: 0.06, type: "square", peak: 0.09, to: 300, delay: 0.82 });
    burst(o, { dur: 0.04, peak: 0.08, filter: "highpass", freq: 2000, delay: 0.82 });
  },
  revolverDry(o) {
    tone(o, { freq: 1300, dur: 0.03, type: "square", peak: 0.07 });
  },
  chop(o) {
    for (const d of [0, 0.14]) {
      burst(o, { dur: 0.06, peak: 0.16, filter: "bandpass", freq: 900, q: 1.2, delay: d });
      tone(o, { freq: 170, dur: 0.07, peak: 0.12, to: 90, delay: d });
    }
  },
  pickup(o) {
    burst(o, { dur: 0.09, peak: 0.09, filter: "bandpass", freq: 2600, freqTo: 1500, q: 1.1 });
    tone(o, { freq: 600, dur: 0.08, peak: 0.04, to: 900, delay: 0.03 });
  },
  buildPlace(o) {
    for (const d of [0, 0.12, 0.24]) {
      tone(o, { freq: 230, dur: 0.05, type: "square", peak: 0.08, to: 150, delay: d });
      burst(o, { dur: 0.05, peak: 0.1, filter: "bandpass", freq: 1900, q: 1.4, delay: d });
    }
    tone(o, { freq: 880, dur: 0.35, type: "triangle", peak: 0.07, delay: 0.38 });
  },
  fishCast(o) {
    burst(o, { dur: 0.28, peak: 0.1, filter: "bandpass", freq: 500, freqTo: 2600, q: 0.7 });
    tone(o, { freq: 420, dur: 0.12, peak: 0.1, to: 170, delay: 0.32 });
    burst(o, { dur: 0.14, peak: 0.07, filter: "lowpass", freq: 1800, freqTo: 400, delay: 0.32 });
  },
  fishBite(o) {
    tone(o, { freq: 700, dur: 0.07, peak: 0.1, to: 760 });
    tone(o, { freq: 700, dur: 0.07, peak: 0.1, to: 760, delay: 0.1 });
  },
  fishCatch(o) {
    [523, 659, 784, 1047].forEach((f, i) =>
      tone(o, { freq: f, dur: 0.18, type: "triangle", peak: 0.08, delay: i * 0.08 }),
    );
    burst(o, { dur: 0.2, peak: 0.07, filter: "lowpass", freq: 1500, freqTo: 300 });
  },
  fishFail(o) {
    tone(o, { freq: 330, dur: 0.22, type: "sawtooth", peak: 0.05, to: 200 });
  },
  chestOpen(o) {
    tone(o, { freq: 95, dur: 0.28, type: "sawtooth", peak: 0.06, to: 150 });
    burst(o, { dur: 0.25, peak: 0.05, filter: "bandpass", freq: 700, freqTo: 1200, q: 3 });
    tone(o, { freq: 1046, dur: 0.3, type: "triangle", peak: 0.06, delay: 0.26 });
    tone(o, { freq: 1568, dur: 0.4, type: "triangle", peak: 0.05, delay: 0.32 });
  },
  torchLight(o) {
    burst(o, { dur: 0.32, peak: 0.12, filter: "bandpass", freq: 400, freqTo: 1900, q: 0.8 });
    for (let i = 0; i < 5; i++) {
      burst(o, {
        dur: 0.02,
        peak: 0.06,
        filter: "highpass",
        freq: 3000,
        delay: 0.2 + i * 0.07 + Math.random() * 0.03,
      });
    }
  },
};
