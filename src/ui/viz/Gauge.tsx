import { useEffect, useRef } from 'react';
import { live } from '../../audio/engine';
import type { WindowResult } from '../../audio/protocol';
import type { Band } from '../../perception/goals';
import { CATEGORIES } from '../../perception/model';
import { useSettings } from '../../state/settings';
import { BG, font, INK, INK2, INK3, scoreColor, TARGET, useCanvas } from '../canvas';
import { CATEGORY_TEXT } from '../format';

interface Props {
  short: WindowResult; medium: WindowResult; session: WindowResult;
  target: Band; reference: number; referenceName: string;
}

/**
 * The scale doubles as a histogram: each of its 101 ticks grows with the time the voice spent
 * there during the last ten seconds.
 */
export function Gauge({ short, medium, session, target, reference, referenceName }: Props) {
  const { colors, lang, zones } = useSettings();
  const s = useRef({ main: NaN, instant: NaN, alpha: 0, seen: 0, trail: [] as { t: number; v: number }[], heights: new Float32Array(101) }).current;

  useEffect(() => {
    const reset = () => { s.trail = []; s.seen = 0; s.main = s.instant = NaN; };
    live.onReset.add(reset);
    return () => { live.onReset.delete(reset); };
  }, [s]);

  const ref = useCanvas((c, w, h) => {
    const pad = 14;
    const X = (v: number) => pad + (v / 100) * (w - 2 * pad);
    const base = h - 62;
    const room = base - 34;

    if (live.time > s.seen) {
      s.seen = live.time;
      if (Number.isFinite(live.instant.estimate.score)) s.trail.push({ t: live.time, v: live.instant.estimate.score });
      while (s.trail.length && s.trail[0].t < live.time - 10) s.trail.shift();
    }
    const counts = new Float32Array(101);
    for (const p of s.trail) {
      for (let k = -3; k <= 3; k++) {
        const i = Math.round(p.v) + k;
        if (i >= 0 && i <= 100) counts[i] += Math.exp((-k * k) / 4);
      }
    }
    const peak = Math.max(12, ...counts);

    for (let i = 0; i <= 100; i++) {
      s.heights[i] += (counts[i] / peak - s.heights[i]) * 0.16;
      const rest = i % 50 === 0 ? 24 : i % 10 === 0 ? 17 : 10;
      const height = rest + s.heights[i] * (room - 30);
      c.globalAlpha = 0.42 + 0.58 * Math.min(1, s.heights[i] * 2.5);
      c.fillStyle = scoreColor(i, colors);
      c.beginPath();
      c.roundRect(X(i) - 1.25, base - height, 2.5, height, 1.25);
      c.fill();
    }
    c.globalAlpha = 1;

    if (zones.target) {
      c.fillStyle = TARGET;
      c.fillRect(X(target[0]), base + 5, X(target[1]) - X(target[0]), 3);
    }

    c.textBaseline = 'alphabetic';
    let from = 0;
    for (const { id, max } of CATEGORIES) {
      const x0 = X(from), x1 = X(max);
      const on = short.estimate.score > from && short.estimate.score <= max;
      c.font = font(w < 900 ? 11 : 13, on ? 600 : 400);
      c.fillStyle = on ? INK : INK3;
      c.textAlign = 'center';
      const label = CATEGORY_TEXT[id][lang];
      if (c.measureText(label).width < x1 - x0 - 6) c.fillText(label, (x0 + x1) / 2, base + 28);
      else if (on) c.fillText(label, Math.min(w - 60, Math.max(60, (x0 + x1) / 2)), base + 28);
      if (max < 100) { c.fillStyle = '#2b3548'; c.fillRect(x1, base + 12, 1, 20); }
      from = max;
    }

    const marker = (v: number, label: string, color: string) => {
      if (!Number.isFinite(v)) return;
      const x = X(v);
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(x, base + 38); c.lineTo(x - 4, base + 45); c.lineTo(x + 4, base + 45);
      c.fill();
      c.font = font(12);
      c.textAlign = x > w - 90 ? 'right' : x < 90 ? 'left' : 'center';
      c.fillText(label, x, base + 58);
    };
    const m = medium.estimate.score, total = session.estimate.score;
    const close = Math.abs(X(m) - X(total)) < 70;
    marker(total, close && Number.isFinite(m) ? '10 s / session' : 'session', INK2);
    if (!close || !Number.isFinite(total)) marker(m, '10 s', INK2);
    if (Number.isFinite(reference)) {
      c.strokeStyle = TARGET;
      c.lineWidth = 1.5;
      c.setLineDash([3, 4]);
      c.beginPath(); c.moveTo(X(reference), 30); c.lineTo(X(reference), base); c.stroke();
      c.setLineDash([]);
      c.font = font(12);
      c.fillStyle = INK2;
      c.textAlign = reference > 80 ? 'right' : 'left';
      c.fillText(referenceName, X(reference) + (reference > 80 ? -6 : 6), 24);
    }

    const goal = short.estimate.score, quick = live.instant.estimate.score;
    s.alpha += ((Number.isFinite(goal) ? 0.45 + 0.55 * (short.estimate.confidence / 100) : 0) - s.alpha) * 0.12;
    if (Number.isFinite(goal)) s.main = Number.isFinite(s.main) && s.alpha > 0.05 ? s.main + (goal - s.main) * 0.18 : goal;
    if (Number.isFinite(quick)) {
      s.instant = Number.isFinite(s.instant) ? s.instant + (quick - s.instant) * 0.35 : quick;
      c.beginPath();
      c.arc(X(s.instant), base - 5, 5, 0, 2 * Math.PI);
      c.fillStyle = INK;
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = BG;
      c.stroke();
    }
    if (Number.isFinite(s.main) && s.alpha > 0.02) {
      const x = X(s.main);
      c.globalAlpha = s.alpha;
      c.fillStyle = BG;
      c.fillRect(x - 4.5, 8, 9, base - 8);
      c.fillStyle = INK;
      c.beginPath();
      c.roundRect(x - 2, 8, 4, base - 8, 2);
      c.fill();
      c.globalAlpha = 1;
    }
  });
  return <canvas ref={ref} className="size-full" role="img" aria-label={lang === 'fr' ? 'Échelle de perception de 0 masculine à 100 féminine' : 'Perception scale from 0 masculine to 100 feminine'} />;
}
