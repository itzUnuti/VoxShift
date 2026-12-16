import { useRef } from 'react';
import type { Aggregate } from '../../dsp/aggregate';
import { POPULATION } from '../../perception/references';
import { useSettings, useText } from '../../state/settings';
import { BG, font, INK, INK2, INK3, LINE, TARGET, useCanvas } from '../canvas';
import { num } from '../format';

const MIN = 250, MAX = 5200;

/** F1 to F4 on one frequency axis, against the averages of men and women in Hillenbrand et al. (1995). */
export function Formants({ now, reference }: { now: Aggregate; reference: Aggregate | null }) {
  const { colors } = useSettings();
  const t = useText();
  const eased = useRef([NaN, NaN, NaN, NaN]).current;
  const ref = useCanvas((c, w, h) => {
    const left = 26, right = 44;
    const X = (f: number) => left + (Math.log(f / MIN) / Math.log(MAX / MIN)) * (w - left - right);
    const axis = h - 14, row = axis / 4;
    c.font = font(11);
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    for (const f of [500, 1000, 2000, 4000]) {
      c.fillStyle = LINE;
      c.fillRect(X(f), 0, 1, axis);
      c.fillStyle = INK3;
      c.fillText(f < 1000 ? `${f}` : `${f / 1000}k`, X(f), h - 6);
    }
    const refs = reference ? [reference.f1, reference.f2, reference.f3, reference.f4] : [];
    [now.f1, now.f2, now.f3, now.f4].forEach((v, i) => {
      const y = row * (i + 0.5);
      c.textAlign = 'left';
      c.fillStyle = INK2;
      c.font = font(12, 500);
      c.fillText(`F${i + 1}`, 2, y);
      const a = X(POPULATION.men.f[i]), b = X(POPULATION.women.f[i]);
      c.fillStyle = '#2b3548';
      c.fillRect(a, y - 1, b - a, 2);
      for (const [x, color] of [[a, colors.low], [b, colors.high]] as const) {
        c.fillStyle = color;
        c.beginPath(); c.roundRect(x - 1.5, y - 7, 3, 14, 1.5); c.fill();
      }
      if (Number.isFinite(refs[i])) {
        c.strokeStyle = TARGET;
        c.lineWidth = 2;
        c.beginPath(); c.arc(X(refs[i]), y, 5, 0, 2 * Math.PI); c.stroke();
      }
      eased[i] = Number.isFinite(v) && Number.isFinite(eased[i]) ? eased[i] + (v - eased[i]) * 0.2 : v;
      if (Number.isFinite(v)) {
        c.fillStyle = INK;
        c.strokeStyle = BG;
        c.lineWidth = 2;
        c.beginPath(); c.arc(X(eased[i]), y, 5.5, 0, 2 * Math.PI); c.fill(); c.stroke();
      }
      c.textAlign = 'right';
      c.fillStyle = INK;
      c.font = font(13, 500);
      c.fillText(num(v), w, y);
    });
  });
  return (
    <canvas ref={ref} className="absolute inset-0 size-full" role="img"
      aria-label={t('Formants F1 à F4 comparés aux moyennes de référence', 'Formants F1 to F4 against reference averages')} />
  );
}
