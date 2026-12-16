export const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);

/** Linear ramp: 0 at or below `lo`, 1 at or above `hi`. */
export const ramp = (x: number, lo: number, hi: number) => clamp((x - lo) / (hi - lo), 0, 1);

export const logistic = (x: number) => 1 / (1 + Math.exp(-x));

export const semitones = (hz: number, refHz: number) => 12 * Math.log2(hz / refHz);

/** Amplitude ratio to decibels, floored so silence stays finite. */
export const ampToDb = (a: number) => 20 * Math.log10(Math.max(a, 1e-10));

export const powToDb = (p: number) => 10 * Math.log10(Math.max(p, 1e-20));

/** Least-squares line through (x_i, y_i). */
export function linearFit(x: ArrayLike<number>, y: ArrayLike<number>) {
  const n = x.length;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let i = 0; i < n; i++) {
    sx += x[i]; sy += y[i]; sxx += x[i] * x[i]; sxy += x[i] * y[i];
  }
  const d = n * sxx - sx * sx;
  const slope = d ? (n * sxy - sx * sy) / d : 0;
  return { slope, intercept: n ? (sy - slope * sx) / n : 0 };
}

/** Vertex offset (in samples, -0.5..0.5) and height of the parabola through three points. */
export function parabolic(a: number, b: number, c: number) {
  const d = a - 2 * b + c;
  if (Math.abs(d) < 1e-15) return { offset: 0, value: b };
  const offset = clamp((0.5 * (a - c)) / d, -0.5, 0.5);
  return { offset, value: b - 0.25 * (a - c) * offset };
}
