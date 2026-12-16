import type { Aggregate } from '../dsp/aggregate';
import { semitones } from '../dsp/math';
import { inBand, type GoalId, type Target } from './goals';
import { breathiness, vocalWeight, type Cue, type CueId, type Estimate } from './model';

export interface Tip {
  id: string;
  tone: 'good' | 'info' | 'hint' | 'care';
  fr: string;
  en: string;
}

export interface CoachInput {
  goal: GoalId;
  target: Target;
  /** Last 10 seconds and the 10 seconds before them. */
  now: Aggregate;
  before: Aggregate | null;
  estimate: Estimate;
  /** Voiced seconds since the session started. */
  voicedTotal: number;
}

const CUE_NAMES: Record<CueId, { fr: string; en: string }> = {
  pitch: { fr: 'Votre hauteur', en: 'Your pitch' },
  resonance: { fr: 'Votre résonance', en: 'Your resonance' },
  weight: { fr: 'Votre poids vocal', en: 'Your vocal weight' },
  prosody: { fr: 'Votre mélodie', en: 'Your melodic variation' },
};

/** The cue pulling hardest on the result, whichever way it pulls. */
export const dominantCue = (cues: Cue[]): Cue | undefined =>
  cues.filter((c) => c.available).sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))[0];

/**
 * Turns measurements into at most three remarks. Every rule reads a value the analyser measured;
 * none asks for effort, loudness or going past a comfortable range.
 */
export function coach({ goal, target, now, before, estimate, voicedTotal }: CoachInput): Tip[] {
  const tips: (Tip & { priority: number })[] = [];
  const add = (priority: number, id: string, tone: Tip['tone'], fr: string, en: string) =>
    tips.push({ priority, id, tone, fr, en });

  if (voicedTotal > 20 * 60) {
    add(100, 'break', 'care',
      `${Math.round(voicedTotal / 60)} minutes de phonation cumulées. C'est un bon moment pour une pause et un peu d'eau.`,
      `${Math.round(voicedTotal / 60)} minutes of voicing so far. A good time for a pause and some water.`);
  }
  if (now.clipRatio > 0.01) {
    add(95, 'clipping', 'care',
      'Le micro sature : baissez son gain ou éloignez-vous un peu. Inutile de parler moins fort si c’est confortable.',
      'The microphone is clipping: lower its gain or move back a little.');
  }
  if (!estimate.sufficient) {
    add(90, 'insufficient', 'info',
      'Confiance insuffisante pour une évaluation fiable.',
      'Insufficient confidence to provide an accurate assessment.');
    return finish(tips);
  }

  const inside = inBand(estimate.score, target.score);
  if (inside) {
    add(60, 'inTarget', 'good',
      'Votre voix est actuellement dans votre plage cible.',
      'Your voice is currently within your selected target range.');
  }

  const by = Object.fromEntries(estimate.cues.map((c) => [c.id, c])) as Record<CueId, Cue>;
  const gap = by.pitch.score - by.resonance.score;
  if (gap > 28) {
    add(70, 'pitchOverResonance', 'info',
      'Votre hauteur est relativement haute, mais votre résonance reste comparativement basse.',
      'Your pitch is relatively high, but your resonance remains comparatively low.');
  } else if (gap < -28) {
    add(70, 'resonanceOverPitch', 'info',
      'Votre résonance est relativement claire, mais votre hauteur reste comparativement basse.',
      'Your resonance is relatively bright, but your pitch remains comparatively low.');
  }

  const weight = vocalWeight(now);
  if (before && before.voicedSeconds > 2) {
    const dw = weight - vocalWeight(before);
    if (dw < -10) add(50, 'weightDown', 'info', 'Votre poids vocal diminue.', 'Your vocal weight is decreasing.');
    if (dw > 10) add(50, 'weightUp', 'info', 'Votre poids vocal augmente.', 'Your vocal weight is increasing.');
    const dp = now.phi - before.phi;
    if (dp > 15) add(48, 'resUp', 'info', 'Votre résonance devient plus claire.', 'Your resonance is getting brighter.');
    if (dp < -15) add(48, 'resDown', 'info', 'Votre résonance devient plus sombre.', 'Your resonance is getting darker.');
    // Rising pitch with falling harmonicity is a measurable sign that the voice may be working harder.
    if (semitones(now.f0, before.f0) > 2 && before.hnr - now.hnr > 4) {
      add(80, 'effort', 'care',
        'La hauteur monte et la voix devient moins régulière. Revenez à une hauteur confortable, sans forcer.',
        'Pitch is rising while the voice gets less regular. Ease back to a comfortable pitch.');
    }
  }

  if (now.voicedSeconds > 3) {
    const steadyResonance = now.phiSd < 45;
    if (steadyResonance && now.f0SdSt > 4) {
      add(40, 'resSteadyPitchVaries', 'info',
        'Votre résonance est régulière, mais votre hauteur varie beaucoup.',
        'Your resonance is consistent, but your pitch varies considerably.');
    }
    if (now.melodySt < 1.2 && goal !== 'masculinization') {
      add(38, 'flat', 'hint',
        'Votre mélodie est assez plate. Une intonation un peu plus variée est une piste, à volume égal.',
        'Your melody is fairly flat. A little more intonation is worth trying, at the same loudness.');
    }
  }

  if (!inside) {
    const lead = dominantCue(estimate.cues);
    const tooLow = estimate.score < target.score[0];
    const against = estimate.cues
      .filter((c) => c.available && c.share > 0.1 && (tooLow ? c.contribution < 0 : c.contribution > 0))
      .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))[0];
    if (against) {
      const n = CUE_NAMES[against.id];
      add(65, `lever-${against.id}`, 'hint',
        `${n.fr} est ce qui vous éloigne le plus de votre cible. ${ADVICE[against.id][tooLow ? 'up' : 'down'].fr}`,
        `${n.en} is what keeps you furthest from your target. ${ADVICE[against.id][tooLow ? 'up' : 'down'].en}`);
    } else if (lead) {
      const n = CUE_NAMES[lead.id];
      add(45, `lead-${lead.id}`, 'info',
        `${n.fr} est ce qui influence le plus le résultat actuel.`,
        `${n.en} has the most influence on the current result.`);
    }
  }
  if (breathiness(now) > 70 && now.snr > 18) {
    add(42, 'breathy', 'hint',
      'Beaucoup de souffle est mesuré. Si la gorge se dessèche, revenez à une voix plus nette.',
      'A lot of breath noise is measured. If your throat feels dry, return to a clearer voice.');
  }
  return finish(tips);
}

const ADVICE: Record<CueId, Record<'up' | 'down', { fr: string; en: string }>> = {
  pitch: {
    up: { fr: 'Montez par petits pas, en restant confortable.', en: 'Raise it in small steps, staying comfortable.' },
    down: { fr: 'Laissez-la descendre par relâchement, sans appuyer.', en: 'Let it drop by relaxing, without pressing.' },
  },
  resonance: {
    up: { fr: 'Essayez un espace buccal plus petit, langue plus en avant, gorge détendue.', en: 'Try a smaller mouth space with the tongue further forward and a relaxed throat.' },
    down: { fr: 'Essayez un espace plus grand, comme au début d’un bâillement, gorge détendue.', en: 'Try a larger space, like the start of a yawn, with a relaxed throat.' },
  },
  weight: {
    up: { fr: 'Essayez un son plus léger, à volume modéré.', en: 'Try a lighter sound at moderate volume.' },
    down: { fr: 'Essayez un son plus plein, sans augmenter le volume.', en: 'Try a fuller sound without getting louder.' },
  },
  prosody: {
    up: { fr: 'Essayez une intonation un peu plus variée.', en: 'Try slightly more varied intonation.' },
    down: { fr: 'Essayez une intonation un peu plus égale.', en: 'Try slightly more even intonation.' },
  },
};

const finish = (tips: (Tip & { priority: number })[]): Tip[] =>
  tips.sort((a, b) => b.priority - a.priority).slice(0, 3).map(({ id, tone, fr, en }) => ({ id, tone, fr, en }));
