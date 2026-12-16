import { gaussian } from './fft';
import { burg, resonances, type Resonance } from './lpc';
import { FrameResampler } from './resample';
import { formantScale } from './vocalTract';

export interface FormantFrame {
  /** F1..F4 in Hz; NaN where no credible resonance was found. */
  frequencies: number[];
  bandwidths: number[];
  phi: number;
  /** Analysis ceiling (Hz) selected for this frame. */
  ceiling: number;
}

const ORDER = 10;
const MAX_BANDWIDTH = [420, 520, 700, 900];

/**
 * Burg-LPC formant tracker. LPC formants depend strongly on the analysis ceiling, and the right
 * ceiling depends on the speaker. Order 10 models five resonances, and a tube of scale PHI has
 * five resonances below 10*PHI, so each candidate ceiling is scored on three things:
 * self-consistency (ceiling close to 10*PHI), sharp bandwidths, and frame-to-frame smoothness.
 * Scores are averaged over time so the choice follows the speaker rather than the vowel.
 */
export class FormantTracker {
  static readonly CEILINGS = [4500, 5000, 5500, 6000, 6500];
  readonly inputLength: number;
  private readonly branches;
  private selected = 2;

  constructor(inputRate: number, windowSeconds = 0.05) {
    this.branches = FormantTracker.CEILINGS.map((ceiling) => {
      const rate = 2 * ceiling;
      const length = Math.round(rate * windowSeconds);
      return {
        ceiling, rate,
        resampler: new FrameResampler(inputRate, rate, length),
        window: gaussian(length),
        buffer: new Float64Array(length),
        cost: NaN,
        previous: null as number[] | null,
      };
    });
    this.inputLength = Math.max(...this.branches.map((b) => b.resampler.inputLength));
  }

  analyze(x: ArrayLike<number>): FormantFrame {
    const frames = this.branches.map((b) => {
      const y = b.resampler.process(x);
      // +6 dB/octave pre-emphasis from 50 Hz compensates the average source slope.
      const alpha = Math.exp((-2 * Math.PI * 50) / b.rate);
      for (let i = 0; i < y.length; i++) b.buffer[i] = (y[i] - (i ? alpha * y[i - 1] : 0)) * b.window[i];
      const frame = assignFormants(resonances(burg(b.buffer, ORDER), b.rate), b.ceiling);
      const cost = frameCost(frame, b.previous);
      b.cost = Number.isFinite(b.cost) ? b.cost + 0.06 * (cost - b.cost) : cost;
      b.previous = frame.frequencies;
      return frame;
    });
    let best = this.selected;
    for (let i = 0; i < this.branches.length; i++) {
      const margin = best === this.selected ? 0.02 : 0;
      if (this.branches[i].cost < this.branches[best].cost - margin) best = i;
    }
    this.selected = best;
    return frames[best];
  }
}

function frameCost(frame: FormantFrame, previous: number[] | null): number {
  const missing = frame.frequencies.filter((f) => !Number.isFinite(f)).length;
  const consistency = Number.isFinite(frame.phi) ? Math.abs(Math.log(frame.ceiling / (10 * frame.phi))) : 0.5;
  let sharp = 0, jump = 0, pairs = 0;
  for (let i = 0; i < 4; i++) {
    const f = frame.frequencies[i];
    if (!Number.isFinite(f)) continue;
    sharp += frame.bandwidths[i] / f / 4;
    if (previous && Number.isFinite(previous[i])) {
      jump += Math.min(0.3, Math.abs(Math.log(f / previous[i])));
      pairs++;
    }
  }
  return 1.5 * consistency + 0.8 * sharp + (pairs ? (2 * jump) / pairs : 0.1) + 0.25 * missing;
}

function assignFormants(found: Resonance[], ceiling: number): FormantFrame {
  const frequencies = [NaN, NaN, NaN, NaN];
  const bandwidths = [NaN, NaN, NaN, NaN];
  let slot = 0;
  for (const r of found) {
    if (slot > 3) break;
    if (r.frequency < 150 || r.frequency > ceiling - 100 || r.bandwidth > MAX_BANDWIDTH[slot]) continue;
    frequencies[slot] = r.frequency;
    bandwidths[slot] = r.bandwidth;
    slot++;
  }
  // Fewer than three resonances cannot be numbered safely, and an implausible tube means a misnumbering.
  const phi = slot >= 3 ? formantScale(frequencies) : NaN;
  if (!(phi > 380 && phi < 820)) return { frequencies: [NaN, NaN, NaN, NaN], bandwidths, phi: NaN, ceiling };
  return { frequencies, bandwidths, phi, ceiling };
}
