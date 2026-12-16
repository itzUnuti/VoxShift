import { PowerSpectrum } from './fft';
import { FormantTracker } from './formants';
import { ampToDb, powToDb } from './math';
import { FrameResampler } from './resample';
import { VoiceActivityDetector } from './vad';
import {
  CepstralPeak, harmonicsToNoise, MAX_HARMONIC_WINDOW, MAX_HNR_WINDOW, sourceMeasures, spectralCentroid,
} from './voiceQuality';
import { Yin } from './yin';

/** One analysis frame. Measures that do not apply to the frame are NaN, never a placeholder. */
export interface Frame {
  /** Seconds since the start of the stream, at the end of the frame. */
  t: number;
  level: number;
  floor: number;
  clipped: boolean;
  voiced: boolean;
  speech: boolean;
  f0: number;
  aperiodicity: number;
  /** True on frames where the slower spectral and formant analysis ran. */
  detailed: boolean;
  f1: number; f2: number; f3: number; f4: number;
  phi: number;
  h1h2: number;
  h1a3: number;
  tilt: number;
  centroid: number;
  hnr: number;
  cpp: number;
}

export interface AnalyzerOptions {
  minHz?: number;
  maxHz?: number;
  vadMarginDb?: number;
  /** Receives one spectrogram column per hop, `SPECTRUM_BINS` long. */
  onSpectrum?: (column: Uint8Array) => void;
}

export const HOP_SECONDS = 0.01;
export const SPECTRUM_BINS = 160;
const SPECTRUM_MAX_HZ = 8000;
const SPECTRUM_MIN_DB = -100;
const SPECTRUM_MAX_DB = -15;
/** Half of the pitch window: how far the pitch value lags behind the newest sample. */
export const PITCH_DELAY_SECONDS = 0.021;

const PITCH_RATE = 16000;
const FFT_SIZE = 4096;

const melTop = 2595 * Math.log10(1 + SPECTRUM_MAX_HZ / 700);
/** Mel-spaced spectrogram row to Hz, and back. */
export const spectrumRowToHz = (row: number) => 700 * (10 ** (((row / (SPECTRUM_BINS - 1)) * melTop) / 2595) - 1);
export const spectrumHzToRow = (hz: number) => ((2595 * Math.log10(1 + hz / 700)) / melTop) * (SPECTRUM_BINS - 1);

/** Streaming analyser: feed it chunks of any size, get one frame per 10 ms. */
export class Analyzer {
  readonly hop: number;
  private readonly tail: Float64Array;
  private readonly pending: Float64Array;
  private fill = 0;
  private count = 0;
  private lastF0 = NaN;
  private unvoicedRun = 0;
  private readonly yin: Yin;
  private readonly pitchResampler: FrameResampler;
  private readonly cppResampler: FrameResampler;
  private readonly cepstrum: CepstralPeak;
  private readonly formants: FormantTracker;
  private readonly spectrum: PowerSpectrum;
  private readonly vad: VoiceActivityDetector;
  private readonly rowBins: Int32Array;
  private readonly hp = { x1: 0, x2: 0, y1: 0, y2: 0, b0: 0, a1: 0, a2: 0 };

  constructor(readonly rate: number, private readonly options: AnalyzerOptions = {}) {
    this.hop = Math.round(rate * HOP_SECONDS);
    this.yin = new Yin(PITCH_RATE, options.minHz ?? 60, options.maxHz ?? 700);
    this.pitchResampler = new FrameResampler(rate, PITCH_RATE, this.yin.frameLength);
    this.cepstrum = new CepstralPeak(PITCH_RATE, Math.round(PITCH_RATE * 0.05));
    this.cppResampler = new FrameResampler(rate, PITCH_RATE, this.cepstrum.frameLength);
    this.formants = new FormantTracker(rate);
    this.spectrum = new PowerSpectrum(Math.round(rate * 0.04), FFT_SIZE);
    this.vad = new VoiceActivityDetector(HOP_SECONDS, options.vadMarginDb);
    this.tail = new Float64Array(Math.max(
      this.pitchResampler.inputLength, this.cppResampler.inputLength, this.formants.inputLength,
      this.spectrum.frameLength, Math.ceil(rate * Math.max(MAX_HARMONIC_WINDOW, MAX_HNR_WINDOW)) + 32,
    ));
    this.pending = new Float64Array(this.hop);
    this.rowBins = Int32Array.from({ length: SPECTRUM_BINS + 1 }, (_, i) =>
      Math.max(0, Math.round((spectrumRowToHz(i - 0.5) * FFT_SIZE) / rate)));

    // Second-order Butterworth high-pass at 40 Hz: removes DC offset and handling rumble.
    const k = Math.tan((Math.PI * 40) / rate);
    const n = 1 / (1 + Math.SQRT2 * k + k * k);
    this.hp.b0 = n;
    this.hp.a1 = 2 * (k * k - 1) * n;
    this.hp.a2 = (1 - Math.SQRT2 * k + k * k) * n;
  }

  process(chunk: ArrayLike<number>): Frame[] {
    const out: Frame[] = [];
    for (let i = 0; i < chunk.length; i++) {
      this.pending[this.fill++] = chunk[i];
      if (this.fill === this.hop) {
        out.push(this.step());
        this.fill = 0;
      }
    }
    return out;
  }

  private step(): Frame {
    const { tail, pending, hop, hp, options } = this;
    let clipped = 0;
    tail.copyWithin(0, hop);
    const at = tail.length - hop;
    for (let i = 0; i < hop; i++) {
      const x = pending[i];
      if (Math.abs(x) >= 0.985) clipped++;
      const y = hp.b0 * (x - 2 * hp.x1 + hp.x2) - hp.a1 * hp.y1 - hp.a2 * hp.y2;
      hp.x2 = hp.x1; hp.x1 = x; hp.y2 = hp.y1; hp.y1 = y;
      tail[at + i] = y;
    }
    this.count++;

    // Level over 30 ms keeps at least two periods of low voices in the measurement.
    const span = hop * 3;
    let energy = 0;
    for (let i = tail.length - span; i < tail.length; i++) energy += tail[i] * tail[i];
    const level = ampToDb(Math.sqrt(energy / span));

    const pitch = this.yin.estimate(this.pitchResampler.process(tail), this.lastF0);
    const vad = this.vad.update(level, pitch.aperiodicity, pitch.f0);
    if (vad.voiced) { this.lastF0 = pitch.f0; this.unvoicedRun = 0; }
    else if (++this.unvoicedRun > 30) this.lastF0 = NaN;

    const frame: Frame = {
      t: (this.count * hop) / this.rate,
      level, floor: vad.floor, clipped: clipped > 1, voiced: vad.voiced, speech: vad.speech,
      f0: vad.voiced ? pitch.f0 : NaN,
      aperiodicity: pitch.aperiodicity,
      detailed: false,
      f1: NaN, f2: NaN, f3: NaN, f4: NaN, phi: NaN,
      h1h2: NaN, h1a3: NaN, tilt: NaN, centroid: NaN, hnr: NaN, cpp: NaN,
    };

    const slow = vad.voiced && this.count % 2 === 0;
    if (slow || options.onSpectrum) {
      const power = this.spectrum.compute(tail);
      options.onSpectrum?.(this.column(power));
      if (slow) frame.centroid = spectralCentroid(power, this.rate, FFT_SIZE);
    }
    if (slow) {
      frame.detailed = true;
      const fm = this.formants.analyze(tail);
      [frame.f1, frame.f2, frame.f3, frame.f4] = fm.frequencies;
      frame.phi = fm.phi;
      const source = sourceMeasures(tail, this.rate, pitch.f0, fm.frequencies);
      frame.h1h2 = source.h1h2;
      frame.h1a3 = source.h1a3;
      frame.tilt = source.tilt;
      frame.hnr = harmonicsToNoise(tail, this.rate, pitch.f0);
      frame.cpp = this.cepstrum.compute(this.cppResampler.process(tail), pitch.f0);
    }
    return frame;
  }

  private column(power: Float64Array): Uint8Array {
    const col = new Uint8Array(SPECTRUM_BINS);
    for (let r = 0; r < SPECTRUM_BINS; r++) {
      const lo = this.rowBins[r], hi = Math.max(lo + 1, this.rowBins[r + 1]);
      let peak = 0;
      for (let k = lo; k < hi && k < power.length; k++) if (power[k] > peak) peak = power[k];
      const v = (powToDb(peak) - SPECTRUM_MIN_DB) / (SPECTRUM_MAX_DB - SPECTRUM_MIN_DB);
      col[r] = v <= 0 ? 0 : v >= 1 ? 255 : v * 255;
    }
    return col;
  }
}
