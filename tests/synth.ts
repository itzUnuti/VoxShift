/** Synthetic signals with known ground truth. Used by the tests only, never by the application. */

export function sine(hz: number, seconds: number, rate: number, amp = 0.5): Float32Array {
  return Float32Array.from({ length: Math.round(seconds * rate) }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / rate));
}

/** Sum of harmonics with explicit levels in dB. */
export function harmonics(f0: number, levelsDb: number[], seconds: number, rate: number, amp = 0.2): Float32Array {
  return Float32Array.from({ length: Math.round(seconds * rate) }, (_, i) => {
    let s = 0;
    levelsDb.forEach((db, h) => { s += 10 ** (db / 20) * Math.sin((2 * Math.PI * f0 * (h + 1) * i) / rate + h * h); });
    return amp * s;
  });
}

/** Deterministic generator, so failures reproduce. */
export function random(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function noise(seconds: number, rate: number, rms: number, seed = 1): Float32Array {
  const r = random(seed);
  return Float32Array.from({ length: Math.round(seconds * rate) }, () =>
    rms * Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r()));
}

export const mix = (a: Float32Array, b: Float32Array) => a.map((x, i) => x + (b[i] ?? 0));

export const rms = (x: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return Math.sqrt(s / x.length);
};

export interface VowelOptions {
  f0: number | ((t: number) => number);
  formants: number[];
  seconds: number;
  rate: number;
  /** Source slope in dB/octave: -12 is modal, steeper is lighter. */
  slope?: number;
  /** Extra level of the first harmonic over the slope, dB. */
  h1Boost?: number;
  level?: number;
}

/** Band-limited harmonic source with a known slope, filtered by cascaded formant resonators (Klatt 1980). */
export function vowel({ f0, formants, seconds, rate, slope = -12, h1Boost = 0, level = 0.1 }: VowelOptions): Float32Array {
  const n = Math.round(seconds * rate);
  const pitch = typeof f0 === 'function' ? f0 : () => f0;
  const x = new Float64Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const f = pitch(i / rate);
    phase += (2 * Math.PI * f) / rate;
    for (let h = 1; h * f < rate * 0.45; h++) {
      x[i] += 10 ** ((slope * Math.log2(h) + (h === 1 ? h1Boost : 0)) / 20) * Math.sin(h * phase);
    }
  }
  // Lip radiation, then resonators.
  for (let i = n - 1; i > 0; i--) x[i] -= 0.98 * x[i - 1];
  for (const f of formants) {
    const bw = 50 + f * 0.03;
    const c = -Math.exp((-2 * Math.PI * bw) / rate);
    const b = 2 * Math.exp((-Math.PI * bw) / rate) * Math.cos((2 * Math.PI * f) / rate);
    const a = 1 - b - c;
    let y1 = 0, y2 = 0;
    for (let i = 0; i < n; i++) {
      const y = a * x[i] + b * y1 + c * y2;
      y2 = y1; y1 = y; x[i] = y;
    }
  }
  const g = level / rms(x);
  return Float32Array.from(x, (v) => v * g);
}

/** F1-F4 means for men and women, Hillenbrand et al. (1995). F5 and up follow the uniform-tube spacing. */
const H95: Record<'m' | 'w', Record<string, number[]>> = {
  m: {
    ae: [591, 1930, 2595, 3642], ah: [756, 1309, 2535, 3684], eh: [588, 1803, 2604, 3699], iy: [343, 2323, 3001, 3658],
    oo: [469, 1123, 2435, 3401], uh: [621, 1181, 2548, 3564], uw: [380, 992, 2355, 3378],
  },
  w: {
    ae: [676, 2335, 2973, 4315], ah: [921, 1526, 2832, 4291], eh: [727, 2063, 2953, 4312], iy: [437, 2761, 3373, 4353],
    oo: [519, 1229, 2829, 4061], uh: [760, 1416, 2901, 4133], uw: [460, 1106, 2735, 4116],
  },
};
export const VOWELS = Object.keys(H95.m);
export function formantsOf(group: 'm' | 'w', name: string): number[] {
  const scale = group === 'm' ? 506 : 592;
  return [...H95[group][name], ...[9, 11, 13, 15].map((k) => k * scale)];
}
