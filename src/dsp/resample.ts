/**
 * Resamples the tail of a buffer to another rate with a Hann-windowed sinc.
 * The filter is identical for every frame, so its coefficients are computed once.
 */
export class FrameResampler {
  readonly inputLength: number;
  readonly output: Float64Array;
  private readonly start: Int32Array;
  private readonly taps: number;
  private readonly coef: Float64Array;

  constructor(inputRate: number, outputRate: number, outputLength: number, zeroCrossings = 10) {
    const ratio = inputRate / outputRate;
    const cutoff = 0.5 * Math.min(1, outputRate / inputRate) * 0.94;
    const half = zeroCrossings / (2 * cutoff);
    this.taps = Math.ceil(2 * half) + 1;
    this.inputLength = Math.ceil((outputLength - 1) * ratio + 2 * half) + 2;
    this.output = new Float64Array(outputLength);
    this.start = new Int32Array(outputLength);
    this.coef = new Float64Array(outputLength * this.taps);
    for (let n = 0; n < outputLength; n++) {
      const pos = half + n * ratio;
      const first = Math.ceil(pos - half);
      this.start[n] = first;
      let sum = 0;
      for (let k = 0; k < this.taps; k++) {
        const d = first + k - pos;
        if (Math.abs(d) > half) continue;
        const x = 2 * cutoff * d;
        const sinc = Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
        const c = sinc * (0.5 + 0.5 * Math.cos((Math.PI * d) / half));
        this.coef[n * this.taps + k] = c;
        sum += c;
      }
      for (let k = 0; k < this.taps; k++) this.coef[n * this.taps + k] /= sum;
    }
  }

  /** Reads the last `inputLength` samples of `x`. The returned array is reused by the next call. */
  process(x: ArrayLike<number>): Float64Array {
    const off = x.length - this.inputLength;
    for (let n = 0; n < this.output.length; n++) {
      const s = off + this.start[n];
      const c = n * this.taps;
      let acc = 0;
      for (let k = 0; k < this.taps; k++) acc += (x[s + k] ?? 0) * this.coef[c + k];
      this.output[n] = acc;
    }
    return this.output;
  }
}
