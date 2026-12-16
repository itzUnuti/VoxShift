/** Burg's method. Returns the prediction-error polynomial [1, a1, ..., ap]. */
export function burg(x: ArrayLike<number>, order: number): Float64Array {
  const n = x.length;
  const f = Float64Array.from(x);
  const b = Float64Array.from(x);
  let a = new Float64Array(order + 1);
  a[0] = 1;
  for (let m = 1; m <= order; m++) {
    let num = 0, den = 0;
    for (let i = m; i < n; i++) {
      num += f[i] * b[i - 1];
      den += f[i] * f[i] + b[i - 1] * b[i - 1];
    }
    const k = den > 0 ? (-2 * num) / den : 0;
    const next = a.slice();
    for (let i = 1; i <= m; i++) next[i] = a[i] + k * a[m - i];
    a = next;
    for (let i = n - 1; i >= m; i--) {
      const fi = f[i];
      f[i] = fi + k * b[i - 1];
      b[i] = b[i - 1] + k * fi;
    }
  }
  return a;
}

/** All complex roots of a monic real polynomial, by Aberth-Ehrlich iteration. */
export function polynomialRoots(a: ArrayLike<number>): { re: Float64Array; im: Float64Array } {
  const n = a.length - 1;
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = (2 * Math.PI * i) / n + 0.35;
    re[i] = 0.9 * Math.cos(t);
    im[i] = 0.9 * Math.sin(t);
  }
  for (let iter = 0; iter < 80; iter++) {
    let change = 0;
    for (let i = 0; i < n; i++) {
      const zr = re[i], zi = im[i];
      let pr = a[0], pi = 0, dr = 0, di = 0;
      for (let k = 1; k <= n; k++) {
        const tr = dr * zr - di * zi + pr;
        di = dr * zi + di * zr + pi;
        dr = tr;
        const qr = pr * zr - pi * zi + a[k];
        pi = pr * zi + pi * zr;
        pr = qr;
      }
      const dm = dr * dr + di * di || 1e-30;
      const rr = (pr * dr + pi * di) / dm, ri = (pi * dr - pr * di) / dm;
      let sr = 0, si = 0;
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const xr = zr - re[j], xi = zi - im[j];
        const m = xr * xr + xi * xi || 1e-30;
        sr += xr / m;
        si -= xi / m;
      }
      const er = 1 - (rr * sr - ri * si), ei = -(rr * si + ri * sr);
      const em = er * er + ei * ei || 1e-30;
      const wr = (rr * er + ri * ei) / em, wi = (ri * er - rr * ei) / em;
      re[i] -= wr;
      im[i] -= wi;
      change = Math.max(change, Math.abs(wr) + Math.abs(wi));
    }
    if (change < 1e-10) break;
  }
  return { re, im };
}

export interface Resonance { frequency: number; bandwidth: number }

/** Converts LPC poles to resonances, sorted by frequency. */
export function resonances(a: ArrayLike<number>, rate: number): Resonance[] {
  const { re, im } = polynomialRoots(a);
  const out: Resonance[] = [];
  for (let i = 0; i < re.length; i++) {
    if (im[i] <= 0) continue;
    const r = Math.hypot(re[i], im[i]);
    if (r < 1e-3) continue;
    out.push({
      frequency: (Math.atan2(im[i], re[i]) * rate) / (2 * Math.PI),
      bandwidth: (Math.abs(Math.log(r)) * rate) / Math.PI,
    });
  }
  return out.sort((p, q) => p.frequency - q.frequency);
}
