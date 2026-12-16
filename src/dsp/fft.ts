/** In-place radix-2 complex FFT with precomputed twiddles. */
export class FFT {
  private readonly cos: Float64Array;
  private readonly sin: Float64Array;
  private readonly rev: Uint32Array;

  constructor(readonly size: number) {
    if (size < 2 || (size & (size - 1)) !== 0) throw new Error('FFT size must be a power of two');
    this.cos = new Float64Array(size / 2);
    this.sin = new Float64Array(size / 2);
    for (let i = 0; i < size / 2; i++) {
      this.cos[i] = Math.cos((2 * Math.PI * i) / size);
      this.sin[i] = Math.sin((2 * Math.PI * i) / size);
    }
    const bits = Math.log2(size);
    this.rev = new Uint32Array(size);
    for (let i = 0; i < size; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
      this.rev[i] = r;
    }
  }

  transform(re: Float64Array, im: Float64Array) {
    const { size: n, rev, cos, sin } = this;
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) {
        const a = re[i]; re[i] = re[j]; re[j] = a;
        const b = im[i]; im[i] = im[j]; im[j] = b;
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1;
      const step = n / len;
      for (let i = 0; i < n; i += len) {
        for (let k = 0, t = 0; k < half; k++, t += step) {
          const a = i + k, b = a + half;
          const xr = re[b] * cos[t] + im[b] * sin[t];
          const xi = im[b] * cos[t] - re[b] * sin[t];
          re[b] = re[a] - xr; im[b] = im[a] - xi;
          re[a] += xr; im[a] += xi;
        }
      }
    }
  }
}

/** Reusable windowed power spectrum, normalised so a full-scale sine peaks at 0 dB. */
export class PowerSpectrum {
  readonly bins: Float64Array;
  private readonly fft: FFT;
  private readonly re: Float64Array;
  private readonly im: Float64Array;
  private readonly win: Float64Array;
  private readonly scale: number;

  constructor(readonly frameLength: number, readonly fftSize: number) {
    this.fft = new FFT(fftSize);
    this.re = new Float64Array(fftSize);
    this.im = new Float64Array(fftSize);
    this.win = hann(frameLength);
    this.bins = new Float64Array(fftSize / 2 + 1);
    let sum = 0;
    for (const w of this.win) sum += w;
    this.scale = 4 / (sum * sum);
  }

  /** Uses the last `frameLength` samples of `x`. */
  compute(x: ArrayLike<number>): Float64Array {
    const off = x.length - this.frameLength;
    this.re.fill(0);
    this.im.fill(0);
    for (let i = 0; i < this.frameLength; i++) this.re[i] = x[off + i] * this.win[i];
    this.fft.transform(this.re, this.im);
    for (let k = 0; k < this.bins.length; k++) {
      this.bins[k] = (this.re[k] * this.re[k] + this.im[k] * this.im[k]) * this.scale;
    }
    return this.bins;
  }
}

export function hann(n: number): Float64Array {
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / n);
  return w;
}

/** Gaussian window reaching about 1.8 % at its edges. */
export function gaussian(n: number): Float64Array {
  const w = new Float64Array(n);
  const c = (n - 1) / 2;
  for (let i = 0; i < n; i++) w[i] = Math.exp(-4 * ((i - c) / c) ** 2);
  return w;
}
