import type { CategoryId, CueId, Reason } from '../perception/model';

/** Formats a number, or an en dash when it was not measured. */
export const num = (x: number, digits = 0) => (Number.isFinite(x) ? x.toFixed(digits).replace('-', '−') : '–');

export const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export function noteName(hz: number): string {
  if (!Number.isFinite(hz)) return '';
  const midi = Math.round(69 + 12 * Math.log2(hz / 440));
  return `${NOTES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

type Text = { fr: string; en: string };

export const CATEGORY_TEXT: Record<CategoryId, Text> = {
  stronglyMasculine: { fr: 'Très masculine', en: 'Strongly masculine' },
  masculine: { fr: 'Masculine', en: 'Masculine' },
  slightlyMasculine: { fr: 'Légèrement masculine', en: 'Slightly masculine' },
  androgynous: { fr: 'Androgyne', en: 'Androgynous' },
  slightlyFeminine: { fr: 'Légèrement féminine', en: 'Slightly feminine' },
  feminine: { fr: 'Féminine', en: 'Feminine' },
  stronglyFeminine: { fr: 'Très féminine', en: 'Strongly feminine' },
};

export const CUE_TEXT: Record<CueId, Text> = {
  pitch: { fr: 'Hauteur', en: 'Pitch' },
  resonance: { fr: 'Résonance', en: 'Resonance' },
  weight: { fr: 'Poids vocal', en: 'Vocal weight' },
  prosody: { fr: 'Mélodie', en: 'Melody' },
};

export const REASON_TEXT: Record<Reason, Text> = {
  noVoice: { fr: 'aucune voix détectée', en: 'no voice detected' },
  tooShort: { fr: 'pas encore assez de voix', en: 'not enough voice yet' },
  noisy: { fr: 'bruit de fond trop présent', en: 'too much background noise' },
  clipping: { fr: 'le micro sature', en: 'microphone is clipping' },
  formants: { fr: 'résonance difficile à lire', en: 'resonance hard to read' },
  highPitch: { fr: 'hauteur trop élevée pour lire la résonance', en: 'pitch too high to read resonance' },
};
