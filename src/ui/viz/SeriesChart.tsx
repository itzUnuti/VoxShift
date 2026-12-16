import { SERIES_STEP, type Series } from '../../audio/protocol';
import { font, INK3, LINE, tooltip, useCanvas, usePointer } from '../canvas';

export interface Curve { series: Series; key: 'f0' | 'phi' | 'score' | 'weight'; color: string; name: string; cursor?: () => number }

/** Static history of up to two takes on one shared axis. */
export function SeriesChart({ curves, min, max, log, ticks, format, label }: {
  curves: Curve[]; min: number; max: number; log?: boolean; ticks: number[]; format: (v: number) => string; label: string;
}) {
  const ref = useCanvas((c, w, h) => {
    const left = 40, top = 6, bottom = h - 18;
    const f = log ? Math.log : (x: number) => x;
    const Y = (v: number) => bottom - ((f(Math.min(max, Math.max(min, v))) - f(min)) / (f(max) - f(min))) * (bottom - top);
    const end = Math.max(1, ...curves.map((k) => k.series.t.at(-1) ?? 0));
    const X = (t: number) => left + (t / end) * (w - left - 4);
    c.font = font(11);
    c.textBaseline = 'middle';
    c.textAlign = 'right';
    for (const v of ticks) {
      c.fillStyle = LINE;
      c.fillRect(left, Math.round(Y(v)), w - left, 1);
      c.fillStyle = INK3;
      c.fillText(String(v), left - 7, Y(v));
    }
    c.fillText(`${Math.round(end)} s`, w, h - 6);
    c.textAlign = 'left';
    c.fillText('0 s', left, h - 6);
    for (const k of curves) {
      c.strokeStyle = c.fillStyle = k.color;
      c.lineWidth = 2;
      c.lineJoin = c.lineCap = 'round';
      c.beginPath();
      let open = false;
      k.series.t.forEach((t, i) => {
        const v = k.series[k.key][i];
        if (!Number.isFinite(v)) { open = false; return; }
        if (!open) c.moveTo(X(t) - 0.5, Y(v));
        c.lineTo(X(t), Y(v));
        open = true;
      });
      c.stroke();
      const at = k.cursor?.() ?? 0;
      if (at > 0) c.fillRect(X(at), top, 1.5, bottom - top);
    }
    const p = pointer.current;
    if (p && p.x > left) {
      const i = Math.round((((p.x - left) / (w - left - 4)) * end) / SERIES_STEP) - 1;
      c.fillStyle = '#3a465e';
      c.fillRect(p.x, top, 1, bottom - top);
      tooltip(c, w, p.x, top + 30, curves.map((k) => {
        const v = k.series[k.key][i] ?? NaN;
        return `${k.name} ${Number.isFinite(v) ? format(v) : '–'}`;
      }).join('   '));
    }
  });
  const pointer = usePointer(ref);
  return <canvas ref={ref} className="absolute inset-0 size-full" role="img" aria-label={label} />;
}
