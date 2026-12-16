import { describe, expect, it } from 'vitest';
import { Reporter } from '../src/audio/reporter';
import { encodeWav } from '../src/audio/wav';
import { Analyzer } from '../src/dsp/analyzer';
import { DEFAULT_WEIGHTS } from '../src/perception/model';
import { csvOf } from '../src/storage/export';
import { formantsOf, vowel } from './synth';

describe('WAV export', () => {
  it('round-trips 24-bit samples with a valid header', () => {
    const x = Float32Array.from([0, 0.5, -0.5, 1, -1, 1.7, 0.123456]);
    const v = new DataView(encodeWav(x, 48000));
    expect(v.getUint32(0, false)).toBe(0x52494646);
    expect(v.getUint32(4, true)).toBe(v.byteLength - 8);
    expect(v.getUint32(24, true)).toBe(48000);
    expect(v.getUint32(40, true)).toBe(x.length * 3);
    x.forEach((s, i) => {
      const at = 44 + i * 3;
      const got = (v.getUint16(at, true) + v.getInt8(at + 2) * 65536) / 8388607;
      expect(got).toBeCloseTo(Math.max(-1, Math.min(1, s)), 6);
    });
  });
});

describe('reports', () => {
  it('builds a series with gaps where nothing was voiced', () => {
    const x = new Float32Array(48000 * 4);
    x.set(vowel({ f0: 200, formants: formantsOf('w', 'ah'), seconds: 2, rate: 48000 }), 48000);
    const r = new Reporter(DEFAULT_WEIGHTS);
    for (const f of new Analyzer(48000).process(x)) r.add(f);
    const { series, aggregate } = r.report();
    expect(series.t.length).toBeGreaterThanOrEqual(19);
    expect(series.f0[0]).toBeNaN();
    expect(series.f0[10]).toBeCloseTo(200, 0);
    expect(aggregate.voicedSeconds).toBeGreaterThan(1.8);
  });
});

it('writes CSV with empty cells for missing values and quoted text', () => {
  expect(csvOf([{ a: 1.5, b: NaN, c: 'x,"y"' }])).toBe('a,b,c\r\n1.5,,"x,""y"""\r\n');
});
