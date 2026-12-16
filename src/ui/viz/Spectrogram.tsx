import { useEffect, useRef } from 'react';
import { live } from '../../audio/engine';
import { SPECTRUM_BINS, spectrumHzToRow, spectrumRowToHz } from '../../dsp/analyzer';
import { font, INK2, mixColor, streamNow, tooltip, useCanvas, usePointer } from '../canvas';

/** One hue, dark to light: brightness is level. */
const STOPS = ['#080b12', '#0e2444', '#17509a', '#338ced', '#9dc8f7', '#f2f8ff'];
const RAMP = Uint32Array.from({ length: 256 }, (_, i) => {
  const x = (i / 255) * (STOPS.length - 1), k = Math.min(STOPS.length - 2, Math.floor(x));
  const hex = mixColor(STOPS[k], STOPS[k + 1], x - k);
  const [r, g, b] = [1, 3, 5].map((p) => parseInt(hex.slice(p, p + 2), 16));
  return (255 << 24) | (b << 16) | (g << 8) | r;
});

const LEFT = 40;
export const FORMANT_COLOR = '#ffd166';

export function Spectrogram({ seconds, label }: { seconds: number; label: string }) {
  const columns = Math.round(seconds * 100);
  const store = useRef<{ canvas: OffscreenCanvas; head: number } | null>(null);

  useEffect(() => {
    const canvas = new OffscreenCanvas(columns, SPECTRUM_BINS);
    const c = canvas.getContext('2d')!;
    c.fillStyle = STOPS[0];
    c.fillRect(0, 0, columns, SPECTRUM_BINS);
    const s = { canvas, head: 0 };
    store.current = s;
    const image = new ImageData(1, SPECTRUM_BINS);
    const pixels = new Uint32Array(image.data.buffer);
    const push = (cols: Uint8Array[]) => {
      for (const col of cols) {
        for (let r = 0; r < SPECTRUM_BINS; r++) pixels[SPECTRUM_BINS - 1 - r] = RAMP[col[r]];
        c.putImageData(image, s.head, 0);
        s.head = (s.head + 1) % columns;
      }
    };
    const reset = () => { c.fillRect(0, 0, columns, SPECTRUM_BINS); s.head = 0; };
    live.onColumns.add(push);
    live.onReset.add(reset);
    return () => { live.onColumns.delete(push); live.onReset.delete(reset); };
  }, [columns]);

  const ref = useCanvas((c, w, h) => {
    const s = store.current;
    if (!s) return;
    const now = streamNow();
    const pw = w - LEFT, scale = pw / columns, old = columns - s.head;
    const x0 = LEFT - (now - live.time) * 100 * scale;
    const Y = (hz: number) => h - (spectrumHzToRow(hz) / (SPECTRUM_BINS - 1)) * h;
    c.save();
    c.beginPath();
    c.rect(LEFT, 0, pw, h);
    c.clip();
    // The store is a ring: the oldest part sits after the write head.
    c.drawImage(s.canvas, s.head, 0, old, SPECTRUM_BINS, x0, 0, old * scale + 0.5, h);
    if (s.head) c.drawImage(s.canvas, 0, 0, s.head, SPECTRUM_BINS, x0 + old * scale, 0, s.head * scale, h);
    c.fillStyle = FORMANT_COLOR;
    for (let i = live.frames.length - 1; i >= 0 && live.frames[i].t > now - seconds; i--) {
      const f = live.frames[i];
      if (!f.detailed) continue;
      const x = w - ((now - f.t) / seconds) * pw;
      for (const hz of [f.f1, f.f2, f.f3, f.f4]) if (Number.isFinite(hz)) c.fillRect(x, Y(hz) - 1, 2, 2);
    }
    c.restore();

    c.font = font(11);
    c.textAlign = 'right';
    c.textBaseline = 'middle';
    c.fillStyle = INK2;
    for (const hz of [500, 1000, 2000, 4000]) c.fillText(hz < 1000 ? `${hz}` : `${hz / 1000}k`, LEFT - 7, Y(hz));
    const p = pointer.current;
    if (p && p.x > LEFT) {
      c.fillStyle = 'rgba(233,237,245,0.35)';
      c.fillRect(LEFT, p.y, pw, 1);
      tooltip(c, w, p.x, p.y, `${Math.round(spectrumRowToHz((1 - p.y / h) * (SPECTRUM_BINS - 1)))} Hz`);
    }
  });
  const pointer = usePointer(ref);
  return <canvas ref={ref} className="absolute inset-0 size-full" role="img" aria-label={label} />;
}
