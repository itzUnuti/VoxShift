import type { Aggregate } from '../dsp/aggregate';
import { clamp, logistic, ramp } from '../dsp/math';
import { ANCHORS, type Anchor } from './references';

export type CueId = 'pitch' | 'resonance' | 'weight' | 'prosody';
export type CueWeights = Record<CueId, number>;

/**
 * Relative cue weights. Order follows Skuk & Schweinberger (2014): F0, then formants, then spectral
 * level. Magnitudes are informed by the regression importances in Chen et al. (2022), where mean F0
 * carried 44 % (men) and 24 % (women). They were NOT fitted to listener ratings.
 */
export const DEFAULT_WEIGHTS: CueWeights = { pitch: 40, resonance: 38, weight: 14, prosody: 8 };

/** An anchor voice maps to 15 or 85, leaving room beyond the averages. */
const LOGIT_PER_UNIT = Math.log(85 / 15);
const MAX_POSITION = 2.2;

/** -1 at the typical men's average, +1 at the typical women's average. */
export function position(x: number, { low, high }: Anchor, log = false): number {
  const f = log ? Math.log : (v: number) => v;
  const mid = (f(low) + f(high)) / 2;
  return clamp((f(x) - mid) / ((f(high) - f(low)) / 2), -MAX_POSITION, MAX_POSITION);
}

export const positionToScore = (p: number) => 100 * logistic(LOGIT_PER_UNIT * p);

/** Vocal weight index, 0 light to 100 heavy. Experimental: anchors depend on the microphone. */
export function vocalWeight(a: Pick<Aggregate, 'h1h2' | 'h1a3'>): number {
  const p = lightness(a);
  return Number.isFinite(p) ? 100 - positionToScore(p) : NaN;
}

function lightness(a: Pick<Aggregate, 'h1h2' | 'h1a3'>): number {
  if (!Number.isFinite(a.h1h2) || !Number.isFinite(a.h1a3)) return NaN;
  return 0.65 * position(a.h1a3, ANCHORS.h1a3) + 0.35 * position(a.h1h2, ANCHORS.h1h2);
}

/**
 * Breathiness index, 0 clear to 100 breathy, from HNR and cepstral prominence. The end points are
 * internal conventions. It is displayed but carries no weight: evidence on gender is mixed.
 */
export function breathiness(a: Pick<Aggregate, 'hnr' | 'cpp'>): number {
  if (!Number.isFinite(a.hnr) || !Number.isFinite(a.cpp)) return NaN;
  return 100 * (0.5 * (1 - ramp(a.hnr, 4, 22)) + 0.5 * (1 - ramp(a.cpp, 12, 30)));
}

export interface Cue {
  id: CueId;
  available: boolean;
  /** Share of the total after missing cues are removed, 0..1. */
  share: number;
  /** Where this cue alone would sit, 0..100. */
  score: number;
  /** Signed effect on the result: negative pulls towards masculine. Sums to the logit of the score. */
  contribution: number;
}

export type Reason = 'noVoice' | 'tooShort' | 'noisy' | 'clipping' | 'formants' | 'highPitch';
export type WindowKind = 'instant' | 'short' | 'medium' | 'session';

export interface Estimate {
  /** 0..100, or NaN when the data do not support an estimate. */
  score: number;
  /** 0..100 signal sufficiency. Not a probability that the score is right. */
  confidence: number;
  sufficient: boolean;
  /** Most limiting factor first. */
  reasons: Reason[];
  cues: Cue[];
}

/** Voiced seconds each window needs: minimum to show anything, then for full confidence. */
const NEEDS: Record<WindowKind, [number, number]> = {
  instant: [0.08, 0.2], short: [0.4, 1], medium: [1.5, 4], session: [3, 8],
};
const MIN_CONFIDENCE = 35;

export function estimate(a: Aggregate, kind: WindowKind, weights: CueWeights = DEFAULT_WEIGHTS): Estimate {
  // Short windows use medians, which shrug off a bad frame. Longer ones use means: after switching
  // between two voices a median would report only the one that was used longer.
  const average = kind === 'medium' || kind === 'session';
  const positions: Record<CueId, number> = {
    pitch: position(average ? a.f0Mean : a.f0, ANCHORS.f0, true),
    resonance: position(average ? a.phiMean : a.phi, ANCHORS.phi),
    weight: lightness(average ? { h1h2: a.h1h2Mean, h1a3: a.h1a3Mean } : a),
    // Melodic variation is meaningless over a syllable.
    prosody: a.voicedSeconds >= 3 ? position(a.melodySt, ANCHORS.melodySt) : NaN,
  };
  const ids = Object.keys(positions) as CueId[];
  const total = ids.reduce((s, id) => s + (Number.isFinite(positions[id]) ? weights[id] : 0), 0);
  const cues = ids.map((id): Cue => {
    const available = Number.isFinite(positions[id]) && total > 0;
    const share = available ? weights[id] / total : 0;
    return {
      id, available, share,
      score: available ? positionToScore(positions[id]) : NaN,
      contribution: available ? share * positions[id] * LOGIT_PER_UNIT : 0,
    };
  });

  const [min, full] = NEEDS[kind];
  const factors: [Reason, number][] = [
    ['tooShort', ramp(a.voicedSeconds, min * 0.5, full)],
    ['noisy', 0.2 + 0.8 * ramp(a.snr, 8, 22)],
    ['clipping', 1 - 0.8 * ramp(a.clipRatio, 0.002, 0.05)],
    ['formants', ramp(a.formantCoverage, 0.15, 0.6)],
    // Above ~300 Hz harmonics are too far apart to trace the formants reliably.
    ['highPitch', 1 - 0.6 * ramp(a.f0, 280, 450)],
  ];
  const voiced = a.voicedSeconds > 0;
  const confidence = voiced ? 100 * factors.reduce((p, [, v]) => p * v, 1) : 0;
  const reasons: Reason[] = voiced
    ? factors.filter(([, v]) => v < 0.75).sort((p, q) => p[1] - q[1]).map(([r]) => r)
    : ['noVoice'];
  // Pitch without resonance would be a pitch meter, which is exactly what this must not be.
  const core = cues[0].available && cues[1].available;
  const sufficient = voiced && core && a.voicedSeconds >= min && confidence >= MIN_CONFIDENCE;
  const score = 100 * logistic(cues.reduce((s, c) => s + c.contribution, 0));
  return { score: sufficient ? score : NaN, confidence, sufficient, reasons, cues };
}

/** Display bands. The limits are conventions of this application. */
export const CATEGORIES = [
  { id: 'stronglyMasculine', max: 15 },
  { id: 'masculine', max: 30 },
  { id: 'slightlyMasculine', max: 43 },
  { id: 'androgynous', max: 57 },
  { id: 'slightlyFeminine', max: 70 },
  { id: 'feminine', max: 85 },
  { id: 'stronglyFeminine', max: 100 },
] as const;
export type CategoryId = (typeof CATEGORIES)[number]['id'];
export const categorize = (score: number): CategoryId => (CATEGORIES.find((c) => score <= c.max) ?? CATEGORIES[6]).id;
