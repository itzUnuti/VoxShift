/**
 * Anchors used to place a measurement between typical men's and women's averages.
 * They describe populations of speakers, not listeners, and the populations overlap.
 */
export type Provenance =
  /** Computed by scripts/derive-references.mjs from published raw data. */
  | 'derived'
  /** Value stated in a source that was consulted. */
  | 'published'
  /** Part of the value is published; the rest is an assumption explained in the note. */
  | 'partial'
  /** Design choice without a source. */
  | 'assumption';

export interface Anchor {
  low: number;
  high: number;
  provenance: Provenance;
  source: string;
}

export const ANCHORS = {
  /** Hz; interpolated on a log scale. The midpoint is 158 Hz. */
  f0: {
    low: 125, high: 200, provenance: 'published',
    source: 'Titze (1994), conversational averages quoted in JSLHR 2022 (21-00482)',
  },
  /** Formant scale, Hz: 17.3 cm and 14.8 cm effective tract. */
  phi: {
    low: 506, high: 592.5, provenance: 'derived',
    source: 'Hillenbrand et al. (1995) raw data, 45 men and 48 women, weights from Lammert & Narayanan (2015)',
  },
  /** dB. The 9.6 dB gap is in the abstract of the source; the absolute level is not. */
  h1a3: {
    low: 13.8, high: 23.4, provenance: 'partial',
    source: 'Hanson & Chuang (1999): 9.6 dB gap published, absolute position assumed and microphone dependent',
  },
  /** dB. */
  h1h2: {
    low: 0, high: 3.1, provenance: 'partial',
    source: 'Hanson & Chuang (1999): direction published, values assumed',
  },
  /** Semitones (SD of F0 within 2 s of voicing). */
  melodySt: {
    low: 2, high: 4, provenance: 'assumption',
    source: 'Direction from Leung et al. (2018); the numbers are a design choice',
  },
} as const satisfies Record<string, Anchor>;

/**
 * Dispersion between speakers in Hillenbrand et al. (1995), shown as reference zones.
 * F0 comes from isolated /hVd/ words, which run higher than conversation.
 */
export const POPULATION = {
  men: { n: 45, f0: 130.9, f0SdSt: 2.65, phi: 506.0, phiSd: 19.8, f: [510, 1431, 2497, 3535] },
  women: { n: 48, f0: 220.1, f0SdSt: 1.63, phi: 592.5, phiSd: 25.7, f: [598, 1662, 2845, 4155] },
} as const;
