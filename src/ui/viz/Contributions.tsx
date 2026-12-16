import type { Estimate } from '../../perception/model';
import { useSettings, useText } from '../../state/settings';
import { CUE_TEXT, num } from '../format';

/** Contribution, in logits, that fills half of the row. */
const FULL_SCALE = 1.8;

/** How far each cue pulls the estimate from the centre, in either direction. */
export function Contributions({ estimate }: { estimate: Estimate }) {
  const { colors, lang } = useSettings();
  const t = useText();
  return (
    <div className="flex h-full flex-col justify-around">
      {estimate.cues.map((cue) => {
        const right = cue.contribution > 0;
        return (
          <div key={cue.id} className="grid grid-cols-[84px_1fr_30px] items-center gap-2"
            title={cue.available
              ? t(`Part dans le résultat : ${num(cue.share * 100)} %`, `Share of the result: ${num(cue.share * 100)}%`)
              : t('Non mesurable pour le moment', 'Not measurable right now')}>
            <span className={cue.available ? 'text-ink-2' : 'text-ink-3'}>{CUE_TEXT[cue.id][lang]}</span>
            <span className="relative h-3">
              <span className="absolute inset-y-[-3px] left-1/2 w-px bg-ink-3" />
              <span className="absolute inset-y-0 rounded-sm transition-[width] duration-150" style={{
                width: `${Math.min(1, Math.abs(cue.contribution) / FULL_SCALE) * 50}%`,
                [right ? 'left' : 'right']: '50%',
                background: right ? colors.high : colors.low,
              }} />
            </span>
            <span className="text-right font-medium">{num(cue.score)}</span>
          </div>
        );
      })}
    </div>
  );
}
