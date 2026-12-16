import { describe, expect, it } from 'vitest';
import { PowerSpectrum } from '../src/dsp/fft';
import { polynomialRoots } from '../src/dsp/lpc';
import { FrameResampler } from '../src/dsp/resample';
import { formantScale, vocalTractLength } from '../src/dsp/vocalTract';
import { harmonicsToNoise, resonanceGain, sourceMeasures, spectralCentroid } from '../src/dsp/voiceQuality';
import { Yin } from '../src/dsp/yin';
import { harmonics, mix, noise, rms, sine } from './synth';

const cents = (a: number, b: number) => 1200 * Math.log2(a / b);

describe('spectrum', () => {
  it('reads a full-scale sine as 0 dB at the right frequency', () => {
    const p = new PowerSpectrum(2048, 4096).compute(sine(1500, 0.1, 48000, 1));
    const k = p.indexOf(Math.max(...p));
    expect((k * 48000) / 4096).toBeCloseTo(1500, -1);
    expect(10 * Math.log10(p[k])).toBeCloseTo(0, 1);
  });

  it('puts the centroid of two equal tones midway', () => {
    const x = mix(sine(1000, 0.2, 48000), sine(3000, 0.2, 48000));
    const c = spectralCentroid(new PowerSpectrum(4096, 4096).compute(x), 48000, 4096);
    expect(Math.abs(c - 2000)).toBeLessThan(15);
  });
});

describe('resampler', () => {
  it.each([44100, 48000])('keeps passband level and rejects aliases from %i Hz', (rate) => {
    const r = () => new FrameResampler(rate, 10000, 500);
    expect(rms(r().process(sine(1000, 0.2, rate)))).toBeCloseTo(0.5 / Math.SQRT2, 2);
    expect(rms(r().process(sine(7000, 0.2, rate)))).toBeLessThan(0.002);
  });
});

describe('YIN pitch', () => {
  const yin = new Yin(16000, 60, 700);
  it.each([70, 98.4, 125, 163.7, 220, 311.1, 440, 620])('finds %f Hz within 5 cents', (f) => {
    const levels = Array.from({ length: Math.floor(6000 / f) }, (_, i) => -8 * Math.log2(i + 1));
    expect(Math.abs(cents(yin.estimate(harmonics(f, levels, 0.1, 16000)).f0, f))).toBeLessThan(5);
  });
  it('finds a missing fundamental', () => {
    const { f0 } = yin.estimate(harmonics(140, [-200, 0, -2, -4, -6], 0.1, 16000));
    expect(Math.abs(cents(f0, 140))).toBeLessThan(5);
  });
  it('stays accurate at 15 dB SNR', () => {
    const clean = harmonics(180, [0, -6, -9, -12, -14], 0.1, 16000);
    const { f0 } = yin.estimate(mix(clean, noise(0.1, 16000, rms(clean) * 10 ** (-15 / 20))));
    expect(Math.abs(cents(f0, 180))).toBeLessThan(25);
  });
  it('reports white noise as aperiodic', () => {
    expect(yin.estimate(noise(0.1, 16000, 0.1)).aperiodicity).toBeGreaterThan(0.4);
  });
});

describe('linear prediction', () => {
  it('finds known polynomial roots', () => {
    // (z^2 - 1.2z + 0.72)(z + 0.5)
    const { re, im } = polynomialRoots([1, -0.7, 0.12, 0.36]);
    const real = Array.from(im).findIndex((v) => Math.abs(v) < 1e-8);
    expect(re[real]).toBeCloseTo(-0.5, 6);
    expect(Math.max(...im)).toBeCloseTo(0.6, 6);
  });
});

describe('vocal tract', () => {
  it('recovers the length of an ideal uniform tube', () => {
    expect(vocalTractLength(formantScale([500, 1500, 2500, 3500]))).toBeCloseTo(17.5, 6);
    expect(formantScale([600, 1800, 3000, NaN])).toBeCloseTo(600, 6);
  });
  it('refuses to guess from F1 and F2 alone', () => {
    expect(formantScale([500, 1500, NaN, NaN])).toBeNaN();
  });
});

describe('harmonic source measures', () => {
  const rate = 48000;
  it.each([[100, 6], [160, 0], [220, -4], [300, 9]])('reads H1-H2 at %i Hz as %i dB', (f0, diff) => {
    const x = harmonics(f0, [0, -diff, -15, -20, -25], 0.1, rate);
    expect(sourceMeasures(x, rate, f0, []).h1h2Raw).toBeCloseTo(diff, 0);
  });
  it('removes the vowel from H1*-H2*', () => {
    const f0 = 200, formants = [420, 2000, 2800];
    const gain = (f: number) => resonanceGain(f, formants[0], rate) + resonanceGain(f, formants[1], rate);
    const x = harmonics(f0, [gain(200), -5 + gain(400), -20], 0.1, rate);
    const m = sourceMeasures(x, rate, f0, formants);
    expect(m.h1h2Raw).toBeLessThan(0);
    expect(m.h1h2).toBeCloseTo(5, 0);
  });
  it('measures tilt in dB per octave', () => {
    const levels = Array.from({ length: 30 }, (_, i) => -9 * Math.log2(i + 1));
    expect(sourceMeasures(harmonics(130, levels, 0.1, rate), rate, 130, []).tilt).toBeCloseTo(-9, 0);
  });
});

describe('harmonics-to-noise ratio', () => {
  it.each([5, 10, 20])('reads a %i dB mixture within 2 dB', (snr) => {
    const clean = harmonics(150, [0, -4, -8, -10, -12, -14], 2, 48000);
    const x = mix(clean, noise(2, 48000, rms(clean) * 10 ** (-snr / 20), 3));
    const values: number[] = [];
    for (let end = 4800; end < x.length; end += 2400) values.push(harmonicsToNoise(x.subarray(0, end), 48000, 150));
    const mean = values.reduce((a, b) => a + b) / values.length;
    expect(Math.abs(mean - snr)).toBeLessThan(2);
  });
});
