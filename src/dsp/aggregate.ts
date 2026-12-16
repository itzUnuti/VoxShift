import type { Frame } from './analyzer';
import { HOP_SECONDS } from './analyzer';
import { linearFit, semitones } from './math';
import { vocalTractLength } from './vocalTract';

/** Distribution sketch: exact mean, SD, min and max; quantiles from a fine histogram. */
export class Distribution {
  n = 0;
  min = Infinity;
  max = -Infinity;
  private sum = 0;
  private sq = 0;
  private readonly bins: Uint32Array;

  constructor(private readonly lo: number, private readonly hi: number, private readonly size = 1024) {
    this.bins = new Uint32Array(size);
  }

  add(x: number) {
    if (!Number.isFinite(x)) return;
    this.n++;
    this.sum += x;
    this.sq += x * x;
    if (x < this.min) this.min = x;
    if (x > this.max) this.max = x;
    const i = Math.floor(((x - this.lo) / (this.hi - this.lo)) * this.size);
    this.bins[i < 0 ? 0 : i >= this.size ? this.size - 1 : i]++;
  }

  get mean() { return this.n ? this.sum / this.n : NaN; }
  get sd() { return this.n > 1 ? Math.sqrt(Math.max(0, this.sq / this.n - this.mean ** 2)) : NaN; }

  quantile(q: number): number {
    if (!this.n) return NaN;
    const target = q * this.n;
    let acc = 0;
    for (let i = 0; i < this.size; i++) {
      if (acc + this.bins[i] >= target && this.bins[i]) {
        const x = this.lo + ((i + (target - acc) / this.bins[i]) / this.size) * (this.hi - this.lo);
        return Math.min(this.max, Math.max(this.min, x));
      }
      acc += this.bins[i];
    }
    return this.max;
  }
  get median() { return this.quantile(0.5); }
}

/** Everything measured over a stretch of speech. NaN means "not measurable here". */
export interface Aggregate {
  /** Length of the stretch, s. */
  duration: number;
  voicedSeconds: number;
  /** Median and geometric mean F0, Hz. */
  f0: number; f0Mean: number; f0Min: number; f0Max: number;
  /** 5th and 95th percentiles of F0, Hz: robust to isolated tracking errors. */
  f0Low: number; f0High: number;
  /** Span between those percentiles, semitones. */
  rangeSt: number;
  /** SD of F0 over the whole stretch, semitones. */
  f0SdSt: number;
  /**
   * Median SD of F0 within blocks of 2 s of voicing, semitones: melody, as opposed to a change of
   * overall pitch between one voice and another.
   */
  melodySt: number;
  /** Median F0 slope over the last 300 ms before pauses, semitones per second. */
  finalSlope: number;
  /** Median detrended F0 deviation within 250 ms blocks, cents. Lower is steadier. */
  steadinessCents: number;
  f1: number; f2: number; f3: number; f4: number;
  phi: number; phiSd: number; vtl: number;
  h1h2: number; h1a3: number; tilt: number;
  /** Means, for averages over stretches where the voice may change on purpose. */
  phiMean: number; h1h2Mean: number; h1a3Mean: number;
  centroid: number; hnr: number; cpp: number;
  level: number; levelSd: number; peakLevel: number; noiseFloor: number;
  /** Voiced level above the background, dB. */
  snr: number;
  clipRatio: number;
  /** Share of analysed voiced frames that gave a credible formant set. */
  formantCoverage: number;
}

const STEADY_BLOCK = 25;
const MELODY_BLOCK = 200;
const PAUSE_FRAMES = 20;
const FINAL_FRAMES = 30;

/** Accumulates frames into an Aggregate; used for live windows, whole sessions and files alike. */
export class Accumulator {
  private frames = 0;
  private voiced = 0;
  private clipped = 0;
  private detailed = 0;
  private gap = 0;
  private phrase: number[] = [];
  private block: number[] = [];
  private melody: number[] = [];
  private readonly d = {
    st: new Distribution(-12, 60, 4096),
    f1: new Distribution(150, 1500), f2: new Distribution(400, 3500), f3: new Distribution(1000, 4500), f4: new Distribution(2000, 6500),
    phi: new Distribution(380, 820, 2048),
    h1h2: new Distribution(-25, 35), h1a3: new Distribution(-30, 70), tilt: new Distribution(-40, 15),
    centroid: new Distribution(0, 8000), hnr: new Distribution(-40, 50), cpp: new Distribution(-10, 60),
    level: new Distribution(-100, 5), floor: new Distribution(-100, 0),
    final: new Distribution(-80, 80), steady: new Distribution(0, 400), melody: new Distribution(0, 20),
  };

  add(f: Frame) {
    const { d } = this;
    this.frames++;
    if (f.clipped) this.clipped++;
    d.floor.add(f.floor);
    if (!f.voiced) {
      this.block.length = 0;
      if (++this.gap === PAUSE_FRAMES) this.endPhrase();
      return;
    }
    this.gap = 0;
    this.voiced++;
    const st = semitones(f.f0, 55);
    d.st.add(st);
    d.level.add(f.level);
    this.melody.push(st);
    if (this.melody.length === MELODY_BLOCK) {
      const m = this.melody.reduce((a, b) => a + b, 0) / MELODY_BLOCK;
      d.melody.add(Math.sqrt(this.melody.reduce((s, x) => s + (x - m) ** 2, 0) / MELODY_BLOCK));
      this.melody.length = 0;
    }
    this.phrase.push(st);
    if (this.phrase.length > FINAL_FRAMES) this.phrase.shift();
    this.block.push(st);
    if (this.block.length === STEADY_BLOCK) {
      const x = this.block.map((_, i) => i);
      const { slope, intercept } = linearFit(x, this.block);
      const v = this.block.reduce((s, y, i) => s + (y - slope * i - intercept) ** 2, 0) / STEADY_BLOCK;
      d.steady.add(100 * Math.sqrt(v));
      this.block.length = 0;
    }
    if (!f.detailed) return;
    this.detailed++;
    for (const k of ['f1', 'f2', 'f3', 'f4', 'phi', 'h1h2', 'h1a3', 'tilt', 'centroid', 'hnr', 'cpp'] as const) d[k].add(f[k]);
  }

  private endPhrase() {
    if (this.phrase.length === FINAL_FRAMES) {
      this.d.final.add(linearFit(this.phrase.map((_, i) => i * HOP_SECONDS), this.phrase).slope);
    }
    this.phrase.length = 0;
  }

  result(): Aggregate {
    const { d } = this;
    const hz = (st: number) => 55 * 2 ** (st / 12);
    const phi = d.phi.median;
    return {
      duration: this.frames * HOP_SECONDS,
      voicedSeconds: this.voiced * HOP_SECONDS,
      f0: hz(d.st.median), f0Mean: hz(d.st.mean),
      f0Min: d.st.n ? hz(d.st.min) : NaN, f0Max: d.st.n ? hz(d.st.max) : NaN,
      f0Low: hz(d.st.quantile(0.05)), f0High: hz(d.st.quantile(0.95)),
      rangeSt: d.st.quantile(0.95) - d.st.quantile(0.05), f0SdSt: d.st.sd, melodySt: d.melody.median,
      finalSlope: d.final.median, steadinessCents: d.steady.median,
      f1: d.f1.median, f2: d.f2.median, f3: d.f3.median, f4: d.f4.median,
      phi, phiSd: d.phi.sd, vtl: vocalTractLength(phi),
      h1h2: d.h1h2.median, h1a3: d.h1a3.median, tilt: d.tilt.median,
      phiMean: d.phi.mean, h1h2Mean: d.h1h2.mean, h1a3Mean: d.h1a3.mean,
      centroid: d.centroid.median, hnr: d.hnr.median, cpp: d.cpp.median,
      level: d.level.median, levelSd: d.level.sd, peakLevel: d.level.n ? d.level.max : NaN,
      noiseFloor: d.floor.median, snr: d.level.median - d.floor.median,
      clipRatio: this.frames ? this.clipped / this.frames : 0,
      formantCoverage: this.detailed ? d.phi.n / this.detailed : 0,
    };
  }
}

export function aggregate(frames: Iterable<Frame>): Aggregate {
  const acc = new Accumulator();
  for (const f of frames) acc.add(f);
  return acc.result();
}
