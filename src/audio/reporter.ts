import { Accumulator, aggregate } from '../dsp/aggregate';
import type { Frame } from '../dsp/analyzer';
import { semitones } from '../dsp/math';
import { estimate, vocalWeight, type CueWeights } from '../perception/model';
import { SERIES_STEP, type Regularity, type Report, type Series } from './protocol';

const BLOCK_SECONDS = 5;

/** Collects frames of one take (session, recording or file) into a report. */
export class Reporter {
  readonly total = new Accumulator();
  private readonly series: Series = { t: [], f0: [], phi: [], score: [], weight: [], level: [] };
  private recent: Frame[] = [];
  private start = NaN;
  private nextPoint = SERIES_STEP;
  private block = new Accumulator();
  private blocks: { f0: number; phi: number; weight: number; score: number }[] = [];
  private blockVoiced = 0;

  constructor(private weights: CueWeights) {}

  setWeights(w: CueWeights) { this.weights = w; }

  add(frame: Frame) {
    if (Number.isNaN(this.start)) this.start = frame.t;
    this.total.add(frame);
    this.recent.push(frame);
    const t = frame.t - this.start;
    while (this.recent[0].t < frame.t - 2) this.recent.shift();

    if (t >= this.nextPoint) {
      const a = aggregate(this.recent);
      const e = estimate(a, 'short', this.weights);
      const last = aggregate(this.recent.filter((f) => f.t > frame.t - SERIES_STEP));
      const s = this.series;
      s.t.push(Math.round(t * 100) / 100);
      s.f0.push(last.f0);
      s.phi.push(last.phi);
      s.weight.push(vocalWeight(last));
      s.level.push(last.level);
      s.score.push(Number.isFinite(last.f0) ? e.score : NaN);
      this.nextPoint += SERIES_STEP;
    }

    // Blocks hold a fixed amount of voicing, so pauses do not dilute them.
    if (frame.voiced) this.blockVoiced += 0.01;
    this.block.add(frame);
    if (this.blockVoiced >= BLOCK_SECONDS / 2) {
      const a = this.block.result();
      this.blocks.push({ f0: a.f0, phi: a.phi, weight: vocalWeight(a), score: estimate(a, 'medium', this.weights).score });
      this.block = new Accumulator();
      this.blockVoiced = 0;
    }
  }

  report(): Report {
    const a = this.total.result();
    return {
      aggregate: a,
      estimate: estimate(a, 'session', this.weights),
      series: structuredClone(this.series),
      regularity: this.regularity(),
    };
  }

  private regularity(): Regularity {
    const spread = (values: number[]) => {
      const v = values.filter(Number.isFinite);
      if (v.length < 3) return NaN;
      const m = v.reduce((a, b) => a + b, 0) / v.length;
      return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1));
    };
    return {
      blocks: this.blocks.length,
      f0St: spread(this.blocks.map((b) => semitones(b.f0, 100))),
      phiHz: spread(this.blocks.map((b) => b.phi)),
      weight: spread(this.blocks.map((b) => b.weight)),
      score: spread(this.blocks.map((b) => b.score)),
    };
  }
}
