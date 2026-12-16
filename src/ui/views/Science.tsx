import { DEFAULT_WEIGHTS } from '../../perception/model';
import { ANCHORS, type Provenance } from '../../perception/references';
import { useSettings, useText } from '../../state/settings';

type Text = { fr: string; en: string };
type Level = 'good' | 'fair' | 'weak';

const MEASURES: { name: Text; method: Text; level: Level; limit: Text }[] = [
  {
    name: { fr: 'Hauteur (F0)', en: 'Pitch (F0)' }, level: 'good',
    method: { fr: 'YIN, fenêtre de 42 ms, une valeur toutes les 10 ms.', en: 'YIN, 42 ms window, one value every 10 ms.' },
    limit: { fr: 'Voix craquée ou très bruitée : trames exclues.', en: 'Creaky or very noisy voice: frames are excluded.' },
  },
  {
    name: { fr: 'Formants F1 à F4', en: 'Formants F1 to F4' }, level: 'fair',
    method: { fr: 'LPC de Burg d’ordre 10 sur 50 ms, plafond d’analyse choisi selon la voix.', en: 'Order-10 Burg LPC over 50 ms, analysis ceiling chosen per voice.' },
    limit: { fr: 'Moins sûr au-dessus de 300 Hz de F0, en voix nasale, ou si le micro coupe au-dessus de 4 kHz.', en: 'Less certain above 300 Hz F0, in nasal voice, or if the microphone cuts above 4 kHz.' },
  },
  {
    name: { fr: 'Résonance et longueur du conduit', en: 'Resonance and tract length' }, level: 'fair',
    method: { fr: 'Moyenne pondérée des formants (Lammert et Narayanan, 2015). Longueur = c / 4Φ.', en: 'Weighted formant mean (Lammert and Narayanan, 2015). Length = c / 4Φ.' },
    limit: { fr: 'Varie avec la voyelle : la moyenne sur 10 s compte plus que l’instant. Longueur acoustique, pas anatomique ; erreur publiée d’environ 1,3 cm.', en: 'Changes with the vowel: the 10 s average matters more than the instant. Acoustic, not anatomical, length; published error about 1.3 cm.' },
  },
  {
    name: { fr: 'Poids vocal', en: 'Vocal weight' }, level: 'weak',
    method: { fr: 'Indice construit avec H1*-H2* et H1*-A3*, corrigés des formants.', en: 'Index built from H1*-H2* and H1*-A3*, corrected for formants.' },
    limit: { fr: 'Le poids vocal est une perception sans mesure acoustique consensuelle. Le micro change la pente : comparez-vous à vous-même, avec le même matériel.', en: 'Vocal weight is a percept with no agreed acoustic measure. The microphone changes the tilt: compare against yourself with the same equipment.' },
  },
  {
    name: { fr: 'Souffle, HNR et CPP', en: 'Breathiness, HNR and CPP' }, level: 'weak',
    method: { fr: 'HNR par autocorrélation (Boersma, 1993), proéminence du pic cepstral (Hillenbrand, 1994).', en: 'Autocorrelation HNR (Boersma, 1993), cepstral peak prominence (Hillenbrand, 1994).' },
    limit: { fr: 'Sensible au bruit de la pièce. Valeurs non interchangeables avec celles de Praat. Sans effet sur l’estimation.', en: 'Sensitive to room noise. Values are not interchangeable with Praat’s. No effect on the estimate.' },
  },
  {
    name: { fr: 'Mélodie et stabilité', en: 'Melody and steadiness' }, level: 'good',
    method: { fr: 'Écart type et étendue de F0 en demi-tons, pente en fin de phrase, écart à la tendance sur 250 ms.', en: 'F0 SD and range in semitones, slope at phrase ends, deviation from trend over 250 ms.' },
    limit: { fr: 'Dépend surtout de ce que vous dites.', en: 'Depends mostly on what you say.' },
  },
  {
    name: { fr: 'Intensité (dBFS)', en: 'Intensity (dBFS)' }, level: 'fair',
    method: { fr: 'Valeur efficace sur 30 ms, relative au maximum numérique.', en: 'RMS over 30 ms, relative to digital full scale.' },
    limit: { fr: 'Ce n’est pas un niveau sonore en dB SPL : il faudrait un micro étalonné.', en: 'Not a sound pressure level in dB SPL: that needs a calibrated microphone.' },
  },
];

const SOURCES: { text: string; url: string; use: Text }[] = [
  { text: 'Hillenbrand & Clark (2009), Attention, Perception & Psychophysics', url: 'https://doi.org/10.3758/app.71.5.1150', use: { fr: 'Déplacer F0 ou les formants seuls suffit rarement ; les deux ensemble changent la perception dans environ 82 % des cas.', en: 'Shifting F0 or formants alone is rarely enough; both together change the percept in about 82% of cases.' } },
  { text: 'Skuk & Schweinberger (2014), JSLHR', url: 'https://doi.org/10.1044/1092-4388(2013/12-0314)', use: { fr: 'Ordre des indices : F0, formants, niveau spectral. L’apériodicité n’a pas d’effet systématique.', en: 'Cue order: F0, formants, spectral level. Aperiodicity has no systematic effect.' } },
  { text: 'Leung, Oates & Chan (2018), JSLHR', url: 'https://doi.org/10.1044/2017_jslhr-s-17-0067', use: { fr: 'Méta-analyse : F0 explique 41,6 % de la variance. Résultats partagés sur le souffle.', en: 'Meta-analysis: F0 explains 41.6% of the variance. Mixed findings on breathiness.' } },
  { text: 'Merritt & Bent (2022), JASA', url: 'https://doi.org/10.1121/10.0009282', use: { fr: 'Avec des personnes cis et trans, F0 et formants ne suffisent pas à expliquer les jugements ; l’articulation compte.', en: 'With cis and trans speakers, F0 and formants do not fully explain judgements; articulation matters.' } },
  { text: 'Chen et al. (2022), Speech Communication', url: 'https://arxiv.org/abs/2102.07982', use: { fr: 'Modèle entraîné sur des évaluations humaines, corrélation jusqu’à 0,63 (femmes) et 0,77 (hommes). Sert à situer les pondérations.', en: 'Model trained on human ratings, correlation up to .63 (women) and .77 (men). Informs the weights.' } },
  { text: 'Gallena et al. (2018), Journal of Voice', url: 'https://doi.org/10.1016/j.jvoice.2017.06.023', use: { fr: 'Élever les formants augmente la féminité perçue au-delà de F0 seule.', en: 'Raising formants increases perceived femininity beyond F0 alone.' } },
  { text: 'Hillenbrand et al. (1995), JASA', url: 'https://doi.org/10.1121/1.411872', use: { fr: 'Données brutes de 45 hommes et 48 femmes : repères de résonance et zones.', en: 'Raw data for 45 men and 48 women: resonance anchors and zones.' } },
  { text: 'Lammert & Narayanan (2015), PLOS ONE', url: 'https://doi.org/10.1371/journal.pone.0132193', use: { fr: 'Coefficients de l’échelle des formants.', en: 'Formant scale coefficients.' } },
  { text: 'Hanson & Chuang (1999), JASA', url: 'https://doi.org/10.1121/1.427116', use: { fr: 'Écart moyen de 9,6 dB entre hommes et femmes sur la pente spectrale de la source.', en: 'Average 9.6 dB difference between men and women in source spectral tilt.' } },
  { text: 'Iseli, Shue & Alwan (2007), JASA', url: 'https://doi.org/10.1121/1.2697522', use: { fr: 'Correction des harmoniques par les formants.', en: 'Formant correction of harmonics.' } },
  { text: 'de Cheveigné & Kawahara (2002), JASA', url: 'https://doi.org/10.1121/1.1458024', use: { fr: 'Algorithme YIN.', en: 'YIN algorithm.' } },
];

const H2 = 'mt-10 mb-2 text-[20px] font-medium tracking-tight';
const P = 'mb-3 max-w-[70ch] text-[15px] leading-relaxed text-ink-2';
const TH = 'py-2 pr-6 text-left text-[13px] font-normal text-ink-3';

export function ScienceView() {
  const { lang, weights } = useSettings();
  const t = useText();
  const levels: Record<Level, [string, string]> = {
    good: [t('Bonne', 'Good'), 'bg-target'], fair: [t('Moyenne', 'Fair'), 'bg-warn'], weak: [t('Indicative', 'Indicative'), 'bg-bad'],
  };
  const provenance: Record<Provenance, string> = {
    derived: t('calculé sur données publiées', 'computed from published data'), published: t('publié', 'published'),
    partial: t('en partie publié', 'partly published'), assumption: t('hypothèse de conception', 'design assumption'),
  };
  const anchors: [string, keyof typeof ANCHORS, string][] = [
    [t('Hauteur', 'Pitch'), 'f0', 'Hz'], [t('Échelle des formants', 'Formant scale'), 'phi', 'Hz'],
    ['H1*-A3*', 'h1a3', 'dB'], ['H1*-H2*', 'h1h2', 'dB'], [t('Variation de F0', 'F0 variation'), 'melodySt', t('½ tons', 'st')],
  ];
  return (
    <div className="h-full overflow-auto">
      <article className="mx-auto max-w-5xl px-6 py-10">
        <h1 className="text-[30px] font-semibold tracking-tight">{t('Ce que VoxShift mesure, et ce qu’il estime', 'What VoxShift measures, and what it estimates')}</h1>
        <p className={`${P} mt-4`}>{t(
          'Trois choses sont souvent confondues. La mesure physique : une fréquence, un niveau. L’estimation acoustique : le score de 0 à 100, calculé à partir de ces mesures. La perception humaine : ce qu’une personne entend, qui dépend aussi des mots, de l’articulation, du contexte et de sa culture. VoxShift fournit les deux premières.',
          'Three things are often confused. Physical measurement: a frequency, a level. Acoustic estimate: the 0 to 100 score computed from those measurements. Human perception: what a person hears, which also depends on words, articulation, context and culture. VoxShift provides the first two.')}</p>
        <p className={P}>{t(
          'Le score est une heuristique expérimentale. Il n’a pas été validé auprès d’auditeurs, ce n’est pas une probabilité, et il ne dit rien du sexe ou du genre de la personne qui parle.',
          'The score is an experimental heuristic. It has not been validated with listeners, it is not a probability, and it says nothing about the sex or gender of the speaker.')}</p>

        <h2 className={H2}>{t('Pourquoi pas de modèle d’apprentissage', 'Why there is no learned model')}</h2>
        <p className={P}>{t(
          'Les modèles publics trouvés, comme audeering wav2vec2 age-gender ou le classifieur ECAPA entraîné sur VoxCeleb, apprennent à classer des personnes en homme ou femme. Ils ne prédisent pas ce que des auditeurs perçoivent ; les utiliser ici aurait présenté l’un pour l’autre. Le modèle de Chen et al. répond à la bonne question, mais ni ses poids ni ses données n’ont été trouvés en accès libre.',
          'The public models found, such as audeering wav2vec2 age-gender or the ECAPA classifier trained on VoxCeleb, learn to classify people as male or female. They do not predict what listeners perceive; using them here would have passed one off as the other. The model of Chen et al. answers the right question, but neither its weights nor its data were found in open access.')}</p>

        <h2 className={H2}>{t('Comment le score est calculé', 'How the score is computed')}</h2>
        <p className={P}>{t(
          'Chaque indice est placé entre la moyenne typique des hommes (15) et celle des femmes (85), puis les positions sont additionnées selon leur poids sur une échelle logistique. L’ordre des poids suit la littérature ; leur valeur exacte est un choix de conception, modifiable dans les réglages. Sans hauteur ou sans résonance, aucun score n’est affiché.',
          'Each cue is placed between the typical men’s average (15) and women’s average (85), then positions are added by weight on a logistic scale. The order of the weights follows the literature; their exact values are a design choice, editable in the settings. Without pitch or without resonance, no score is shown.')}</p>
        <p className={P}>{t(
          `Poids actuels : hauteur ${weights.pitch}, résonance ${weights.resonance}, poids vocal ${weights.weight}, mélodie ${weights.prosody}. Par défaut : ${Object.values(DEFAULT_WEIGHTS).join(', ')}.`,
          `Current weights: pitch ${weights.pitch}, resonance ${weights.resonance}, vocal weight ${weights.weight}, melody ${weights.prosody}. Defaults: ${Object.values(DEFAULT_WEIGHTS).join(', ')}.`)}</p>
        <div className="overflow-x-auto"><table className="w-full">
          <thead><tr><th className={TH}>{t('Repère', 'Anchor')}</th><th className={TH}>{t('Hommes', 'Men')}</th><th className={TH}>{t('Femmes', 'Women')}</th><th className={TH}>{t('Statut', 'Status')}</th><th className={TH}>Source</th></tr></thead>
          <tbody>{anchors.map(([name, key, unit]) => (
            <tr key={key} className="border-t border-line align-top">
              <td className="py-2 pr-6">{name}</td><td className="py-2 pr-6 whitespace-nowrap">{ANCHORS[key].low} {unit}</td><td className="py-2 pr-6 whitespace-nowrap">{ANCHORS[key].high} {unit}</td>
              <td className="py-2 pr-6">{provenance[ANCHORS[key].provenance]}</td><td className="py-2 text-[13px] text-ink-3">{ANCHORS[key].source}</td>
            </tr>
          ))}</tbody>
        </table></div>

        <h2 className={H2}>{t('Fiabilité de chaque mesure', 'How reliable each measure is')}</h2>
        <div className="overflow-x-auto"><table className="w-full">
          <thead><tr><th className={TH}>{t('Mesure', 'Measure')}</th><th className={TH}>{t('Fiabilité', 'Reliability')}</th><th className={TH}>{t('Méthode', 'Method')}</th><th className={TH}>{t('Limites', 'Limits')}</th></tr></thead>
          <tbody>{MEASURES.map((m) => (
            <tr key={m.name.en} className="border-t border-line align-top">
              <td className="py-3 pr-6 font-medium">{m.name[lang]}</td>
              <td className="py-3 pr-6 whitespace-nowrap"><span className={`mr-2 inline-block size-2 rounded-full ${levels[m.level][1]}`} />{levels[m.level][0]}</td>
              <td className="py-3 pr-6 text-ink-2">{m.method[lang]}</td><td className="py-3 text-ink-2">{m.limit[lang]}</td>
            </tr>
          ))}</tbody>
        </table></div>

        <h2 className={H2}>{t('Ce qui n’est pas mesuré', 'What is not measured')}</h2>
        <p className={P}>{t(
          'L’articulation, notamment le timbre des « s » et le choix des mots, influence la perception et n’entre pas dans le score. L’effort, la fatigue et la santé des cordes vocales ne se mesurent pas avec un micro ordinaire. Les données de référence viennent d’anglophones du nord des États-Unis ; les voix francophones peuvent s’en écarter.',
          'Articulation, notably the sound of “s” and word choice, affects perception and is not part of the score. Effort, fatigue and vocal fold health cannot be measured with an ordinary microphone. The reference data come from English speakers in the northern United States; French-speaking voices may differ.')}</p>

        <h2 className={H2}>Sources</h2>
        <ul>{SOURCES.map((s) => (
          <li key={s.url} className="grid gap-x-8 border-t border-line py-3 md:grid-cols-[2fr_3fr]">
            <a href={s.url} target="_blank" rel="noreferrer" className="underline decoration-ink-3 underline-offset-3 hover:decoration-ink">{s.text}</a>
            <span className="text-ink-2">{s.use[lang]}</span>
          </li>
        ))}</ul>
      </article>
    </div>
  );
}
