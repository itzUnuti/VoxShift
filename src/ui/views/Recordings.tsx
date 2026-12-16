import { useEffect, useRef, useState } from 'react';
import type { Aggregate } from '../../dsp/aggregate';
import { breathiness, vocalWeight } from '../../perception/model';
import { importFile } from '../../state/actions';
import { refreshLibrary, useLibrary } from '../../state/library';
import { settings, useSettings, useText } from '../../state/settings';
import { db, type RecordingMeta } from '../../storage/db';
import { download, recordingsCsv, seriesCsv, toJson } from '../../storage/export';
import { Button, ConfirmButton, Key, Segmented } from '../controls';
import { clock, noteName, num, REASON_TEXT } from '../format';
import { Radar } from '../viz/Radar';
import { SeriesChart } from '../viz/SeriesChart';
import { Empty } from './Progress';

const COLOR_A = '#e9edf5', COLOR_B = '#00a888';
type Side = 'A' | 'B';
type Key4 = 'f0' | 'phi' | 'score' | 'weight';

export function RecordingsView() {
  const { recordings, ready } = useLibrary();
  const { referenceId, lang } = useSettings();
  const t = useText();
  const [picked, setPicked] = useState<{ A: string | null; B: string | null }>({ A: null, B: null });
  const [job, setJob] = useState<{ name: string; done: number } | null>(null);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);

  const find = (id: string | null) => recordings.find((r) => r.id === id);
  const a = find(picked.A) ?? recordings[0];
  const b = find(picked.B) ?? recordings.find((r) => r.id === referenceId && r.id !== a?.id) ?? null;

  const add = async (files: FileList | null) => {
    setError('');
    for (const file of Array.from(files ?? [])) {
      setJob({ name: file.name, done: 0 });
      try {
        const meta = await importFile(file, (done) => setJob({ name: file.name, done }));
        setPicked((p) => (p.A && !p.B ? { ...p, B: meta.id } : { ...p, A: meta.id }));
      } catch {
        setError(t(`Impossible de lire « ${file.name} ». Essayez un fichier WAV, MP3 ou M4A.`, `Could not read “${file.name}”. Try a WAV, MP3 or M4A file.`));
      }
    }
    setJob(null);
    if (input.current) input.current.value = '';
  };

  const importer = (
    <>
      <input ref={input} type="file" multiple hidden accept=".wav,.mp3,.m4a,audio/*" onChange={(e) => void add(e.target.files)} />
      <Button onClick={() => input.current?.click()} disabled={job !== null}>
        {job ? t(`Analyse ${Math.round(job.done * 100)} %`, `Analysing ${Math.round(job.done * 100)}%`) : t('Importer un fichier', 'Import a file')}
      </Button>
    </>
  );
  const drop = {
    onDragOver: (e: React.DragEvent) => e.preventDefault(),
    onDrop: (e: React.DragEvent) => { e.preventDefault(); void add(e.dataTransfer.files); },
  };

  if (ready && !a) {
    return (
      <div className="h-full" {...drop}>
        <Empty title={t('Aucun enregistrement', 'No recordings')} text={t('Enregistrez votre voix pendant l’écoute, ou déposez ici un fichier WAV, MP3 ou M4A. Les fichiers sont analysés sur cet ordinateur.', 'Record while listening, or drop a WAV, MP3 or M4A file here. Files are analysed on this computer.')}>
          {importer}{error && <p className="text-bad">{error}</p>}
        </Empty>
      </div>
    );
  }
  return (
    <div className="grid h-full grid-cols-1 overflow-auto lg:grid-cols-[430px_1fr] lg:overflow-hidden" {...drop}>
      <aside className="border-line p-4 lg:overflow-auto lg:border-r">
        <div className="mb-3 flex flex-wrap gap-2">
          {importer}
          <Button onClick={() => download('voxshift-recordings.csv', '﻿' + recordingsCsv(recordings), 'text/csv')}>CSV</Button>
          <Button onClick={() => download('voxshift-recordings.json', toJson(recordings), 'application/json')}>JSON</Button>
        </div>
        {error && <p className="mb-3 text-bad">{error}</p>}
        <ul>
          {recordings.map((r) => (
            <li key={r.id} className="border-t border-line py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <NameField recording={r} />
                  <p className="px-1.5 text-[13px] text-ink-3">
                    {clock(r.duration)}, {new Date(r.createdAt).toLocaleDateString(lang)}{r.origin === 'import' && t(', importé', ', imported')}
                    {r.id === referenceId && <span className="text-target">{t(', voix de référence', ', reference voice')}</span>}
                  </p>
                </div>
                <span className="text-[20px] font-medium">{num(r.report.estimate.score)}</span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                {(['A', 'B'] as const).map((side) => {
                  const on = (side === 'A' ? a : b)?.id === r.id;
                  return (
                    <button key={side} type="button" aria-pressed={on} aria-label={t(`Comparer en ${side}`, `Compare as ${side}`)}
                      onClick={() => setPicked((p) => ({ ...p, [side]: r.id }))}
                      className={`size-8 rounded-md border text-[13px] font-medium ${on ? 'border-transparent text-bg' : 'border-line text-ink-2 hover:border-ink-3'}`}
                      style={on ? { background: side === 'A' ? COLOR_A : COLOR_B } : undefined}>{side}</button>
                  );
                })}
                <Button variant="ghost" className={`px-2.5! ${r.id === referenceId ? 'text-target!' : ''}`} aria-pressed={r.id === referenceId}
                  title={r.id === referenceId ? t('Ne plus utiliser comme voix de référence', 'Stop using as reference voice') : t('Utiliser comme voix de référence', 'Use as reference voice')}
                  onClick={() => settings.set({ referenceId: r.id === referenceId ? null : r.id })}>
                  {t('Référence', 'Reference')}
                </Button>
                <Button variant="ghost" className="px-2.5!" onClick={() => void db.audio(r.id).then((blob) => blob && download(`${r.name.replace(/[\\/:*?"<>|]/g, '-')}.wav`, blob, 'audio/wav'))}>WAV</Button>
                <Button variant="ghost" className="px-2.5!" onClick={() => download(`${r.name.replace(/[\\/:*?"<>|]/g, '-')}.csv`, '﻿' + seriesCsv(r.report), 'text/csv')}>{t('Courbes', 'Curves')}</Button>
                <ConfirmButton className="px-2.5!" label={t('Supprimer', 'Delete')} confirm={t('Confirmer ?', 'Confirm?')} onConfirm={() => {
                  if (r.id === referenceId) settings.set({ referenceId: null });
                  void db.deleteRecording(r.id).then(refreshLibrary);
                }} />
              </div>
            </li>
          ))}
        </ul>
      </aside>
      {a && <Compare key={`${a.id}/${b?.id}`} a={a} b={b && b.id !== a.id ? b : null} />}
    </div>
  );
}

function NameField({ recording }: { recording: RecordingMeta }) {
  const t = useText();
  return (
    <input aria-label={t('Nom de l’enregistrement', 'Recording name')} defaultValue={recording.name}
      onBlur={(e) => {
        const name = e.target.value.trim();
        if (name && name !== recording.name) void db.updateRecording({ ...recording, name }).then(refreshLibrary);
        else e.target.value = recording.name;
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      className="w-full truncate rounded-md border border-transparent bg-transparent px-1.5 py-0.5 font-medium hover:border-line focus:bg-raised" />
  );
}

function useAudio(id: string | undefined, onEnd: () => void) {
  const ref = useRef<HTMLAudioElement | null>(null);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    if (!id) return;
    let url = '', alive = true;
    void db.audio(id).then((blob) => {
      if (!blob || !alive) return;
      url = URL.createObjectURL(blob);
      ref.current = new Audio(url);
      ref.current.onended = () => end.current();
    });
    return () => { alive = false; ref.current?.pause(); ref.current = null; if (url) URL.revokeObjectURL(url); };
  }, [id]);
  return ref;
}

function Compare({ a, b }: { a: RecordingMeta; b: RecordingMeta | null }) {
  const t = useText();
  const { colors, lang } = useSettings();
  const [key, setKey] = useState<Key4>('f0');
  const [side, setSide] = useState<Side>('A');
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const audioA = useAudio(a.id, () => setPlaying(false));
  const audioB = useAudio(b?.id, () => setPlaying(false));
  const of = (s: Side) => (s === 'A' ? audioA : audioB).current;
  const length = (side === 'A' ? a : b ?? a).duration;

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setTime(of(side)?.currentTime ?? 0), 100);
    return () => clearInterval(id);
  }, [playing, side]);

  const play = (s: Side, at: number) => {
    of(s === 'A' ? 'B' : 'A')?.pause();
    const el = of(s);
    if (!el) return;
    el.currentTime = Math.min(at, Math.max(0, (s === 'A' ? a : b ?? a).duration - 0.05));
    void el.play().then(() => setPlaying(true), () => setPlaying(false));
  };
  const switchTo = (s: Side) => {
    const at = of(side)?.currentTime ?? 0;
    setSide(s);
    if (playing) play(s, at);
  };

  const charts: Record<Key4, { min: number; max: number; log?: boolean; ticks: number[]; format: (v: number) => string; label: string }> = {
    f0: { min: 70, max: 480, log: true, ticks: [80, 130, 200, 330], format: (v) => `${v.toFixed(0)} Hz ${noteName(v)}`, label: t('Hauteur', 'Pitch') },
    phi: { min: 440, max: 680, ticks: [450, 550, 650], format: (v) => `${v.toFixed(0)} Hz`, label: t('Résonance', 'Resonance') },
    score: { min: 0, max: 100, ticks: [0, 25, 50, 75, 100], format: (v) => v.toFixed(0), label: t('Perception', 'Perception') },
    weight: { min: 0, max: 100, ticks: [0, 50, 100], format: (v) => v.toFixed(0), label: t('Poids vocal', 'Vocal weight') },
  };
  const curves = [
    { series: a.report.series, key, color: COLOR_A, name: 'A', cursor: () => (side === 'A' ? time : 0) },
    ...(b ? [{ series: b.report.series, key, color: COLOR_B, name: 'B', cursor: () => (side === 'B' ? time : 0) }] : []),
  ];
  return (
    <div className="p-6 lg:overflow-auto lg:px-8">
      <h1 className="flex flex-wrap items-baseline gap-x-4 text-[22px] font-medium tracking-tight">
        <span><Key color={COLOR_A} />{a.name}</span>{b && <span><Key color={COLOR_B} />{b.name}</span>}
      </h1>
      {!b && <p className="mt-1 text-ink-3">{t('Choisissez un enregistrement B pour comparer deux voix.', 'Choose a recording B to compare two voices.')}</p>}

      {([['A', a], ['B', b]] as const).map(([name, r]) => r && !r.report.estimate.sufficient && (
        <p key={name} className="mt-1 text-warn">{t(`${name} : pas d’estimation, `, `${name}: no estimate, `)}{REASON_TEXT[r.report.estimate.reasons[0] ?? 'tooShort'][lang]}.</p>
      ))}

      <div className="my-5 flex flex-wrap items-center gap-4">
        <Button variant="primary" onClick={() => { if (playing) { of(side)?.pause(); setPlaying(false); } else play(side, time >= length - 0.1 ? 0 : time); }}>{playing ? t('Pause', 'Pause') : t('Écouter', 'Play')}</Button>
        {b && <Segmented label={t('Voix écoutée', 'Voice playing')} value={side} options={[{ value: 'A', label: 'A' }, { value: 'B', label: 'B' }]} onChange={switchTo} />}
        <input type="range" min={0} max={length} step={0.01} value={Math.min(time, length)} aria-label={t('Position de lecture', 'Playback position')} className="min-w-40 flex-1 accent-ink"
          onChange={(e) => { const at = Number(e.target.value); setTime(at); const el = of(side); if (el) el.currentTime = at; }} />
        <span className="text-ink-2">{clock(time)} / {clock(length)}</span>
      </div>

      <Scale a={a.report.estimate.score} b={b?.report.estimate.score ?? NaN} colors={colors} />

      <div className="mt-6 mb-2"><Segmented label={t('Courbe affichée', 'Displayed curve')} value={key} options={(Object.keys(charts) as Key4[]).map((k) => ({ value: k, label: charts[k].label }))} onChange={setKey} /></div>
      <div className="relative h-56"><SeriesChart curves={curves} {...charts[key]} /></div>

      <div className="mt-6 grid gap-8 xl:grid-cols-[1fr_340px]">
        <Table a={a.report.aggregate} b={b?.report.aggregate ?? null} scores={[a.report.estimate.score, b?.report.estimate.score ?? NaN]} />
        <div className="relative h-72"><Radar label={t('Profils comparés', 'Compared profiles')} series={[{ data: a.report.aggregate, color: COLOR_A, fill: true }, ...(b ? [{ data: b.report.aggregate, color: COLOR_B }] : [])]} /></div>
      </div>
    </div>
  );
}

function Scale({ a, b, colors }: { a: number; b: number; colors: { low: string; mid: string; high: string } }) {
  const t = useText();
  const mark = (v: number, name: string, color: string) => Number.isFinite(v) && (
    <span className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left: `${v}%` }}>
      <span className="text-[13px] font-medium">{name} {num(v)}</span><span className="h-5 w-1 rounded-full ring-2 ring-bg" style={{ background: color }} />
    </span>
  );
  return (
    <div className="px-5">
      <div className="relative h-11"><div className="absolute inset-x-0 bottom-1.5 h-1.5 rounded-full" style={{ background: `linear-gradient(90deg, ${colors.low}, ${colors.mid}, ${colors.high})` }} />{mark(b, 'B', COLOR_B)}{mark(a, 'A', COLOR_A)}</div>
      <div className="flex justify-between text-[13px] text-ink-3"><span>{t('Masculine', 'Masculine')}</span><span>{t('Androgyne', 'Androgynous')}</span><span>{t('Féminine', 'Feminine')}</span></div>
    </div>
  );
}

function Table({ a, b, scores }: { a: Aggregate; b: Aggregate | null; scores: [number, number] }) {
  const t = useText();
  const st = t('½ tons', 'st');
  const rows: [string, number, number, string, number][] = [
    [t('Estimation de perception', 'Perception estimate'), ...scores, '/ 100', 0],
    ...([
      [t('Hauteur médiane', 'Median pitch'), (x) => x.f0, 'Hz', 0], [t('Étendue', 'Range'), (x) => x.rangeSt, st, 1], [t('Variation mélodique', 'Melodic variation'), (x) => x.melodySt, st, 1],
      ['F1', (x) => x.f1, 'Hz', 0], ['F2', (x) => x.f2, 'Hz', 0], ['F3', (x) => x.f3, 'Hz', 0], ['F4', (x) => x.f4, 'Hz', 0],
      [t('Résonance', 'Resonance'), (x) => x.phi, 'Hz', 0], [t('Conduit vocal estimé', 'Estimated vocal tract'), (x) => x.vtl, 'cm', 1],
      [t('Poids vocal', 'Vocal weight'), vocalWeight, '/ 100', 0], ['H1*–H2*', (x) => x.h1h2, 'dB', 1], ['H1*–A3*', (x) => x.h1a3, 'dB', 1],
      [t('Pente spectrale', 'Spectral tilt'), (x) => x.tilt, 'dB/oct', 1], [t('Centroïde', 'Centroid'), (x) => x.centroid, 'Hz', 0],
      ['HNR', (x) => x.hnr, 'dB', 1], [t('Souffle', 'Breathiness'), breathiness, '/ 100', 0], [t('Instabilité', 'Unsteadiness'), (x) => x.steadinessCents, 'cents', 0],
      [t('Intensité', 'Intensity'), (x) => x.level, 'dBFS', 1],
    ] as [string, (x: Aggregate) => number, string, number][]).map(([name, get, unit, d]): [string, number, number, string, number] => [name, get(a), b ? get(b) : NaN, unit, d]),
  ];
  return (
    <table className="w-full self-start">
      <thead className="text-[13px] text-ink-3"><tr><th className="py-1.5 text-left font-normal">{t('Mesure', 'Measure')}</th><th className="text-right font-normal">A</th>{b && <><th className="text-right font-normal">B</th><th className="text-right font-normal">{t('Écart', 'Difference')}</th></>}<th className="w-16" /></tr></thead>
      <tbody>{rows.map(([name, x, y, unit, d]) => (
        <tr key={name} className="border-t border-line"><td className="py-1.5 text-ink-2">{name}</td><td className="text-right font-medium">{num(x, d)}</td>
          {b && <><td className="text-right font-medium">{num(y, d)}</td><td className="text-right text-ink-2">{y > x && '+'}{num(y - x, d)}</td></>}
          <td className="pl-2 text-[13px] text-ink-3">{unit}</td></tr>
      ))}</tbody>
    </table>
  );
}
