/** Speed of sound in the warm, humid air of the vocal tract, cm/s. */
export const SPEED_OF_SOUND = 35000;

/**
 * Weights of the "Proposed" estimator, Table 2 of Lammert & Narayanan (2015),
 * doi:10.1371/journal.pone.0132193. Higher formants weigh more because articulation moves them less.
 */
export const LAMMERT_WEIGHTS = [0.089, 0.102, 0.121, 0.669] as const;

/**
 * Formant scale PHI (Hz): first resonance of the uniform tube that best explains the measured
 * formants. PHI = sum(w_n * F_n / (2n-1)) / sum(w_n). Missing formants are left out and the
 * remaining weights renormalised, which makes the F1-F3 version more vowel dependent.
 */
export function formantScale(formants: ArrayLike<number>): number {
  let sum = 0, total = 0;
  for (let i = 0; i < 4; i++) {
    const f = formants[i];
    if (!Number.isFinite(f)) continue;
    sum += (LAMMERT_WEIGHTS[i] * f) / (2 * i + 1);
    total += LAMMERT_WEIGHTS[i];
  }
  return total > 0.3 ? sum / total : NaN;
}

/** Effective acoustic length (cm) of a quarter-wave tube with first resonance PHI. */
export const vocalTractLength = (phi: number) => SPEED_OF_SOUND / (4 * phi);
