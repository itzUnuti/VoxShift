import { useMemo, useState } from 'react';
import { vocalWeight } from '../../perception/model';
import { refreshLibrary, useLibrary } from '../../state/library';
import { useSettings, useText } from '../../state/settings';
import { db, type SessionRecord } from '../../storage/db';
import { download, fileStamp, seriesCsv, sessionsCsv, toJson } from '../../storage/export';
import { EXERCISES, exerciseById } from '../../training/exercises';
import { Button, ConfirmButton, Segmented, Select } from '../controls';
import { clock, num } from '../format';

type Metric = 'score' | 'inTarget' | 'f0' | 'phi' | 'weight' | 'regularity';

const read: Record<Metric, (s: SessionRecord) => number> = {
  score: (s) => s.report.estimate.score,
  inTarget: (s) => s.inTarget * 100,
  f0: (s) => s.report.aggregate.f0,
  phi: (s) => s.report.aggregate.phi,
  weight: (s) => vocalWeight(s.report.aggregate),
  regularity: (s) => s.report.regularity.f0St,
};
const dayOf = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
const mean = (v: number[]) => { const x = v.filter(Number.isFinite); return x.length ? x.reduce((a, b) => a + b, 0) / x.length : NaN; };

export function ProgressView() {
  const { sessions, ready } = useLibrary();
  const { lang } = useSettings();
  const t = useText();
  const [metric, setMetric] = useState<Metric>('score');
  const [filter, setFilter] = useState('all');
  const shown = useMemo(() => sessions.filter((s) => filter === 'all' || (filter === 'free' ? s.kind === 'free' : s.exerciseId === filter)), [sessions, filter]);
  const days = useMemo(() => {
    const map = new Map<number, SessionRecord[]>();
    for (const s of shown) map.set(dayOf(s.startedAt), [...(map.get(dayOf(s.startedAt)) ?? []), s]);
    return [...map].sort((a, b) => b[0] - a[0]);
  }, [shown]);
  const date = (ms: number) => new Date(ms).toLocaleDateString(lang, { day: 'numeric', month: 'short', year: 'numeric' });

  if (ready && !sessions.length) {
    return <Empty title={t('Aucune session pour le moment', 'No sessions yet')} text={t('Une session est enregistrée dès que vous arrêtez l’écoute après trois secondes de voix, ou que vous terminez un exercice.', 'A session is saved when you stop listening after three seconds of voice, or finish an exercise.')} />;
  }
  const head = 'py-2 pr-4 text-left font-normal whitespace-nowrap';
  const metrics: { value: Metric; label: string }[] = [
    { value: 'score', label: t('Perception', 'Perception') }, { value: 'inTarget', label: t('Temps dans la cible', 'Time in target') },
    { value: 'f0', label: t('Hauteur', 'Pitch') }, { value: 'phi', label: t('Résonance', 'Resonance') },
    { value: 'weight', label: t('Poids', 'Weight') }, { value: 'regularity', label: t('Régularité', 'Regularity') },
  ];
  const units: Record<Metric, string> = { score: '/ 100', inTarget: '%', f0: 'Hz', phi: 'Hz', weight: '/ 100', regularity: `± ${t('demi-tons', 'semitones')}` };
  const cells: [Metric, number][] = [['score', 0], ['inTarget', 0], ['f0', 0], ['phi', 0], ['weight', 0], ['regularity', 1]];
  return (
    <div className="h-full overflow-auto p-6 lg:px-10">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented label={t('Mesure affichée', 'Displayed measure')} value={metric} options={metrics} onChange={setMetric} />
        <Select label={t('Type de session', 'Session type')} value={filter} onChange={setFilter}>
          <option value="all">{t('Toutes les sessions', 'All sessions')}</option>
          <option value="free">{t('Écoute libre', 'Free listening')}</option>
          {EXERCISES.map((x) => <option key={x.id} value={x.id}>{x.title[lang]}</option>)}
        </Select>
        <span className="flex-1" />
        <Button onClick={() => download('voxshift-sessions.csv', '﻿' + sessionsCsv(shown), 'text/csv')}>{t('Exporter en CSV', 'Export CSV')}</Button>
        <Button onClick={() => download('voxshift-sessions.json', toJson(shown), 'application/json')}>{t('Exporter en JSON', 'Export JSON')}</Button>
      </div>
      {shown.length > 0 && <Chart sessions={shown} metric={metric} unit={units[metric]} />}

      <h2 className="mt-8 mb-1 text-[17px] font-medium">{t('Jour par jour', 'Day by day')}</h2>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="text-[13px] text-ink-3"><tr>
            <th className={head}>{t('Jour', 'Day')}</th><th className={head}>{t('Sessions', 'Sessions')}</th><th className={head}>{t('Voix', 'Voice')}</th>
            {metrics.map((m) => <th key={m.value} className={head}>{m.label}</th>)}
          </tr></thead>
          <tbody>{days.map(([day, list]) => (
            <tr key={day} className="border-t border-line whitespace-nowrap">
              <td className="py-2 pr-4">{date(day)}</td><td>{list.length}</td><td>{clock(list.reduce((s, x) => s + x.report.aggregate.voicedSeconds, 0))}</td>
              {cells.map(([m, d]) => <td key={m}>{num(mean(list.map(read[m])), d)}</td>)}
            </tr>
          ))}</tbody>
        </table>
      </div>

      <h2 className="mt-8 mb-1 text-[17px] font-medium">{t('Sessions', 'Sessions')}</h2>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="text-[13px] text-ink-3"><tr>
            <th className={head}>{t('Début', 'Start')}</th><th className={head}>{t('Type', 'Type')}</th><th className={head}>{t('Voix', 'Voice')}</th>
            {metrics.map((m) => <th key={m.value} className={head}>{m.label}</th>)}<th />
          </tr></thead>
          <tbody>{shown.map((s) => (
            <tr key={s.id} className="border-t border-line whitespace-nowrap">
              <td className="py-1.5 pr-4">{new Date(s.startedAt).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' })}</td>
              <td className="pr-4 text-ink-2">{exerciseById(s.exerciseId)?.title[lang] ?? t('Écoute libre', 'Free listening')}</td>
              <td>{clock(s.report.aggregate.voicedSeconds)}</td>
              {cells.map(([m, d]) => <td key={m}>{num(read[m](s), d)}</td>)}
              <td className="flex justify-end gap-1">
                <Button variant="ghost" onClick={() => download(`voxshift-${fileStamp(s.startedAt)}.csv`, '﻿' + seriesCsv(s.report), 'text/csv')}>{t('Courbes CSV', 'Curves CSV')}</Button>
                <ConfirmButton label={t('Supprimer', 'Delete')} confirm={t('Confirmer ?', 'Confirm?')} onConfirm={() => void db.deleteSession(s.id).then(refreshLibrary)} />
              </td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}

export const Empty = ({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) => (
  <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
    <h1 className="text-[22px] font-medium">{title}</h1><p className="max-w-md text-ink-2">{text}</p>{children}
  </div>
);

/** One dot per session, joined by the daily average. */
function Chart({ sessions, metric, unit }: { sessions: SessionRecord[]; metric: Metric; unit: string }) {
  const { lang } = useSettings();
  const t = useText();
  const [hover, setHover] = useState<string | null>(null);
  const W = 1000, H = 240, L = 46, B = 24;
  const points = sessions.map((s) => ({ id: s.id, t: s.startedAt, v: read[metric](s) })).filter((p) => Number.isFinite(p.v));
  if (!points.length) return <p className="py-10 text-center text-ink-3">{t('Cette mesure n’est disponible pour aucune de ces sessions.', 'This measure is not available for any of these sessions.')}</p>;
  const values = points.map((p) => p.v);
  const percent = metric === 'score' || metric === 'inTarget' || metric === 'weight';
  const pad = (Math.max(...values) - Math.min(...values)) * 0.2 || Math.max(1, values[0] * 0.05);
  const lo = percent ? 0 : Math.max(0, Math.min(...values) - pad), hi = percent ? 100 : Math.max(...values) + pad;
  const first = dayOf(Math.min(...points.map((p) => p.t))), last = dayOf(Math.max(...points.map((p) => p.t))) + 864e5;
  const X = (ms: number) => L + ((ms - first) / (last - first)) * (W - L - 10);
  const Y = (v: number) => H - B - ((v - lo) / (hi - lo)) * (H - B - 10);
  const days = [...new Set(points.map((p) => dayOf(p.t)))].sort((a, b) => a - b);
  const line = days.map((d) => `${X(d + 432e5)},${Y(mean(points.filter((p) => dayOf(p.t) === d).map((p) => p.v)))}`).join(' ');
  const digits = metric === 'regularity' ? 1 : 0;
  const active = points.find((p) => p.id === hover);
  const labels = days.filter((_, i) => i % Math.ceil(days.length / 8) === 0);
  return (
    <figure>
      <figcaption className="mb-1 flex h-6 items-baseline justify-between text-[13px] text-ink-2">
        <span>{t('Un point par session, ligne : moyenne du jour', 'One dot per session, line: daily average')} ({unit})</span>
        {active && <span className="text-ink">{new Date(active.t).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' })} : <b className="font-medium">{num(active.v, digits)} {unit}</b></span>}
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={t('Évolution par session ; valeurs dans le tableau', 'Change by session; values in the table')}>
        {[0, 0.25, 0.5, 0.75, 1].map((q) => {
          const v = lo + q * (hi - lo);
          return <g key={q}><line x1={L} x2={W} y1={Y(v)} y2={Y(v)} className="stroke-line" /><text x={L - 8} y={Y(v) + 4} textAnchor="end" className="fill-ink-3 text-[12px]">{v.toFixed(digits)}</text></g>;
        })}
        {labels.map((d) => <text key={d} x={X(d + 432e5)} y={H - 5} textAnchor="middle" className="fill-ink-3 text-[12px]">{new Date(d).toLocaleDateString(lang, { day: 'numeric', month: 'short' })}</text>)}
        {days.length > 1 && <polyline points={line} fill="none" strokeWidth="2" strokeLinejoin="round" className="stroke-ink-2" />}
        {points.map((p) => (
          <g key={p.id} onPointerEnter={() => setHover(p.id)} onPointerLeave={() => setHover(null)}>
            <circle cx={X(p.t)} cy={Y(p.v)} r="14" fill="transparent" />
            <circle cx={X(p.t)} cy={Y(p.v)} r={hover === p.id ? 6 : 4.5} strokeWidth="2" className="fill-ink stroke-bg" />
          </g>
        ))}
      </svg>
    </figure>
  );
}
