import { PRESETS, type Band, type GoalId, type Target } from '../perception/goals';
import { DEFAULT_WEIGHTS, type CueWeights } from '../perception/model';
import { createStore, useStore } from './store';

export type Lang = 'fr' | 'en';

export interface Settings {
  lang: Lang;
  deviceId: string;
  sampleRate: 44100 | 48000;
  autoGainControl: boolean;
  echoCancellation: boolean;
  noiseSuppression: boolean;
  minHz: number;
  maxHz: number;
  vadMarginDb: number;
  goal: GoalId;
  custom: Target;
  weights: CueWeights;
  /** Reference zones drawn on the pitch and resonance charts. */
  zones: { show: boolean; target: boolean; lowF0: Band; highF0: Band; lowPhi: Band; highPhi: Band };
  colors: { low: string; mid: string; high: string };
  historySeconds: number;
  compact: boolean;
  blind: boolean;
  referenceId: string | null;
}

export const DEFAULTS: Settings = {
  lang: typeof navigator !== 'undefined' && navigator.language.startsWith('fr') ? 'fr' : 'en',
  deviceId: '',
  sampleRate: 48000,
  autoGainControl: false,
  echoCancellation: false,
  noiseSuppression: false,
  minHz: 60,
  maxHz: 700,
  vadMarginDb: 9,
  goal: 'feminization',
  custom: PRESETS.androgyny,
  weights: DEFAULT_WEIGHTS,
  // Average plus or minus one between-speaker SD; see docs/SCIENCE.md.
  zones: { show: true, target: true, lowF0: [107, 146], highF0: [182, 220], lowPhi: [486, 526], highPhi: [567, 618] },
  colors: { low: '#338ced', mid: '#a3adc0', high: '#e76624' },
  historySeconds: 15,
  compact: false,
  blind: false,
  referenceId: null,
};

const KEY = 'voxshift.settings';

function load(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    return {
      ...DEFAULTS, ...saved,
      zones: { ...DEFAULTS.zones, ...saved.zones },
      colors: { ...DEFAULTS.colors, ...saved.colors },
      weights: { ...DEFAULTS.weights, ...saved.weights },
      custom: { ...DEFAULTS.custom, ...saved.custom },
      // A hidden result left over from another day would look like a fault.
      blind: false,
    };
  } catch {
    return DEFAULTS;
  }
}

export const settings = createStore<Settings>(load(), (s) => localStorage.setItem(KEY, JSON.stringify(s)));
export const useSettings = () => useStore(settings);

/** Inline bilingual text: `const t = useText(); t('Bonjour', 'Hello')`. */
export function useText() {
  const { lang } = useSettings();
  return (fr: string, en: string) => (lang === 'fr' ? fr : en);
}
