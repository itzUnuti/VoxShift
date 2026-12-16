import { FFT, hann } from './fft';
import { ampToDb, linearFit, parabolic, powToDb } from './math';

/** Formant bandwidth approximation used for source correction (Mannell 1998, as in Iseli et al. 2007). */
const bandwidthOf = (f: number) => 80 + (120 * f) / 5000;

/** Gain in dB (0 dB at DC) of a resonance at `formant`, evaluated at `freq` (Iseli & Alwan 2004). */
export function resonanceGain(freq: number, formant: number, rate: number, bandwidth = bandwidthOf(formant)): number {
  const r = Math.exp((-Math.PI * bandwidth) / rate);
  const w = (2 * Math.PI * freq) / rate, wf = (2 * Math.PI * formant) / rate;
  const num = (1 - 2 * r * Math.cos(wf) + r * r) ** 2;
  const den = (1 - 2 * r * Math.cos(w + wf) + r * r) * (1 - 2 * r * Math.cos(w - wf) + r * r);
  return 10 * Math.log10(num / den);
}

export interface SourceMeasures {
  /** First minus second harmonic level as recorded, dB. */
  h1h2Raw: number;
  /** H1*-H2*: corrected for the gain of F1 and F2. Related to the open quotient. */
  h1h2: number;
  /** H1*-A3*: first harmonic minus the level around F3, corrected for F1 and F2. */
  h1a3: number;
  /** Regression slope of harmonic levels from F0 to 4 kHz, dB per octave. Not formant corrected. */
  tilt: number;
}

/** Level (dB) of a windowed signal at one frequency, by direct DTFT evaluation. */
function toneLevel(x: ArrayLike<number>, start: number, win: Float64Array, freq: number, rate: number, norm: number) {
  const w = (2 * Math.PI * freq) / rate;
  const cr = Math.cos(w), ci = Math.sin(w);
  let pr = 1, pi = 0, re = 0, im = 0;
  for (let i = 0; i < win.length; i++) {
    const v = x[start + i] * win[i];
    re += v * pr;
    im -= v * pi;
    const t = pr * cr - pi * ci;
    pi = pr * ci + pi * cr;
    pr = t;
  }
  return ampToDb(Math.hypot(re, im) * norm);
}

const windows = new Map<number, { win: Float64Array; norm: number }>();
function windowOf(length: number) {
  let w = windows.get(length);
  if (!w) {
    const win = hann(length);
    w = { win, norm: 2 / win.reduce((a, b) => a + b, 0) };
    windows.set(length, w);
  }
  return w;
}

/** Longest analysis window (s) the harmonic measures may request. */
export const MAX_HARMONIC_WINDOW = 0.07;

/**
 * Harmonic-level measures at the tail of `x`. The window spans at least four periods, so
 * neighbouring harmonics fall outside the Hann main lobe.
 */
export function sourceMeasures(x: ArrayLike<number>, rate: number, f0: number, formants: ArrayLike<number>): SourceMeasures {
  const seconds = Math.min(MAX_HARMONIC_WINDOW, Math.max(0.04, 4.2 / f0));
  const length = Math.round((seconds * rate) / 32) * 32;
  const { win, norm } = windowOf(length);
  const start = x.length - length;
  const level = (f: number) => toneLevel(x, start, win, f, rate, norm);
  const peakNear = (f: number) => Math.max(level(f * 0.985), level(f), level(f * 1.015));

  const count = Math.min(40, Math.floor(4000 / f0));
  const octaves: number[] = [], levels: number[] = [];
  for (let h = 1; h <= count; h++) {
    octaves.push(Math.log2(h));
    levels.push(level(h * f0));
  }
  const h1 = peakNear(f0), h2 = peakNear(2 * f0);
  const [f1, f2, f3] = [formants[0], formants[1], formants[2]];
  const gain = (f: number) => resonanceGain(f, f1, rate) + resonanceGain(f, f2, rate);
  const known = Number.isFinite(f1) && Number.isFinite(f2);

  let h1a3 = NaN;
  if (known && Number.isFinite(f3)) {
    const centre = Math.max(1, Math.round(f3 / f0));
    const a3 = Math.max(...[-1, 0, 1].map((k) => level((centre + k) * f0)));
    // Referenced to a neutral vowel of the same tract, so the vowel itself does not count as tilt.
    const scale = f3 / 5;
    const neutral = resonanceGain(f3, scale, rate) + resonanceGain(f3, 3 * scale, rate);
    h1a3 = h1 - gain(f0) - (a3 - gain(f3) + neutral);
  }
  return {
    h1h2Raw: h1 - h2,
    h1h2: known ? h1 - gain(f0) - (h2 - gain(2 * f0)) : NaN,
    h1a3,
    tilt: count >= 4 ? linearFit(octaves, levels).slope : NaN,
  };
}

const HNR_PERIODS = 4.5;
export const MAX_HNR_WINDOW = 0.075;

/**
 * Harmonics-to-noise ratio (dB) from the normalised autocorrelation at the pitch lag (Boersma 1993).
 * Dividing by the window's own autocorrelation removes the taper bias.
 */
export function harmonicsToNoise(x: ArrayLike<number>, rate: number, f0: number): number {
  const period = rate / f0;
  const length = Math.min(Math.round(HNR_PERIODS * period), Math.round(MAX_HNR_WINDOW * rate), x.length);
  const off = x.length - length;
  let mean = 0;
  for (let i = 0; i < length; i++) mean += x[off + i];
  mean /= length;
  const win = hann(length);
  const y = new Float64Array(length);
  for (let i = 0; i < length; i++) y[i] = (x[off + i] - mean) * win[i];
  const corr = (s: Float64Array, lag: number) => {
    let sum = 0;
    for (let i = 0; i + lag < length; i++) sum += s[i] * s[i + lag];
    return sum;
  };
  const e0 = corr(y, 0), w0 = corr(win, 0);
  if (e0 <= 1e-16) return NaN;
  const lo = Math.floor(period * 0.97) - 1, hi = Math.ceil(period * 1.03) + 1;
  const r: number[] = [];
  for (let lag = lo; lag <= hi; lag++) r.push(corr(y, lag) / e0 / (corr(win, lag) / w0));
  let k = 1;
  for (let i = 1; i < r.length - 1; i++) if (r[i] > r[k]) k = i;
  const peak = Math.min(0.99999, Math.max(1e-4, parabolic(r[k - 1], r[k], r[k + 1]).value));
  return 10 * Math.log10(peak / (1 - peak));
}

/**
 * Cepstral peak prominence (dB): height of the cepstral peak at the pitch quefrency above a
 * regression line (Hillenbrand et al. 1994). Absolute values depend on frame settings and are not
 * interchangeable with Praat's CPPS.
 */
export class CepstralPeak {
  private readonly win: Float64Array;
  private readonly fft: FFT;
  private readonly re: Float64Array;
  private readonly im: Float64Array;

  constructor(readonly rate: number, readonly frameLength: number, private readonly size = 2048) {
    this.win = hann(frameLength);
    this.fft = new FFT(size);
    this.re = new Float64Array(size);
    this.im = new Float64Array(size);
  }

  compute(x: ArrayLike<number>, f0: number): number {
    const { re, im, size, rate } = this;
    const off = x.length - this.frameLength;
    re.fill(0);
    im.fill(0);
    for (let i = 0; i < this.frameLength; i++) re[i] = x[off + i] * this.win[i];
    this.fft.transform(re, im);
    for (let k = 0; k < size; k++) {
      re[k] = powToDb(re[k] * re[k] + im[k] * im[k]);
      im[k] = 0;
    }
    this.fft.transform(re, im);
    const cep = (q: number) => 20 * Math.log10(Math.hypot(re[q], im[q]) / size + 1e-9);
    const qLo = Math.round(rate * 0.001), qHi = Math.round(rate / 60);
    const qs: number[] = [], cs: number[] = [];
    for (let q = qLo; q <= qHi; q++) { qs.push(q); cs.push(cep(q)); }
    const { slope, intercept } = linearFit(qs, cs);
    const target = rate / f0;
    let peak = -Infinity, at = 0;
    for (let q = Math.max(qLo, Math.floor(target * 0.92)); q <= Math.min(qHi, Math.ceil(target * 1.08)); q++) {
      if (cs[q - qLo] > peak) { peak = cs[q - qLo]; at = q; }
    }
    return Number.isFinite(peak) ? peak - (slope * at + intercept) : NaN;
  }
}

/** Power-weighted mean frequency between 50 Hz and 8 kHz. */
export function spectralCentroid(power: ArrayLike<number>, rate: number, fftSize: number): number {
  const lo = Math.ceil((50 * fftSize) / rate), hi = Math.min(power.length - 1, Math.floor((8000 * fftSize) / rate));
  let num = 0, den = 0;
  for (let k = lo; k <= hi; k++) { num += power[k] * k; den += power[k]; }
  return den > 1e-16 ? ((num / den) * rate) / fftSize : NaN;
}
