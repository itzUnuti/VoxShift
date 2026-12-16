import { describe, expect, it } from 'vitest';
import { aggregate } from '../src/dsp/aggregate';
import { Analyzer } from '../src/dsp/analyzer';
import { formantScale } from '../src/dsp/vocalTract';
import { formantsOf, mix, noise, rms, sine, vowel, VOWELS } from './synth';

const run = (x: Float32Array, rate = 48000) => new Analyzer(rate).process(x);
const off = (a: number, b: number) => Math.abs(a / b - 1);

describe('formants on synthetic vowels', () => {
  const cases = (['m', 'w'] as const).flatMap((g) => (g === 'm' ? [100, 150] : [165, 230]).flatMap((f0) => VOWELS.map((v) => [g, f0, v] as const)));
  it.each(cases)('%s at %i Hz, /%s/', (group, f0, name) => {
    const truth = formantsOf(group, name);
    const a = aggregate(run(vowel({ f0: (t) => f0 * (1 + 0.03 * Math.sin(19 * t)), formants: truth, seconds: 0.6, rate: 48000 })));
    expect(off(a.phi, formantScale(truth))).toBeLessThan(0.04);
    // Harmonics sample F1 coarsely, so it carries the largest error.
    expect(Math.abs(a.f1 - truth[0])).toBeLessThan(Math.max(50, f0 * 0.3));
    expect(off(a.f2, truth[1])).toBeLessThan(0.06);
    expect(off(a.f3, truth[2])).toBeLessThan(0.05);
    expect(off(a.f4, truth[3])).toBeLessThan(0.05);
  });

  it('agrees between 44.1 and 48 kHz', () => {
    const at = (rate: number) => aggregate(run(vowel({ f0: 170, formants: formantsOf('w', 'eh'), seconds: 0.6, rate }), rate));
    const a = at(44100), b = at(48000);
    expect(off(a.f0, b.f0)).toBeLessThan(0.002);
    expect(off(a.phi, b.phi)).toBeLessThan(0.02);
  });
});

describe('switching voices without a pause', () => {
  it.each([[110, 220], [220, 110], [115, 215], [130, 390]])('follows a jump from %i to %i Hz', (from, to) => {
    const part = (f0: number) => vowel({ f0, formants: formantsOf('m', 'eh'), seconds: 1, rate: 48000 });
    const analyzer = new Analyzer(48000);
    analyzer.process(part(from));
    const after = analyzer.process(part(to)).slice(10);
    for (const f of after) expect(off(f.f0, to)).toBeLessThan(0.03);
  });
});

describe('voice activity', () => {
  it('ignores digital silence and steady noise', () => {
    expect(aggregate(run(new Float32Array(96000))).voicedSeconds).toBe(0);
    expect(aggregate(run(noise(4, 48000, 0.02))).voicedSeconds).toBeLessThan(0.05);
  });
  it('ignores clicks', () => {
    const x = noise(3, 48000, 0.0005);
    for (let i = 10000; i < x.length; i += 14400) x[i] = 0.8;
    expect(aggregate(run(x)).voicedSeconds).toBeLessThan(0.05);
  });
  it('finds speech between pauses and keeps long vowels', () => {
    const v = vowel({ f0: 140, formants: formantsOf('m', 'ah'), seconds: 6, rate: 48000 });
    const x = noise(9, 48000, 0.0008);
    for (let i = 0; i < v.length; i++) x[i + 72000] += v[i];
    const a = aggregate(run(x));
    expect(a.voicedSeconds).toBeGreaterThan(5.7);
    expect(a.voicedSeconds).toBeLessThan(6.2);
    expect(a.snr).toBeGreaterThan(30);
  });
  it('reports NaN, not a number, when nothing was voiced', () => {
    const a = aggregate(run(noise(1, 48000, 0.01)));
    for (const k of ['f0', 'phi', 'hnr', 'h1h2', 'vtl'] as const) expect(a[k]).toBeNaN();
  });
});

describe('level, clipping and prosody', () => {
  it('reads dBFS', () => {
    const f = run(sine(200, 0.5, 48000, 0.5));
    expect(f[f.length - 1].level).toBeCloseTo(20 * Math.log10(0.5 / Math.SQRT2), 1);
  });
  it('flags clipped input', () => {
    const x = sine(200, 0.5, 48000, 2).map((v) => Math.max(-1, Math.min(1, v)));
    expect(aggregate(run(x)).clipRatio).toBeGreaterThan(0.9);
  });
  it('measures melodic range and steadiness', () => {
    const f0 = (t: number) => 180 * 2 ** ((3 * Math.sin(2 * Math.PI * 0.5 * t)) / 12);
    const a = aggregate(run(vowel({ f0, formants: formantsOf('w', 'uh'), seconds: 4, rate: 48000 })));
    expect(a.rangeSt).toBeGreaterThan(5.5);
    expect(a.rangeSt).toBeLessThan(6.2);
    expect(a.f0SdSt).toBeCloseTo(3 / Math.SQRT2, 0);
    expect(a.melodySt).toBeCloseTo(3 / Math.SQRT2, 0);
    const flat = aggregate(run(vowel({ f0: 180, formants: formantsOf('w', 'uh'), seconds: 2, rate: 48000 })));
    expect(flat.steadinessCents).toBeLessThan(5);
    expect(flat.steadinessCents).toBeLessThan(a.steadinessCents);
  });
  it('lowers HNR and CPP when breath noise is added', () => {
    const v = vowel({ f0: 200, formants: formantsOf('w', 'ah'), seconds: 1.5, rate: 48000 });
    const clear = aggregate(run(v)), breathy = aggregate(run(mix(v, noise(1.5, 48000, rms(v) * 0.3))));
    expect(breathy.hnr).toBeLessThan(clear.hnr - 8);
    expect(breathy.cpp).toBeLessThan(clear.cpp - 5);
  });
});

it('runs far faster than real time', () => {
  const x = vowel({ f0: 150, formants: formantsOf('m', 'ah'), seconds: 3, rate: 48000 });
  const start = performance.now();
  new Analyzer(48000, { onSpectrum: () => {} }).process(x);
  expect(performance.now() - start).toBeLessThan(1500);
});
