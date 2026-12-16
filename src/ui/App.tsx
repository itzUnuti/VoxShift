import { useEffect, useState } from 'react';
import { engine, useEngine, type EngineError } from '../audio/engine';
import type { GoalId } from '../perception/goals';
import { saveTake, stopListening } from '../state/actions';
import { refreshLibrary, useLibrary } from '../state/library';
import { settings, useSettings, useText } from '../state/settings';
import { notify, ui, useUi, type View } from '../state/ui';
import { Button, Select } from './controls';
import { clock, num } from './format';
import { SettingsDialog, useGoalNames } from './Settings';
import { LiveView } from './views/Live';
import { ProgressView } from './views/Progress';
import { RecordingsView } from './views/Recordings';
import { ScienceView } from './views/Science';
import { TrainingView } from './views/Training';

export function App() {
  const { view, exercising, notice } = useUi();
  const s = useSettings();
  const e = useEngine();
  const library = useLibrary();
  const t = useText();
  const goals = useGoalNames();
  const [panel, setPanel] = useState(false);
  const running = e.status === 'running';

  useEffect(() => { void refreshLibrary(); }, []);
  useEffect(() => { document.documentElement.lang = s.lang; }, [s.lang]);
  useEffect(() => {
    if (!running) return;
    const warn = (ev: BeforeUnloadEvent) => ev.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [running]);

  const start = () => void engine.start();
  const stop = async () => {
    const saved = await stopListening();
    notify(saved ? t('Session enregistrée dans Progression.', 'Session saved in Progress.') : t('Session trop courte, non enregistrée.', 'Session too short, not saved.'));
  };
  const restart = async () => { if (!ui.get().exercising) { await stopListening(); start(); } };
  const record = async () => {
    if (e.recordingSince === null) { engine.startRecording(); return; }
    const take = await engine.stopRecording();
    if (take) { await saveTake(take); notify(t('Enregistrement ajouté.', 'Recording added.')); }
  };

  const views: [View, string][] = [
    ['live', t('En direct', 'Live')], ['training', t('Entraînement', 'Training')], ['recordings', t('Enregistrements', 'Recordings')],
    ['progress', t('Progression', 'Progress')], ['science', t('Méthode', 'Method')],
  ];
  return (
    <div className="flex h-dvh flex-col">
      <header className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-b border-line px-5 py-2">
        <span className="flex items-center gap-2 text-[16px] font-semibold tracking-tight"><img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="size-6" />VoxShift</span>
        <nav aria-label={t('Pages', 'Pages')} className="flex flex-wrap">
          {views.map(([id, name]) => (
            <button key={id} type="button" aria-current={view === id ? 'page' : undefined} onClick={() => ui.set({ view: id })}
              className={`h-9 rounded-lg px-3 transition-colors ${view === id ? 'bg-line text-ink' : 'text-ink-2 hover:text-ink'}`}>{name}</button>
          ))}
        </nav>
        <span className="flex-1" />
        <div className="flex flex-wrap items-center gap-2">
          <Select label={t('Objectif', 'Goal')} value={s.goal} onChange={(v) => settings.set({ goal: v as GoalId })}>
            {(Object.keys(goals) as GoalId[]).map((g) => <option key={g} value={g}>{goals[g]}</option>)}
          </Select>
          {view === 'live' && <>
            <Button variant="ghost" aria-pressed={s.compact} onClick={() => settings.set({ compact: !s.compact })}>{s.compact ? t('Vue complète', 'Full view') : t('Vue compacte', 'Compact view')}</Button>
            <Button variant="ghost" aria-pressed={s.blind} onClick={() => settings.set({ blind: !s.blind })}>{s.blind ? t('Afficher les résultats', 'Show results') : t('Masquer les résultats', 'Hide results')}</Button>
          </>}
          <Button variant="ghost" onClick={() => setPanel(true)}>{t('Réglages', 'Settings')}</Button>
          {running && !exercising && <>
            <Button onClick={() => void record()}><span className={`size-2.5 rounded-full bg-bad ${e.recordingSince !== null ? 'animate-pulse' : ''}`} />{e.recordingSince !== null ? <Elapsed since={e.recordingSince} /> : t('Enregistrer', 'Record')}</Button>
            <Button variant="primary" onClick={() => void stop()}>{t('Arrêter', 'Stop')}</Button>
          </>}
          {!running && <Button variant="primary" onClick={start} disabled={e.status === 'starting'}>{t('Écouter', 'Listen')}</Button>}
        </div>
      </header>

      {e.error && <ErrorBar error={e.error} detail={e.detail} />}
      {library.error && <p role="alert" className="shrink-0 border-b border-line bg-raised px-5 py-2.5 text-bad">{t('Le stockage local est inaccessible : rien ne sera conservé.', 'Local storage is unavailable: nothing will be kept.')} {library.error}</p>}

      <main className="min-h-0 flex-1">
        {view === 'live' && <LiveView onStart={start} />}
        {view === 'training' && <TrainingView />}
        {view === 'recordings' && <RecordingsView />}
        {view === 'progress' && <ProgressView />}
        {view === 'science' && <ScienceView />}
      </main>

      {running && (
        <footer className="flex h-7 shrink-0 items-center gap-5 overflow-hidden border-t border-line px-5 text-[12px] whitespace-nowrap text-ink-3">
          <span className="flex items-center gap-2"><span className={`size-2 rounded-full ${e.voiced ? 'bg-ink' : 'bg-line'}`} />{e.voiced ? t('Voix', 'Voice') : t('Silence ou bruit', 'Silence or noise')}</span>
          <span className="truncate">{e.label || t('Micro', 'Microphone')}</span>
          <span>{num(e.rate / 1000, 1)} kHz</span>
          <span title={t('Du micro au résultat de hauteur, hors tampon de la carte son.', 'From microphone to pitch result, excluding the sound card buffer.')}>{t('Délai d’analyse', 'Analysis delay')} {num(e.latency)} ms</span>
          <span>{t('Session', 'Session')} {clock(e.session.aggregate.duration)}, {clock(e.session.aggregate.voicedSeconds)} {t('de voix', 'of voice')}</span>
        </footer>
      )}
      <div role="status" className={`pointer-events-none fixed bottom-12 left-1/2 -translate-x-1/2 rounded-lg bg-ink px-4 py-2.5 font-medium text-bg transition-opacity duration-200 ${notice ? 'opacity-100' : 'opacity-0'}`}>{notice}</div>
      <SettingsDialog open={panel} onClose={() => setPanel(false)} onRestart={() => void restart()} />
    </div>
  );
}

function Elapsed({ since }: { since: number }) {
  const t = useText();
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(id); }, []);
  return <>{t('Terminer', 'Finish')} {clock((Date.now() - since) / 1000)}</>;
}

function ErrorBar({ error, detail }: { error: EngineError; detail: string }) {
  const t = useText();
  const text: Record<EngineError, string> = {
    denied: t('L’accès au micro est refusé. Autorisez-le depuis l’icône à gauche de l’adresse, puis relancez l’écoute.', 'Microphone access is blocked. Allow it from the icon left of the address, then listen again.'),
    noDevice: t('Ce micro est introuvable. Branchez-le ou choisissez-en un autre dans les réglages.', 'This microphone was not found. Plug it in or pick another in the settings.'),
    busy: t('Le micro est occupé par une autre application. Fermez-la, puis relancez l’écoute.', 'Another application is using the microphone. Close it, then listen again.'),
    unsupported: t('Ce navigateur ne permet pas l’analyse audio. Utilisez Chrome ou Edge, sur localhost ou en HTTPS.', 'This browser cannot analyse audio. Use Chrome or Edge, on localhost or HTTPS.'),
    lost: t('Le micro s’est déconnecté. Rebranchez-le, puis relancez l’écoute.', 'The microphone was disconnected. Plug it back in, then listen again.'),
    unknown: t('L’écoute n’a pas pu démarrer ou s’est interrompue.', 'Listening could not start or was interrupted.'),
  };
  return <p role="alert" className="shrink-0 border-b border-line bg-raised px-5 py-2.5"><span className="mr-2.5 inline-block size-2 rounded-full bg-bad" />{text[error]}{error === 'unknown' && detail && ` (${detail})`}</p>;
}
