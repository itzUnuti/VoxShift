import { useRef } from 'react';
import type { Aggregate } from '../../dsp/aggregate';
import { ramp } from '../../dsp/math';
import { breathiness, position, positionToScore, vocalWeight } from '../../perception/model';
import { ANCHORS } from '../../perception/references';
import { useText } from '../../state/settings';
import { font, INK2, LINE, useCanvas } from '../canvas';

/** Six display axes, all 0 to 100. Pitch, resonance, lightness and melody reuse the cue anchors. */
function profile(a: Aggregate): number[] {
  return [
    positionToScore(position(a.f0, ANCHORS.f0, true)),
    positionToScore(position(a.phi, ANCHORS.phi)),
    100 - vocalWeight(a),
    a.voicedSeconds >= 3 ? positionToScore(position(a.melodySt, ANCHORS.melodySt)) : NaN,
    breathiness(a),
    100 * (1 - ramp(a.steadinessCents, 5, 80)),
  ];
}

export function Radar({ series, label }: { series: { data: Aggregate; color: string; fill?: boolean }[]; label: string }) {
  const t = useText();
  const axes = [t('Hauteur', 'Pitch'), t('Résonance', 'Resonance'), t('Légèreté', 'Lightness'), t('Mélodie', 'Melody'), t('Souffle', 'Breathiness'), t('Stabilité', 'Steadiness')];
  const eased = useRef<number[][]>([]).current;
  const ref = useCanvas((c, w, h) => {
    const r = Math.min(h / 2 - 20, w / 2 - 66), cx = w / 2, cy = h / 2;
    if (r < 10) return;
    const at = (i: number, v: number) => {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      return [cx + Math.cos(a) * r * v, cy + Math.sin(a) * r * v] as const;
    };
    c.strokeStyle = LINE;
    c.lineWidth = 1;
    for (const ring of [0.25, 0.5, 0.75, 1]) {
      c.beginPath();
      for (let i = 0; i < 6; i++) c.lineTo(...at(i, ring));
      c.closePath();
      c.stroke();
    }
    c.font = font(11);
    c.fillStyle = INK2;
    c.textBaseline = 'middle';
    axes.forEach((name, i) => {
      const vertical = i === 0 || i === 3;
      const [x, y] = at(i, 1);
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(x, y); c.stroke();
      c.textAlign = vertical ? 'center' : i < 3 ? 'left' : 'right';
      c.fillText(name, x + (vertical ? 0 : i < 3 ? 7 : -7), y + (i === 0 ? -10 : i === 3 ? 11 : 0));
    });
    series.forEach((s, k) => {
      eased[k] = profile(s.data).map((v, i) => {
        const old = eased[k]?.[i];
        return Number.isFinite(v) && Number.isFinite(old) ? old + (v - old) * 0.15 : v;
      });
      const pts = eased[k].flatMap((v, i) => (Number.isFinite(v) ? [at(i, Math.max(0.02, v / 100))] : []));
      if (pts.length < 3) return;
      c.beginPath();
      for (const p of pts) c.lineTo(...p);
      c.closePath();
      c.strokeStyle = c.fillStyle = s.color;
      if (s.fill) { c.globalAlpha = 0.14; c.fill(); c.globalAlpha = 1; }
      c.lineWidth = 2;
      c.lineJoin = 'round';
      c.stroke();
      for (const [x, y] of pts) { c.beginPath(); c.arc(x, y, 3, 0, 2 * Math.PI); c.fill(); }
    });
  });
  return <canvas ref={ref} className="absolute inset-0 size-full" role="img" aria-label={label} />;
}
