# VoxShift

Application web locale d'entraînement vocal : féminisation, masculinisation, androgynie ou cible personnalisée. Elle analyse le micro en temps réel et affiche la hauteur, la résonance, les formants, le poids vocal et une estimation de la perception sur une échelle de 0 à 100.

Le son ne quitte jamais l'ordinateur : pas de serveur, pas de compte, pas de télémétrie.

> L'estimation de perception est une **heuristique expérimentale**. Elle n'a pas été validée auprès d'auditeurs, ce n'est pas une probabilité, et elle ne dit rien du sexe ou du genre de la personne qui parle. VoxShift ne remplace pas un·e orthophoniste. En cas de douleur, de gêne ou d'enrouement, arrêtez l'exercice.

## Installation

Il faut [Node.js](https://nodejs.org) 20.19 ou plus récent, et Chrome ou Edge.

```
git clone https://github.com/itzUnuti/VoxShift.git
cd VoxShift
npm install
npm run dev
```

Ouvrez l'adresse affichée (par défaut http://localhost:5173), cliquez sur « Écouter » et autorisez le micro. Les navigateurs n'ouvrent le micro que sur `localhost` ou en HTTPS.

| Commande | Effet |
|---|---|
| `npm run dev` | serveur de développement |
| `npm run build`, puis `npm run preview` | version optimisée |
| `npm test` | tests unitaires sur signaux synthétiques |
| `npm run typecheck` | vérification des types |
| `npm run references` | recalcule les repères de résonance à partir des données de Hillenbrand et al. (1995) |

## Bien mesurer

- Laissez désactivés le gain automatique, l'annulation d'écho et la réduction de bruit : ils modifient le timbre.
- Gardez le même micro, à la même distance. Les mesures de poids vocal dépendent beaucoup du matériel.
- Un casque Bluetooth en mode appel coupe souvent les aigus, ce qui fausse les formants.
- Regardez la moyenne sur 10 s plutôt que la valeur instantanée : la résonance varie avec chaque voyelle.

## Fonctions

- **En direct** : jauge de perception (instantané, 2 s, 10 s, session), hauteur et résonance défilantes avec zones réglables, spectrogramme, formants F1 à F4, poids vocal, oscilloscope, radar, contribution de chaque indice, remarques tirées des mesures. Vue compacte et mode sans résultats.
- **Entraînement** : voyelles, glissés, phrases et textes en français et en anglais, parole spontanée, régularité, comparaison avec l'essai précédent.
- **Enregistrements** : enregistrement WAV, import WAV, MP3 et M4A, comparaison A/B synchronisée, voix de référence, export WAV, CSV et JSON.
- **Progression** : historique par session et par jour, export CSV et JSON.
- **Méthode** : repères, fiabilité de chaque mesure et sources, dans l'application.
- **Réglages** : micro, traitements du navigateur, 44,1 ou 48 kHz, cibles, zones, pondérations, couleurs, français ou anglais.

## Architecture

```
src/
  audio/        capture (AudioWorklet), worker d'analyse, moteur, encodage WAV
  dsp/          YIN, LPC de Burg, formants, conduit vocal, qualité de voix, VAD, agrégats
  perception/   repères, modèle de perception, objectifs, remarques
  storage/      IndexedDB, exports
  state/        état de l'interface et réglages
  training/     exercices
  ui/           vues et graphiques sur canvas
tests/          synthèse de voix et tests
docs/           méthode scientifique
```

L'AudioWorklet envoie les échantillons à un Web Worker, qui calcule une trame toutes les 10 ms. `src/dsp` et `src/perception` ne dépendent pas du navigateur : les tests les exécutent directement.

## Limites

- Les formants sont moins sûrs au-dessus de 300 Hz de F0 et en voix nasale.
- L'articulation, le choix des mots et le contexte influencent la perception et n'entrent pas dans le score.
- Les repères viennent surtout de locuteurs anglophones d'Amérique du Nord.
- L'effort et la santé des cordes vocales ne sont pas mesurés.
- Les niveaux sont en dBFS, pas en dB SPL.
- Les données sont dans le navigateur : effacer les données du site les supprime. Exportez ce que vous voulez garder.

Sources, formules et résultats de vérification : [docs/SCIENCE.md](docs/SCIENCE.md).
