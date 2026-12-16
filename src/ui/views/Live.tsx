import { useEffect, useRef, useState } from 'react';
import { useEngine } from '../../audio/engine';
import type { Frame } from '../../dsp/analyzer';
import { coach, type Tip } from '../../perception/coach';
import { targetOf } from '../../perception/goals';
import { breathiness, categorize, vocalWeight, type Estimate } from '../../perception/model';
import { useLibrary } from '../../state/library';
import { settings, useSettings, useText } from '../../state/settings';
import { INK, scoreColor, TARGET } from '../canvas';
import { Button, Key, Panel } from '../controls';
import { CATEGORY_TEXT, noteName, num, REASON_TEXT } from '../format';
import { Contributions } from '../viz/Contributions';
import { Formants } from '../viz/Formants';
import { Gauge } from '../viz/Gauge';
import { Radar } from '../viz/Radar';
import { Scope } from '../viz/Scope';
import { FORMANT_COLOR, Spectrogram } from '../viz/Spectrogram';
import { Trace } from '../viz/Trace';

const readF0 = (f: Frame) => f.f0;
const readPhi = (f: Frame) => f.phi;
const readWeight = (f: Frame) => (f.detailed ? vocalWeight(f) : NaN);
const Unit = ({ children }: { children: React.ReactNode }) => <span className="font-normal text-ink-3">{children}</span>;

export function LiveView({ onStart }: { onStart: () => void }) {
  const s = useSettings();
  const e = useEngine();
  const t = useText();
  const { recordings } = useLibrary();
  const reference = recordings.find((r) => r.id === s.referenceId);
  const target = targetOf(s.goal, s.custom);
  const ref = reference?.report.aggregate ?? null;

  if (s.blind) return <BlindPanel />;

  const hero = (
    <section className={`grid shrink-0 grid-cols-1 gap-x-6 bg-bg px-5 pt-4 pb-2 lg:grid-cols-[230px_1fr_190px] ${s.compact ? 'min-h-64 flex-1' : ''}`}>
      <Score estimate={e.short.estimate} running={e.status === 'running'} starting={e.status === 'starting'} onStart={onStart} />
      <div className={`h-48 ${s.compact ? 'lg:h-full' : 'lg:h-[clamp(176px,24vh,250px)]'}`}>
        <Gauge short={e.short} medium={e.medium} session={e.session} target={target.score}
          reference={reference?.report.estimate.score ?? NaN} referenceName={reference?.name ?? ''} />
      </div>
      <Averages />
    </section>
  );
  if (s.compact) return <div className="flex h-full flex-col gap-px overflow-auto bg-line">{hero}<KeyMeasures /><Coach /></div>;

  const targetBand = (band: [number, number]) => (s.zones.target ? band : null);
  const short = e.short.aggregate;
  return (
    <div className="flex h-full flex-col gap-px overflow-auto bg-line">
      {hero}
      <Coach />
      <div className="grid flex-1 grid-cols-1 gap-px max-lg:auto-rows-[220px] lg:min-h-[600px] lg:grid-cols-[6fr_3fr_3fr] lg:grid-rows-4">
        <Panel title={t('Hauteur (F0)', 'Pitch (F0)')} className="lg:row-span-2"
          value={<>{num(e.instant.aggregate.f0)} <Unit>Hz {noteName(e.instant.aggregate.f0)}</Unit></>}>
          <Trace read={readF0} min={70} max={480} log seconds={s.historySeconds} reference={ref?.f0}
            ticks={[80, 100, 130, 165, 200, 260, 330, 440].map((at) => ({ at, label: String(at) }))} target={targetBand(target.f0)}
            bands={s.zones.show ? [
              { range: s.zones.lowF0, color: s.colors.low, label: t('Moyennes d’hommes', 'Men’s averages') },
              { range: s.zones.highF0, color: s.colors.high, label: t('Moyennes de femmes', 'Women’s averages') },
            ] : []}
            format={(v) => `${v.toFixed(0)} Hz  ${noteName(v)}`} label={t('Historique de la hauteur', 'Pitch history')} />
        </Panel>
        <Panel title={t('Résonance', 'Resonance')}
          hint={t('Échelle des formants : première résonance du tube équivalent. Plus haut : conduit vocal plus court, son plus clair.', 'Formant scale: first resonance of the equivalent tube. Higher: shorter vocal tract, brighter sound.')}
          value={<>{num(short.phi)} <Unit>Hz · {num(short.vtl, 1)} cm</Unit></>}>
          <Trace read={readPhi} smooth={0.25} min={430} max={700} seconds={s.historySeconds} reference={ref?.phi}
            ticks={[450, 500, 550, 600, 650].map((at) => ({ at, label: String(at) }))} target={targetBand(target.phi)}
            bands={s.zones.show ? [
              { range: s.zones.lowPhi, color: s.colors.low, label: t('Hommes', 'Men') },
              { range: s.zones.highPhi, color: s.colors.high, label: t('Femmes', 'Women') },
            ] : []}
            format={(v) => `${v.toFixed(0)} Hz`} label={t('Historique de la résonance', 'Resonance history')} />
        </Panel>
        <Panel title={t('Ce qui influence le résultat', 'What drives the result')}><Contributions estimate={e.medium.estimate} /></Panel>
        <Panel title={t('Poids vocal (expérimental)', 'Vocal weight (experimental)')}
          hint={t('D’après H1*-H2* et H1*-A3*. Dépend du micro : comparez-vous à vous-même.', 'From H1*-H2* and H1*-A3*. Microphone dependent: compare against yourself.')}
          value={<>{num(vocalWeight(short))} <Unit>/ 100</Unit></>}>
          <Trace read={readWeight} smooth={0.35} min={0} max={100} seconds={s.historySeconds} reference={ref ? vocalWeight(ref) : NaN}
            ticks={[{ at: 6, label: t('léger', 'light') }, { at: 50, label: '50' }, { at: 94, label: t('lourd', 'heavy') }]}
            target={targetBand(target.weight)} format={(v) => v.toFixed(0)} label={t('Historique du poids vocal', 'Vocal weight history')} />
        </Panel>
        <Panel title={t('Profil sur 10 s', '10 s profile')} className="lg:row-span-2"
          value={reference && <span className="text-[12px] font-normal text-ink-2"><Key color={INK} />{t('vous', 'you')}<Key color={TARGET} />{reference.name}</span>}>
          <Radar label={t('Radar des caractéristiques vocales', 'Radar of voice characteristics')}
            series={[{ data: e.medium.aggregate, color: INK, fill: true }, ...(ref ? [{ data: ref, color: TARGET }] : [])]} />
        </Panel>
        <Panel title={t('Spectrogramme', 'Spectrogram')} className="lg:row-span-2"
          value={<span className="text-[12px] font-normal text-ink-2"><Key color={FORMANT_COLOR} />F1–F4</span>}>
          <Spectrogram seconds={s.historySeconds} label={t('Spectrogramme de 0 à 8 kHz', 'Spectrogram from 0 to 8 kHz')} />
        </Panel>
        <Panel title="Formants (Hz)"
          value={<span className="text-[12px] font-normal text-ink-2"><Key color={s.colors.low} />{t('hommes', 'men')}<Key color={s.colors.high} />{t('femmes', 'women')}</span>}>
          <Formants now={short} reference={ref} />
        </Panel>
        <Panel title="Oscilloscope" value={<>{num(e.level, 1)} <Unit>dBFS</Unit></>}><Scope label={t('Forme d’onde', 'Waveform')} /></Panel>
        <Panel title={t('Mesures sur 10 s', '10 s measurements')}><Measures /></Panel>
      </div>
    </div>
  );
}

function Score({ estimate, running, starting, onStart }: { estimate: Estimate; running: boolean; starting: boolean; onStart: () => void }) {
  const { colors, lang } = useSettings();
  const t = useText();
  if (!running) {
    return (
      <div className="flex flex-col justify-center gap-3 pb-3">
        <p className="text-[15px] text-ink-2">{t('Le son reste sur cet ordinateur. Rien n’est envoyé.', 'Sound stays on this computer. Nothing is sent.')}</p>
        <Button variant="primary" className="h-11 self-start px-5 text-[15px]" onClick={onStart} disabled={starting}>
          {starting ? t('Ouverture du micro…', 'Opening microphone…') : t('Démarrer l’écoute', 'Start listening')}
        </Button>
      </div>
    );
  }
  const ok = estimate.sufficient;
  return (
    <div className="flex flex-col justify-center">
      <div className="text-[104px] leading-[0.95] font-semibold tracking-tighter" style={{ color: ok ? scoreColor(estimate.score, colors) : '#3a465e' }}>
        {ok ? Math.round(estimate.score) : '–'}
      </div>
      <div className="mt-1 text-[19px] font-medium">{ok ? CATEGORY_TEXT[categorize(estimate.score)][lang] : t('Données insuffisantes', 'Not enough data')}</div>
      <div className="h-5 text-[13px] text-ink-3">
        {ok ? t('estimation sur 2 s', '2 s estimate') : estimate.reasons[0] && REASON_TEXT[estimate.reasons[0]][lang]}
      </div>
    </div>
  );
}

function Averages() {
  const e = useEngine();
  const { lang } = useSettings();
  const t = useText();
  const { confidence, reasons } = e.short.estimate;
  const rows: [string, number][] = [
    [t('Instantané', 'Instant'), e.instant.estimate.score],
    [t('Moyenne 10 s', '10 s average'), e.medium.estimate.score],
    [t('Session', 'Session'), e.session.estimate.score],
  ];
  return (
    <div className="flex flex-col justify-center gap-1 pb-2 max-lg:pt-2">
      {rows.map(([name, v]) => (
        <div key={name} className="flex items-baseline justify-between"><span className="text-ink-2">{name}</span><span className="text-[22px] leading-7 font-medium">{num(v)}</span></div>
      ))}
      <div className="mt-2" title={t('Qualité du signal et quantité de voix. Ce n’est pas la probabilité que le score soit juste.', 'Signal quality and amount of voice. Not the probability that the score is right.')}>
        <div className="flex items-baseline justify-between"><span className="text-ink-2">{t('Qualité du signal', 'Signal quality')}</span><span className="font-medium">{num(confidence)}</span></div>
        <div className="mt-1 h-1 rounded-full bg-line"><div className="h-full rounded-full bg-ink-2 transition-[width] duration-200" style={{ width: `${confidence}%` }} /></div>
        <div className="mt-1 h-4 truncate text-[12px] text-ink-3">{e.status === 'running' && reasons[0] ? REASON_TEXT[reasons[0]][lang] : ''}</div>
      </div>
    </div>
  );
}

const TONES: Record<Tip['tone'], string> = { good: 'bg-target', info: 'bg-ink-3', hint: 'bg-ink', care: 'bg-warn' };

/** Remarks are re-evaluated every four seconds so that they stay readable. */
function Coach() {
  const e = useEngine();
  const { goal, custom, lang } = useSettings();
  const t = useText();
  const [tips, setTips] = useState<Tip[]>([]);
  const evaluate = useRef<() => Tip[]>(() => []);
  evaluate.current = () => coach({
    goal, target: targetOf(goal, custom), now: e.medium.aggregate, before: e.previous.voicedSeconds ? e.previous : null,
    estimate: e.medium.estimate, voicedTotal: e.session.aggregate.voicedSeconds,
  });
  const running = e.status === 'running';
  useEffect(() => {
    setTips([]);
    if (!running) return;
    const id = setInterval(() => setTips(evaluate.current()), 4000);
    return () => clearInterval(id);
  }, [running, goal]);
  return (
    <section aria-label={t('Conseils', 'Coaching')} className="flex min-h-11 shrink-0 flex-wrap items-center gap-x-8 gap-y-1 bg-bg px-5 py-2 text-[15px]">
      {tips.map((tip) => (
        <p key={tip.id} className="flex items-center gap-2.5"><span className={`size-2 shrink-0 rounded-full ${TONES[tip.tone]}`} />{tip[lang]}</p>
      ))}
      {!tips.length && (
        <p className="text-ink-3">{running
          ? t('Parlez quelques secondes : les remarques s’appuient sur les dix dernières.', 'Speak for a few seconds: remarks use the last ten.')
          : t('L’échelle montre une estimation acoustique expérimentale, pas l’avis d’un auditeur.', 'The scale shows an experimental acoustic estimate, not a listener’s opinion.')}</p>
      )}
    </section>
  );
}

function Measures() {
  const a = useEngine().medium.aggregate;
  const t = useText();
  const st = t('½ tons', 'st');
  const rows: [string, string, string][] = [
    [t('F0 médiane', 'Median F0'), num(a.f0), 'Hz'], [t('F0 moyenne', 'Mean F0'), num(a.f0Mean), 'Hz'],
    [t('F0 minimum', 'Minimum F0'), num(a.f0Min), 'Hz'], [t('F0 maximum', 'Maximum F0'), num(a.f0Max), 'Hz'],
    [t('Étendue', 'Range'), num(a.rangeSt, 1), st], [t('Variation', 'Variation'), num(a.f0SdSt, 1), st],
    [t('Fin de phrase', 'Phrase end'), num(a.finalSlope), t('½ t/s', 'st/s')], [t('Instabilité', 'Unsteadiness'), num(a.steadinessCents), 'cents'],
    ['H1*–H2*', num(a.h1h2, 1), 'dB'], ['H1*–A3*', num(a.h1a3, 1), 'dB'],
    [t('Pente', 'Tilt'), num(a.tilt, 1), 'dB/oct'], [t('Centroïde', 'Centroid'), num(a.centroid), 'Hz'],
    ['HNR', num(a.hnr, 1), 'dB'], [t('Souffle', 'Breathiness'), num(breathiness(a)), '/100'],
    [t('Intensité', 'Intensity'), num(a.level, 1), 'dBFS'], [t('Signal/bruit', 'Signal/noise'), num(a.snr), 'dB'],
  ];
  return (
    <dl className="grid h-full grid-cols-2 content-around gap-x-5 overflow-auto text-[12px] leading-[1.35]">
      {rows.map(([name, value, unit]) => (
        <div key={name} className="flex justify-between gap-1.5 whitespace-nowrap"><dt className="truncate text-ink-2">{name}</dt><dd>{value} <Unit>{unit}</Unit></dd></div>
      ))}
    </dl>
  );
}

function KeyMeasures() {
  const e = useEngine();
  const t = useText();
  const a = e.short.aggregate;
  const cells = [
    [t('Hauteur', 'Pitch'), num(a.f0), 'Hz'], [t('Résonance', 'Resonance'), num(a.phi), 'Hz'],
    [t('Poids vocal', 'Vocal weight'), num(vocalWeight(a)), '/ 100'], [t('Intensité', 'Intensity'), num(e.level), 'dBFS'],
  ];
  return (
    <dl className="grid shrink-0 grid-cols-2 gap-px sm:grid-cols-4">
      {cells.map(([name, value, unit]) => (
        <div key={name} className="bg-bg px-5 py-3"><dt className="text-ink-2">{name}</dt><dd className="text-[30px] font-medium tracking-tight">{value} <span className="text-[14px]"><Unit>{unit}</Unit></span></dd></div>
      ))}
    </dl>
  );
}

export function BlindPanel() {
  const e = useEngine();
  const t = useText();
  const on = e.status === 'running' && e.voiced;
  return (
    <div className="flex h-full flex-col items-center justify-center gap-5 p-8 text-center">
      <div className={`size-5 rounded-full transition-colors ${on ? 'bg-ink' : 'bg-line'}`} />
      <p className="text-[24px] font-medium">{t('Résultats masqués', 'Results hidden')}</p>
      <p className="max-w-md text-ink-2">{e.status !== 'running'
        ? t('Démarrez l’écoute pour mesurer sans voir les résultats.', 'Start listening to measure without seeing results.')
        : on ? t('Voix détectée. L’analyse continue.', 'Voice detected. Analysis continues.') : t('En attente de votre voix.', 'Waiting for your voice.')}</p>
      <Button onClick={() => settings.set({ blind: false })}>{t('Afficher les résultats', 'Show results')}</Button>
    </div>
  );
}
