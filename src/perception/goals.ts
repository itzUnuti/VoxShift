export type GoalId = 'feminization' | 'masculinization' | 'androgyny' | 'custom';
export type Band = [number, number];

export interface Target {
  score: Band;
  f0: Band;
  phi: Band;
  /** Vocal weight index, 0 light to 100 heavy. */
  weight: Band;
}

/**
 * Starting targets. They are training conventions, editable in the settings, not clinical norms.
 * The feminization F0 band follows the 164-199 Hz of voices heard as feminine in Gelfer & Schofield
 * (2000); the others are placed around the anchors.
 */
export const PRESETS: Record<Exclude<GoalId, 'custom'>, Target> = {
  feminization: { score: [60, 100], f0: [165, 220], phi: [555, 620], weight: [0, 50] },
  masculinization: { score: [0, 40], f0: [90, 140], phi: [470, 535], weight: [50, 100] },
  androgyny: { score: [43, 57], f0: [140, 175], phi: [530, 565], weight: [30, 70] },
};

export const targetOf = (goal: GoalId, custom: Target): Target => (goal === 'custom' ? custom : PRESETS[goal]);

export const inBand = (x: number, [lo, hi]: Band) => x >= lo && x <= hi;
