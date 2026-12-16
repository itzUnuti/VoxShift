import { describe, expect, it } from 'vitest';
import { aggregate, type Aggregate } from '../src/dsp/aggregate';
import { Analyzer } from '../src/dsp/analyzer';
import { coach } from '../src/perception/coach';
import { PRESETS } from '../src/perception/goals';
import { categorize, estimate, vocalWeight } from '../src/perception/model';
import { ANCHORS } from '../src/perception/references';
import { formantsOf, vowel, VOWELS } from './synth';

const base = {
  duration: 12, voicedSeconds: 8, f0: 158, f0Mean: 158, f0Min: 120, f0Max: 210, f0Low: 130, f0High: 190,
  rangeSt: 6, f0SdSt: 3, melodySt: 3, finalSlope: -5, steadinessCents: 20, f1: 550, f2: 1550, f3: 2650, f4: 3850, phi: 549.25, phiSd: 30,
  vtl: 15.9, h1h2: 1.55, h1a3: 18.6, tilt: -11, centroid: 900, hnr: 18, cpp: 25, level: -25, levelSd: 4, peakLevel: -12,
  noiseFloor: -65, snr: 40, clipRatio: 0, formantCoverage: 0.95,
};
/** Steady voice: means equal medians. */
const voice = (o: Partial<Aggregate> = {}): Aggregate => {
  const a = { ...base, ...o };
  return { ...a, f0Mean: a.f0, phiMean: a.phi, h1h2Mean: a.h1h2, h1a3Mean: a.h1a3 };
};
const male = { f0: 125, phi: ANCHORS.phi.low, h1a3: 13.8, h1h2: 0, melodySt: 2 };
const female = { f0: 200, phi: ANCHORS.phi.high, h1a3: 23.4, h1h2: 3.1, melodySt: 4 };
const score = (o: Partial<Aggregate>) => estimate(voice(o), 'session').score;

describe('perception estimate', () => {
  it('is centred and symmetric by construction', () => {
    expect(score({})).toBeCloseTo(50, 0);
    expect(score(male)).toBeCloseTo(15, 0);
    expect(score(female)).toBeCloseTo(85, 0);
  });

  // Hillenbrand & Clark (2009): shifting F0 or formants alone is usually not enough to change the percept.
  it('does not let pitch or formants alone flip a voice', () => {
    const pitchOnly = score({ ...male, f0: female.f0 });
    const formantsOnly = score({ ...male, phi: female.phi });
    const both = score({ ...male, f0: female.f0, phi: female.phi });
    expect(pitchOnly).toBeLessThan(50);
    expect(formantsOnly).toBeLessThan(50);
    expect(both).toBeGreaterThan(65);
    expect(pitchOnly).toBeGreaterThanOrEqual(formantsOnly);
  });

  it('has contributions that add up to the score', () => {
    const e = estimate(voice({ f0: 210, phi: 520 }), 'session');
    const logit = e.cues.reduce((s, c) => s + c.contribution, 0);
    expect(100 / (1 + Math.exp(-logit))).toBeCloseTo(e.score, 6);
    expect(e.cues.reduce((s, c) => s + c.share, 0)).toBeCloseTo(1, 6);
  });

  it('gives no score without resonance, voice, or usable signal', () => {
    for (const bad of [{ phi: NaN, formantCoverage: 0 }, { voicedSeconds: 0 }, { voicedSeconds: 0.5 }, { snr: 5, clipRatio: 0.2 }]) {
      const e = estimate(voice(bad), 'session');
      expect(e.score).toBeNaN();
      expect(e.sufficient).toBe(false);
      expect(e.reasons.length).toBeGreaterThan(0);
    }
  });

  it('leaves prosody out of short windows', () => {
    const e = estimate(voice({ voicedSeconds: 0.2 }), 'instant');
    expect(e.sufficient).toBe(true);
    expect(e.cues.find((c) => c.id === 'prosody')!.available).toBe(false);
  });

  it('names bands', () => {
    expect([5, 20, 35, 50, 65, 80, 95].map(categorize)).toEqual([
      'stronglyMasculine', 'masculine', 'slightlyMasculine', 'androgynous', 'slightlyFeminine', 'feminine', 'stronglyFeminine',
    ]);
  });
});

describe('end to end on synthetic speech', () => {
  const speak = (g: 'm' | 'w', f0: number, slope = -12) => {
    const analyzer = new Analyzer(48000);
    return aggregate(VOWELS.flatMap((v) => analyzer.process(
      vowel({ f0: (t) => f0 * (1 + 0.12 * Math.sin(8 * t)), formants: formantsOf(g, v), seconds: 0.7, rate: 48000, slope }))));
  };
  it('moves with both cues together and stays between with one', () => {
    const [low, pitchOnly, both] = [speak('m', 115), speak('m', 215), speak('w', 215)].map((a) => estimate(a, 'session').score);
    expect(low).toBeLessThan(35);
    expect(both).toBeGreaterThan(65);
    expect(pitchOnly).toBeGreaterThan(low);
    expect(pitchOnly).toBeLessThan(both - 10);
  });
  it('averages the session when two voices alternate', () => {
    const analyzer = new Analyzer(48000);
    const say = (g: 'm' | 'w', f0: number, seconds: number) =>
      analyzer.process(vowel({ f0, formants: formantsOf(g, 'eh'), seconds, rate: 48000 }));
    const low = estimate(aggregate(say('m', 115, 4)), 'session').score;
    const mixed = estimate(aggregate([...say('m', 115, 4), ...say('w', 215, 4)]), 'session').score;
    expect(mixed).toBeGreaterThan(low + 15);
    expect(mixed).toBeLessThan(75);
  });
  it('hears a steeper source as lighter', () => {
    expect(vocalWeight(speak('m', 150, -16))).toBeLessThan(vocalWeight(speak('m', 150, -8)) - 15);
  });
});

describe('coach', () => {
  const tips = (o: Partial<Aggregate>, extra = {}) => {
    const now = voice(o);
    return coach({ goal: 'feminization', target: PRESETS.feminization, now, before: null, estimate: estimate(now, 'medium'), voicedTotal: 60, ...extra });
  };
  it('reports a pitch and resonance mismatch', () => {
    expect(tips({ f0: 215, phi: 505 }).map((t) => t.id)).toContain('pitchOverResonance');
  });
  it('confirms the target', () => {
    expect(tips(female).map((t) => t.id)).toContain('inTarget');
  });
  it('says nothing but "insufficient" without usable data', () => {
    expect(tips({ phi: NaN, formantCoverage: 0 }).map((t) => t.id)).toEqual(['insufficient']);
  });
  it('follows the change in weight against the previous window', () => {
    expect(tips({ ...female }, { before: voice(male) }).map((t) => t.en)).toContain('Your vocal weight is decreasing.');
  });
  it('asks for a break after long phonation', () => {
    expect(tips({}, { voicedTotal: 1500 })[0].id).toBe('break');
  });
});
