import { useRef } from 'react';
import { live } from '../../audio/engine';
import type { Frame } from '../../dsp/analyzer';
import { font, INK, INK3, LINE, streamNow, TARGET, tooltip, useCanvas, usePointer } from '../canvas';

export interface ZoneBand { range: [number, number]; color: string; label: string }

interface Props {
  read: (f: Frame) => number;
  /** Time constant of the display smoothing, s. Zero draws raw frames. */
  smooth?: number;
  min: number; max: number; log?: boolean;
  ticks: { at: number; label: string }[];
  bands?: ZoneBand[];
  target?: [number, number] | null;
  reference?: number;
  seconds: number;
  format: (v: number) => string;
  label: string;
}

/** Scrolling history of one measure. Gaps stay gaps: nothing is drawn while there is no voice. */
export function Trace({ read, smooth = 0, min, max, log, ticks, bands = [], target, reference = NaN, seconds, format, label }: Props) {
  const points = useRef<{ t: number; v: number }[]>([]).current;
  const ref = useCanvas((c, w, h) => {
    const left = 40, bottom = h - 4, top = 4;
    const f = log ? Math.log : (x: number) => x;
    const Y = (v: number) => bottom - ((f(v) - f(min)) / (f(max) - f(min))) * (bottom - top);
    const now = streamNow();
    const X = (t: number) => w - ((now - t) / seconds) * (w - left);
    const clampY = (v: number) => Math.min(bottom, Math.max(top, Y(v)));

    c.font = font(11);
    c.textBaseline = 'middle';
    for (const b of bands) {
      const y1 = clampY(b.range[1]), y0 = clampY(b.range[0]);
      c.globalAlpha = 0.13;
      c.fillStyle = b.color;
      c.fillRect(left, y1, w - left, y0 - y1);
      c.globalAlpha = 1;
      if (y0 - y1 > 14) { c.fillStyle = INK3; c.textAlign = 'left'; c.fillText(b.label, left + 6, y1 + 9); }
    }
    for (const t of ticks) {
      const y = Y(t.at);
      c.fillStyle = LINE;
      c.fillRect(left, Math.round(y), w - left, 1);
      c.fillStyle = INK3;
      c.textAlign = 'right';
      c.fillText(t.label, left - 7, Math.min(bottom - 5, Math.max(top + 5, y)));
    }
    if (target) {
      c.fillStyle = TARGET;
      const y1 = clampY(target[1]);
      c.fillRect(left, y1, 3, clampY(target[0]) - y1);
    }
    if (Number.isFinite(reference)) {
      c.strokeStyle = TARGET;
      c.setLineDash([3, 4]);
      c.beginPath(); c.moveTo(left, Y(reference)); c.lineTo(w, Y(reference)); c.stroke();
      c.setLineDash([]);
    }

    points.length = 0;
    let last = NaN, lastT = -1;
    c.save();
    c.beginPath();
    c.rect(left, 0, w - left, h);
    c.clip();
    c.strokeStyle = INK;
    c.lineWidth = 2;
    c.lineJoin = c.lineCap = 'round';
    c.beginPath();
    const { frames } = live;
    let i = frames.length;
    while (i > 0 && frames[i - 1].t > now - seconds - 1) i--;
    for (; i < frames.length; i++) {
      const v = read(frames[i]);
      if (!Number.isFinite(v)) continue;
      const t = frames[i].t, gap = t - lastT > 0.12;
      // Smoothing carries over short pauses, so that one odd onset frame does not draw a spike.
      const fresh = !smooth || !Number.isFinite(last) || t - lastT > 1;
      last = fresh ? v : last + (v - last) * (1 - Math.exp(-Math.min(0.03, t - lastT) / smooth));
      // A tracking jump of more than a third of the range is a break, not a glide.
      const jump = !gap && points.length > 0 && Math.abs(Y(last) - Y(points[points.length - 1].v)) > h / 3;
      if (gap || jump) c.moveTo(X(t), Y(last)); else c.lineTo(X(t), Y(last));
      lastT = t;
      points.push({ t, v: last });
    }
    c.stroke();
    if (points.length && now - lastT < 0.1) {
      c.fillStyle = INK;
      c.beginPath(); c.arc(X(lastT) - 3, Y(last), 4, 0, 2 * Math.PI); c.fill();
    }
    c.restore();

    const p = pointer.current;
    if (p && p.x > left) {
      const t = now - ((w - p.x) / (w - left)) * seconds;
      c.fillStyle = '#3a465e';
      c.fillRect(p.x, 0, 1, h);
      let best: { t: number; v: number } | null = null;
      for (const q of points) if (!best || Math.abs(q.t - t) < Math.abs(best.t - t)) best = q;
      if (best && Math.abs(best.t - t) < 0.1) {
        c.fillStyle = INK;
        c.beginPath(); c.arc(X(best.t), Y(best.v), 4, 0, 2 * Math.PI); c.fill();
        tooltip(c, w, p.x, Y(best.v), format(best.v));
      }
    }
  });
  const pointer = usePointer(ref);
  return <canvas ref={ref} className="absolute inset-0 size-full" role="img" aria-label={label} />;
}
