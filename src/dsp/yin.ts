import { parabolic } from './math';

export interface PitchEstimate {
  /** Hz, or NaN when no periodicity was found. */
  f0: number;
  /** YIN aperiodicity (cumulative mean normalised difference): 0 periodic, 1 aperiodic. */
  aperiodicity: number;
}

/**
 * YIN pitch estimator (de Cheveigne & Kawahara 2002), steps 2 to 5: difference function,
 * cumulative mean normalisation, absolute threshold and parabolic interpolation.
 */
export class Yin {
  readonly frameLength: number;
  private readonly window: number;
  private readonly tauMin: number;
  private readonly tauMax: number;
  private readonly d: Float64Array;
  private readonly cmnd: Float64Array;

  constructor(readonly rate: number, minHz = 60, maxHz = 700, private readonly threshold = 0.15) {
    this.tauMax = Math.ceil(rate / minHz) + 1;
    this.tauMin = Math.max(2, Math.floor(rate / maxHz));
    this.window = Math.round(rate * 0.025);
    this.frameLength = this.window + this.tauMax + 1;
    this.d = new Float64Array(this.tauMax + 1);
    this.cmnd = new Float64Array(this.tauMax + 1);
  }

  /** @param previous last trusted F0; only used to settle near-ties between octaves. */
  estimate(x: ArrayLike<number>, previous = NaN): PitchEstimate {
    const { d, cmnd, window: w, tauMin, tauMax } = this;
    const off = x.length - this.frameLength;
    let cum = 0;
    cmnd[0] = 1;
    for (let tau = 1; tau <= tauMax; tau++) {
      let sum = 0;
      for (let i = 0; i < w; i++) {
        const e = x[off + i] - x[off + i + tau];
        sum += e * e;
      }
      d[tau] = sum;
      cum += sum;
      cmnd[tau] = cum > 1e-14 ? (sum * tau) / cum : 1;
    }

    let best = -1;
    let globalMin = -1;
    const minima: number[] = [];
    for (let tau = tauMin; tau < tauMax; tau++) {
      if (cmnd[tau] <= cmnd[tau - 1] && cmnd[tau] < cmnd[tau + 1]) {
        minima.push(tau);
        if (globalMin < 0 || cmnd[tau] < cmnd[globalMin]) globalMin = tau;
        if (best < 0 && cmnd[tau] < this.threshold) best = tau;
      }
    }
    if (best < 0) best = globalMin;
    if (best < 0) return { f0: NaN, aperiodicity: 1 };

    if (Number.isFinite(previous) && Math.abs(Math.log2(this.rate / best / previous)) > 0.4) {
      for (const tau of minima) {
        const near = Math.abs(Math.log2(this.rate / tau / previous)) < 0.15;
        // Twice a true period is just as periodic, so a longer lag must be clearly better to win.
        // Otherwise a jump of an octave would leave the tracker stuck on the old pitch.
        const limit = tau > best ? cmnd[best] * 0.5 - 0.02 : cmnd[best] + 0.06;
        if (near && cmnd[tau] < limit) { best = tau; break; }
      }
    }

    // Interpolate on the raw difference function, which is less biased than the normalised one.
    const { offset } = parabolic(d[best - 1], d[best], d[best + 1]);
    return { f0: this.rate / (best + offset), aperiodicity: Math.max(0, Math.min(1, cmnd[best])) };
  }
}
