import { live } from '../../audio/engine';
import { INK, LINE, useCanvas } from '../canvas';

/** Oscilloscope of the raw input, aligned on a rising zero crossing so that vowels stand still. */
export function Scope({ label }: { label: string }) {
  const ref = useCanvas((c, w, h) => {
    const x = live.scope;
    const span = 1200;
    let start = x.length - span;
    for (let i = start; i > 1; i--) if (x[i - 1] < 0 && x[i] >= 0) { start = i; break; }
    let peak = 0.02;
    for (let i = start; i < start + span; i++) peak = Math.max(peak, Math.abs(x[i]));
    c.fillStyle = LINE;
    c.fillRect(0, h / 2, w, 1);
    c.strokeStyle = INK;
    c.lineWidth = 1.5;
    c.lineJoin = 'round';
    c.beginPath();
    for (let i = 0; i < span; i++) c.lineTo((i / (span - 1)) * w, h / 2 - (x[start + i] / peak) * (h / 2 - 4));
    c.stroke();
  });
  return <canvas ref={ref} className="absolute inset-0 size-full" role="img" aria-label={label} />;
}
