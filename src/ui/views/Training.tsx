import { useEffect, useRef, useState } from 'react';
import { engine, useEngine, type Take } from '../../audio/engine';
import { categorize, vocalWeight } from '../../perception/model';
import { targetOf } from '../../perception/goals';
import { saveExercise, saveTake, stopListening } from '../../state/actions';
import { useLibrary } from '../../state/library';
import { settings, useSettings, useText } from '../../state/settings';
import { notify, ui } from '../../state/ui';
import type { SessionRecord } from '../../storage/db';
import { EXERCISES, TOPICS, type Category, type Exercise } from '../../training/exercises';
import { Button, Toggle } from '../controls';
import { CATEGORY_TEXT, clock, num } from '../format';
import { Gauge } from '../viz/Gauge';

type Phase =
  | { name: 'choose' }
  | { name: 'running'; startedAt: number; voicedBefore: number; ownsEngine: boolean }
  | { name: 'saving' }
  | { name: 'done'; take: Take; record: SessionRecord; previous?: SessionRecord; kept: boolean };

export function TrainingView() {
  const { lang, blind } = useSettings();
  const t = useText();
  const [exercise, setExercise] = useState<Exercise>(EXERCISES.find((x) => x.lang === lang) ?? EXERCISES[0]);
  const [phase, setPhase] = useState<Phase>({ name: 'choose' });
  const { sessions } = useLibrary();
  const current = useRef(phase);
  current.current = phase;

  // Leaving the page mid-exercise abandons it.
  useEffect(() => () => {
    if (current.current.name !== 'running') return;
    ui.set({ exercising: false });
    void engine.stopRecording();
    if (current.current.ownsEngine) void engine.stop();
  }, []);

  const begin = async () => {
    const wasRunning = engineRunning();
    if (!wasRunning && !(await engine.start())) return;
    ui.set({ exercising: true });
    engine.startRecording();
    setPhase({ name: 'running', startedAt: Date.now(), voicedBefore: wasRunning ? e.session.aggregate.voicedSeconds : 0, ownsEngine: !wasRunning });
  };
  const e = useEngine();
  const engineRunning = () => e.status === 'running';

  const finish = async () => {
    if (phase.name !== 'running') return;
    const { startedAt, ownsEngine } = phase;
    setPhase({ name: 'saving' });
    const take = await engine.stopRecording();
    // The exercise is saved on its own; a session around it would count the same speech twice.
    if (ownsEngine) await stopListening(false);
    ui.set({ exercising: false });
    if (!take || take.report.aggregate.voicedSeconds < 2) {
      notify(t('Trop peu de voix pour un résultat. Réessayez un peu plus longtemps.', 'Too little voice for a result. Try again for a bit longer.'));
      setPhase({ name: 'choose' });
      return;
    }
    const previous = sessions.find((s) => s.exerciseId === exercise.id);
    const record = await saveExercise(take.report, exercise.id, startedAt);
    setPhase({ name: 'done', take, record, previous, kept: false });
  };

  if (phase.name === 'running' || phase.name === 'saving') {
    return <Running exercise={exercise} phase={phase} onFinish={() => void finish()} />;
  }

  const groups: [Category, string][] = [
    ['vowels', t('Voyelles', 'Vowels')], ['sentences', t('Phrases', 'Sentences')],
    ['reading', t('Lecture', 'Reading')], ['conversation', t('Conversation', 'Conversation')],
  ];
  return (
    <div className="grid h-full grid-cols-1 overflow-auto lg:grid-cols-[300px_1fr] lg:overflow-hidden">
      <nav aria-label={t('Exercices', 'Exercises')} className="border-line p-4 lg:overflow-auto lg:border-r">
        {groups.map(([id, name]) => (
          <div key={id} className="mb-4">
            <h2 className="px-3 pb-1 text-[13px] text-ink-3">{name}</h2>
            {EXERCISES.filter((x) => x.category === id).map((x) => (
              <button key={x.id} type="button" aria-current={x.id === exercise.id}
                onClick={() => { setExercise(x); setPhase({ name: 'choose' }); }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left transition-colors ${x.id === exercise.id ? 'bg-line text-ink' : 'text-ink-2 hover:bg-raised hover:text-ink'}`}>
                {x.title[lang]}{x.lang && <span className="text-[12px] text-ink-3">{x.lang === 'fr' ? 'Français' : 'English'}</span>}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <div className="p-6 lg:overflow-auto lg:p-10">
        {phase.name === 'done' ? (
          <Result phase={phase} exercise={exercise} onAgain={() => void begin()}
            onKeep={async () => {
              await saveTake(phase.take, `${exercise.title[lang]}, ${new Date(phase.record.startedAt).toLocaleDateString(lang)}`);
              setPhase({ ...phase, kept: true });
            }} />
        ) : (
          <div className="max-w-2xl">
            <h1 className="text-[28px] font-semibold tracking-tight">{exercise.title[lang]}</h1>
            <p className="mt-2 text-[16px] text-ink-2">{exercise.instruction[lang]}</p>
            <Lines exercise={exercise} className="mt-6 text-[17px] text-ink-2" />
            <div className="mt-8 flex flex-wrap items-center gap-6">
              <Button variant="primary" className="h-11 px-5 text-[15px]" onClick={() => void begin()} disabled={e.status === 'starting' || e.recordingSince !== null}>{t('Commencer', 'Begin')}</Button>
              <Toggle checked={blind} onChange={(v) => settings.set({ blind: v })}>{t('Masquer les résultats pendant l’exercice', 'Hide results during the exercise')}</Toggle>
            </div>
            <p className="mt-6 text-[13px] text-ink-3">{t(
              'Arrêtez-vous si la gorge tire, pique ou se fatigue. Une douleur ou un enrouement qui dure se montre à un orthophoniste ou à un médecin.',
              'Stop if your throat feels tight, sore or tired. See a speech therapist or doctor about pain or hoarseness that lasts.')}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function Lines({ exercise, className }: { exercise: Exercise; className: string }) {
  const { lang } = useSettings();
  const lines = exercise.lines.length ? exercise.lines : TOPICS.map((x) => x[lang]);
  if (exercise.category === 'vowels') return <p className={`${className} flex flex-wrap gap-x-10 gap-y-2`}>{lines.map((l) => <span key={l}>{l}</span>)}</p>;
  return <div className={`${className} max-w-[65ch] space-y-3`} lang={exercise.lang}>{lines.map((l) => <p key={l}>{l}</p>)}</div>;
}

function Running({ exercise, phase, onFinish }: { exercise: Exercise; phase: Phase; onFinish: () => void }) {
  const e = useEngine();
  const { blind, goal, custom } = useSettings();
  const t = useText();
  const voiced = phase.name === 'running' ? Math.max(0, e.session.aggregate.voicedSeconds - phase.voicedBefore) : 0;
  return (
    <div className="flex h-full flex-col overflow-auto">
      {!blind && <div className="h-44 shrink-0 border-b border-line px-5 pt-3"><Gauge short={e.short} medium={e.medium} session={e.session} target={targetOf(goal, custom).score} reference={NaN} referenceName="" /></div>}
      <div className="flex flex-1 items-center justify-center p-8">
        <Lines exercise={exercise} className={exercise.category === 'vowels' ? 'justify-center text-[64px] font-medium' : 'text-[24px] leading-relaxed'} />
      </div>
      <footer className="flex shrink-0 flex-wrap items-center justify-center gap-6 border-t border-line p-5">
        <span className={`size-3 rounded-full ${e.voiced ? 'bg-ink' : 'bg-line'}`} />
        <span className="text-ink-2">{e.status !== 'running' && phase.name === 'running'
          ? t('Le micro s’est arrêté.', 'The microphone stopped.')
          : t(`${clock(voiced)} de voix sur ${clock(exercise.seconds)} conseillées`, `${clock(voiced)} of voice, ${clock(exercise.seconds)} suggested`)}</span>
        <span className="h-1 w-48 rounded-full bg-line"><span className="block h-full rounded-full bg-target" style={{ width: `${Math.min(100, (voiced / exercise.seconds) * 100)}%` }} /></span>
        <Button variant="primary" onClick={onFinish} disabled={phase.name === 'saving'}>{t('Terminer', 'Finish')}</Button>
      </footer>
    </div>
  );
}

function Result({ phase, exercise, onAgain, onKeep }: { phase: Extract<Phase, { name: 'done' }>; exercise: Exercise; onAgain: () => void; onKeep: () => Promise<void> }) {
  const { lang } = useSettings();
  const t = useText();
  const { record, previous, kept } = phase;
  const value = (s: SessionRecord | undefined) => {
    const r = s?.report;
    const a = r?.aggregate;
    return [
      r?.estimate.score ?? NaN, (s?.inTarget ?? NaN) * 100, a?.f0 ?? NaN, a?.phi ?? NaN, a ? vocalWeight(a) : NaN,
      a?.melodySt ?? NaN, r?.regularity.f0St ?? NaN, r?.regularity.phiHz ?? NaN,
    ];
  };
  const names: [string, string, number][] = [
    [t('Estimation de perception', 'Perception estimate'), '/ 100', 0], [t('Temps dans la cible', 'Time in target'), '%', 0],
    [t('Hauteur médiane', 'Median pitch'), 'Hz', 0], [t('Résonance', 'Resonance'), 'Hz', 0], [t('Poids vocal', 'Vocal weight'), '/ 100', 0],
    [t('Variation mélodique', 'Melodic variation'), t('½ tons', 'st'), 1],
    [t('Régularité de la hauteur', 'Pitch regularity'), `± ${t('½ tons', 'st')}`, 1], [t('Régularité de la résonance', 'Resonance regularity'), '± Hz', 0],
  ];
  const now = value(record), before = value(previous);
  const { score, sufficient } = record.report.estimate;
  return (
    <div className="max-w-2xl">
      <h1 className="text-[28px] font-semibold tracking-tight">{sufficient ? CATEGORY_TEXT[categorize(score)][lang] : t('Données insuffisantes pour une estimation', 'Not enough data for an estimate')}</h1>
      <p className="mt-1 text-ink-2">{exercise.title[lang]}, {clock(record.report.aggregate.voicedSeconds)} {t('de voix analysée', 'of analysed voice')}</p>
      <table className="mt-6 w-full">
        <thead className="text-left text-[13px] text-ink-3"><tr><th className="py-2 font-normal">{t('Mesure', 'Measure')}</th><th className="text-right font-normal">{t('Cette fois', 'This time')}</th><th className="text-right font-normal">{t('Fois précédente', 'Last time')}</th><th className="w-20" /></tr></thead>
        <tbody>{names.map(([name, unit, d], i) => (
          <tr key={name} className="border-t border-line"><td className="py-2 text-ink-2">{name}</td><td className="text-right text-[16px] font-medium">{num(now[i], d)}</td><td className="text-right text-ink-2">{num(before[i], d)}</td><td className="pl-2 text-[13px] text-ink-3">{unit}</td></tr>
        ))}</tbody>
      </table>
      <p className="mt-3 text-[13px] text-ink-3">{t('La régularité est l’écart entre blocs de voix de 2,5 s : plus elle est basse, plus la voix est constante. Il faut au moins trois blocs.', 'Regularity is the spread between 2.5 s blocks of voice: lower means more consistent. It needs at least three blocks.')}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button variant="primary" onClick={onAgain}>{t('Recommencer', 'Again')}</Button>
        <Button onClick={() => void onKeep()} disabled={kept}>{kept ? t('Audio conservé', 'Audio kept') : t('Conserver l’audio', 'Keep the audio')}</Button>
      </div>
    </div>
  );
}
