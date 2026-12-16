import { useEffect, useRef, useState, type ReactNode } from 'react';
import { engine, useEngine } from '../audio/engine';
import { targetOf, type GoalId, type Target } from '../perception/goals';
import { DEFAULT_WEIGHTS, type CueId } from '../perception/model';
import { refreshLibrary } from '../state/library';
import { DEFAULTS, settings, useSettings, useText, type Lang, type Settings } from '../state/settings';
import { db } from '../storage/db';
import { BandInput, Button, ConfirmButton, Segmented, Select, Toggle } from './controls';
import { CUE_TEXT, num } from './format';

function useMicrophones() {
  const [list, setList] = useState<MediaDeviceInfo[]>([]);
  const { status } = useEngine();
  useEffect(() => {
    const media = navigator.mediaDevices;
    if (!media) return;
    const refresh = () => void media.enumerateDevices().then((d) => setList(d.filter((x) => x.kind === 'audioinput' && x.deviceId)));
    refresh();
    media.addEventListener('devicechange', refresh);
    return () => media.removeEventListener('devicechange', refresh);
    // Names only become available once access was granted.
  }, [status]);
  return list;
}

export function useGoalNames(): Record<GoalId, string> {
  const t = useText();
  return {
    feminization: t('Féminisation', 'Feminization'), masculinization: t('Masculinisation', 'Masculinization'),
    androgyny: t('Androgynie', 'Androgyny'), custom: t('Cible personnalisée', 'Custom target'),
  };
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="border-t border-line py-5"><h3 className="mb-2 text-[16px] font-medium">{title}</h3>{children}</section>
);
const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex items-center justify-between gap-4 py-1.5"><span className="text-ink-2">{label}</span>{children}</div>
);

const PALETTES = [
  DEFAULTS.colors,
  { low: '#00a888', mid: '#a3adc0', high: '#9887ef' },
  { low: '#d28e05', mid: '#a3adc0', high: '#338ced' },
  { low: '#338ced', mid: '#a3adc0', high: '#e24d8b' },
];

export function SettingsDialog({ open, onClose, onRestart }: { open: boolean; onClose: () => void; onRestart: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const s = useSettings();
  const e = useEngine();
  const t = useText();
  const goals = useGoalNames();
  const mics = useMicrophones();
  useEffect(() => { if (open) ref.current?.showModal(); else ref.current?.close(); }, [open]);

  const running = e.status === 'running';
  const target = targetOf(s.goal, s.custom);
  // Editing a preset turns it into the custom target, so presets keep their meaning.
  const setTarget = (patch: Partial<Target>) => settings.set({ goal: 'custom', custom: { ...target, ...patch } });
  const capture = (patch: Partial<Settings>) => { settings.set(patch); if (running) onRestart(); };
  const zones = (patch: Partial<Settings['zones']>) => settings.set({ zones: { ...s.zones, ...patch } });
  const weigh = (weights: Settings['weights']) => { settings.set({ weights }); engine.updateWeights(); };

  const processing = [
    ['autoGainControl', t('Gain automatique', 'Automatic gain control')],
    ['echoCancellation', t('Annulation d’écho', 'Echo cancellation')],
    ['noiseSuppression', t('Réduction de bruit', 'Noise suppression')],
  ] as const;
  const { applied } = e;
  const ignored = running && applied ? processing.filter(([k]) => applied[k] !== undefined && Boolean(applied[k]) !== s[k]) : [];
  const total = Object.values(s.weights).reduce((a, b) => a + b, 0);

  return (
    <dialog ref={ref} onClose={onClose} onClick={(ev) => ev.target === ref.current && onClose()} aria-label={t('Réglages', 'Settings')}
      className="m-0 ml-auto h-dvh max-h-none w-[min(450px,100vw)] max-w-none border-l border-line bg-bg px-6 text-ink">
      <div className="sticky top-0 z-10 flex items-center justify-between bg-bg py-4">
        <h2 className="text-[20px] font-medium">{t('Réglages', 'Settings')}</h2>
        <Button variant="ghost" onClick={onClose}>{t('Fermer', 'Close')}</Button>
      </div>

      <Section title="Microphone">
        <Select label="Microphone" className="w-full" value={s.deviceId} onChange={(deviceId) => capture({ deviceId })}>
          <option value="">{t('Micro par défaut du système', 'System default microphone')}</option>
          {mics.filter((m) => m.deviceId !== 'default').map((m, i) => (
            <option key={m.deviceId} value={m.deviceId}>{m.label || `${t('Micro', 'Microphone')} ${i + 1}`}</option>
          ))}
        </Select>
        <p className="mt-3 mb-1 text-[13px] text-ink-3">{t('Laissez ces traitements désactivés : ils déforment le timbre que l’application mesure.', 'Leave these off: they distort the timbre the application measures.')}</p>
        {processing.map(([k, name]) => <Toggle key={k} checked={s[k]} onChange={(v) => capture({ [k]: v })}>{name}</Toggle>)}
        {ignored.length > 0 && <p className="text-[13px] text-warn">{t('Le navigateur n’a pas appliqué votre choix : ', 'The browser did not apply your choice: ')}{ignored.map(([, n]) => n.toLowerCase()).join(', ')}.</p>}
        <Row label={t('Échantillonnage', 'Sample rate')}>
          <Segmented<44100 | 48000> label={t('Échantillonnage', 'Sample rate')} value={s.sampleRate} onChange={(sampleRate) => capture({ sampleRate })}
            options={[{ value: 44100, label: t('44,1 kHz', '44.1 kHz') }, { value: 48000, label: '48 kHz' }]} />
        </Row>
        <BandInput label={t('Plage de recherche de F0', 'F0 search range')} unit="Hz" min={50} max={1000} value={[s.minHz, s.maxHz]} onChange={([minHz, maxHz]) => capture({ minHz, maxHz })} />
        <NumberInput label={t('Seuil de voix au-dessus du bruit', 'Voice threshold above noise')} unit="dB" min={4} max={20} value={s.vadMarginDb} onChange={(vadMarginDb) => capture({ vadMarginDb })} />
      </Section>

      <Section title={t('Objectif', 'Goal')}>
        <Select label={t('Objectif', 'Goal')} className="mb-2 w-full" value={s.goal} onChange={(v) => settings.set({ goal: v as GoalId })}>
          {(Object.keys(goals) as GoalId[]).map((g) => <option key={g} value={g}>{goals[g]}</option>)}
        </Select>
        <BandInput label="Perception" unit="" min={0} max={100} value={target.score} onChange={(score) => setTarget({ score })} />
        <BandInput label={t('Hauteur', 'Pitch')} unit="Hz" min={60} max={500} value={target.f0} onChange={(f0) => setTarget({ f0 })} />
        <BandInput label={t('Résonance', 'Resonance')} unit="Hz" min={400} max={750} value={target.phi} onChange={(phi) => setTarget({ phi })} />
        <BandInput label={t('Poids vocal', 'Vocal weight')} unit="" min={0} max={100} value={target.weight} onChange={(weight) => setTarget({ weight })} />
        <p className="mt-1 text-[13px] text-ink-3">{t('Modifier une valeur crée une cible personnalisée. Choisissez une plage où votre voix reste confortable.', 'Changing a value creates a custom target. Choose a range where your voice stays comfortable.')}</p>
      </Section>

      <Section title={t('Zones de référence', 'Reference zones')}>
        <Toggle checked={s.zones.show} onChange={(show) => zones({ show })} hint={t('Moyenne plus ou moins un écart type entre personnes.', 'Average plus or minus one between-speaker SD.')}>{t('Afficher les moyennes d’hommes et de femmes', 'Show men’s and women’s averages')}</Toggle>
        <Toggle checked={s.zones.target} onChange={(v) => zones({ target: v })}>{t('Afficher ma plage cible', 'Show my target range')}</Toggle>
        <BandInput label={t('Hauteur, hommes', 'Pitch, men')} unit="Hz" min={60} max={400} value={s.zones.lowF0} onChange={(lowF0) => zones({ lowF0 })} />
        <BandInput label={t('Hauteur, femmes', 'Pitch, women')} unit="Hz" min={60} max={450} value={s.zones.highF0} onChange={(highF0) => zones({ highF0 })} />
        <BandInput label={t('Résonance, hommes', 'Resonance, men')} unit="Hz" min={400} max={750} value={s.zones.lowPhi} onChange={(lowPhi) => zones({ lowPhi })} />
        <BandInput label={t('Résonance, femmes', 'Resonance, women')} unit="Hz" min={400} max={750} value={s.zones.highPhi} onChange={(highPhi) => zones({ highPhi })} />
        <Button variant="ghost" className="-ml-3.5" onClick={() => settings.set({ zones: DEFAULTS.zones })}>{t('Rétablir les zones', 'Reset zones')}</Button>
      </Section>

      <Section title={t('Pondération de l’estimation', 'Estimate weighting')}>
        {(Object.keys(DEFAULT_WEIGHTS) as CueId[]).map((id) => (
          <Row key={id} label={CUE_TEXT[id][s.lang]}>
            <span className="flex items-center gap-2">
              <input type="range" aria-label={CUE_TEXT[id][s.lang]} min={id === 'pitch' || id === 'resonance' ? 5 : 0} max={60} value={s.weights[id]} className="w-40 accent-ink"
                onChange={(ev) => weigh({ ...s.weights, [id]: Number(ev.target.value) })} />
              <span className="w-10 text-right">{num((s.weights[id] / total) * 100)} %</span>
            </span>
          </Row>
        ))}
        <p className="text-[13px] text-ink-3">{t('Ces poids sont un choix de conception, pas des coefficients validés. Les changer rend les anciens scores non comparables.', 'These weights are a design choice, not validated coefficients. Changing them makes earlier scores not comparable.')}</p>
        <Button variant="ghost" className="-ml-3.5" onClick={() => weigh(DEFAULT_WEIGHTS)}>{t('Rétablir les poids', 'Reset weights')}</Button>
      </Section>

      <Section title={t('Affichage', 'Display')}>
        <Row label={t('Langue', 'Language')}>
          <Segmented<Lang> label={t('Langue', 'Language')} value={s.lang} options={[{ value: 'fr', label: 'Français' }, { value: 'en', label: 'English' }]} onChange={(lang) => settings.set({ lang })} />
        </Row>
        <Row label={t('Historique des courbes', 'Chart history')}>
          <Segmented label={t('Historique des courbes', 'Chart history')} value={s.historySeconds} options={[8, 15, 30, 60].map((v) => ({ value: v, label: `${v} s` }))} onChange={(historySeconds) => settings.set({ historySeconds })} />
        </Row>
        <Row label={t('Couleurs', 'Colors')}>
          <span className="flex gap-2">{PALETTES.map((p, i) => (
            <button key={p.low + p.high} type="button" aria-label={`Palette ${i + 1}`} aria-pressed={p.low === s.colors.low && p.high === s.colors.high} onClick={() => settings.set({ colors: p })}
              className="h-7 w-12 rounded-md ring-ink ring-offset-2 ring-offset-bg aria-pressed:ring-2" style={{ background: `linear-gradient(90deg, ${p.low}, ${p.mid}, ${p.high})` }} />
          ))}</span>
        </Row>
        <Row label={t('Couleurs au choix', 'Your own colors')}>
          <span className="flex gap-2">{([['low', t('Pôle masculin', 'Masculine end')], ['mid', t('Centre', 'Centre')], ['high', t('Pôle féminin', 'Feminine end')]] as const).map(([k, name]) => (
            <input key={k} type="color" value={s.colors[k]} aria-label={name} title={name} onChange={(ev) => settings.set({ colors: { ...s.colors, [k]: ev.target.value } })} className="h-7 w-12 rounded-md border border-line bg-raised p-0.5" />
          ))}</span>
        </Row>
      </Section>

      <Section title={t('Données', 'Data')}>
        <p className="mb-3 text-ink-2">{t('Sessions et enregistrements sont stockés dans ce navigateur uniquement. Effacer ses données de site les supprime aussi.', 'Sessions and recordings are stored in this browser only. Clearing its site data deletes them too.')}</p>
        <ConfirmButton variant="danger" label={t('Tout supprimer', 'Delete everything')} confirm={t('Supprimer définitivement ?', 'Delete permanently?')}
          onConfirm={() => { settings.set({ referenceId: null }); void db.clear().then(refreshLibrary); }} />
      </Section>
    </dialog>
  );
}

function NumberInput({ label, unit, value, min, max, onChange }: { label: string; unit: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <span className="text-ink-2">{label}</span>
      <span className="flex items-center gap-1.5 text-ink-3">
        <input type="number" aria-label={label} min={min} max={max} key={value} defaultValue={value}
          onBlur={(e) => {
            const v = Math.min(max, Math.max(min, Number(e.target.value) || value));
            if (v !== value) onChange(v); else e.target.value = String(value);
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className="h-8 w-18 rounded-md border border-line bg-raised px-2 text-right text-[13px] text-ink" />
        <span className="w-7 text-[13px]">{unit}</span>
      </span>
    </div>
  );
}
