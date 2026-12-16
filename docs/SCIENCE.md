# Méthode scientifique

Ce document dit ce que VoxShift mesure, d'où viennent ses repères, ce qui est publié, ce qui est supposé, et ce qui a été vérifié.

## Trois niveaux à ne pas confondre

1. **Mesure physique** : F0, formants, niveaux. Elle a une erreur, mais une définition claire.
2. **Estimation acoustique** : le score de 0 à 100, calculé à partir des mesures par une formule choisie.
3. **Perception humaine** : ce qu'entend une personne. VoxShift ne la mesure pas.

Le score n'est pas une probabilité. Il n'est pas non plus une classification du sexe de la personne qui parle.

## Ce que dit la littérature

| Source | Résultat utilisé |
|---|---|
| [Hillenbrand & Clark, 2009](https://doi.org/10.3758/app.71.5.1150) | Déplacer F0 et les formants ensemble change le sexe perçu dans environ 82 % des cas ; l'un sans l'autre y suffit rarement. |
| [Skuk & Schweinberger, 2014](https://doi.org/10.1044/1092-4388(2013/12-0314)) | Ordre d'importance : F0, formants, niveau spectral. Pas d'effet systématique de l'apériodicité. |
| [Leung, Oates & Chan, 2018](https://doi.org/10.1044/2017_jslhr-s-17-0067) | Méta-analyse : F0 explique 41,6 % de la variance. Résultats partagés sur le souffle. |
| [Merritt & Bent, 2022](https://doi.org/10.1121/10.0009282) | Avec des personnes cis et trans, F0 et formants ne suffisent pas ; l'articulation compte. |
| [Gallena et al., 2018](https://doi.org/10.1016/j.jvoice.2017.06.023) | Élever les formants augmente la féminité perçue au-delà de F0. |
| [Chen et al., 2022](https://arxiv.org/abs/2102.07982) | Modèle entraîné sur des jugements humains : corrélation jusqu'à 0,63 (femmes) et 0,77 (hommes). |

### Pourquoi pas de modèle d'apprentissage

Aucun modèle public entraîné sur des **jugements perceptifs** n'a été trouvé. Les modèles disponibles (audeering wav2vec2 age-gender, un classifieur ECAPA entraîné sur VoxCeleb) apprennent le sexe ou le genre déclaré des locuteurs. Les présenter comme une mesure de perception serait faux. Les poids et les données de Chen et al. n'ont pas été trouvés en accès libre.

## Chaîne de mesure

| Mesure | Méthode |
|---|---|
| F0 | YIN ([de Cheveigné & Kawahara, 2002](https://doi.org/10.1121/1.1458024)) à 16 kHz, fenêtre de 42 ms, pas de 10 ms, avec correction des sauts d'octave |
| Formants F1 à F4 | LPC de Burg d'ordre 10 sur 50 ms ; cinq plafonds d'analyse de 4500 à 6500 Hz, le plus cohérent est retenu pour la voix |
| Résonance Φ | Φ = Σ wₙFₙ/(2n−1) / Σ wₙ, poids 0,089, 0,102, 0,121 et 0,669 ([Lammert & Narayanan, 2015](https://doi.org/10.1371/journal.pone.0132193), tableau 2) |
| Longueur du conduit vocal | L = 35000 / (4Φ) cm. Longueur acoustique, pas anatomique. Erreur publiée sur des voix humaines : environ 1,3 cm |
| H1\*−H2\*, H1\*−A3\* | Amplitudes d'harmoniques corrigées des formants ([Iseli, Shue & Alwan, 2007](https://doi.org/10.1121/1.2697522)) |
| HNR, CPP | Autocorrélation (Boersma, 1993), proéminence cepstrale (Hillenbrand et al., 1994) |
| Mélodie | Écart type de F0 en demi-tons dans des blocs de 2 s de voix |
| Activité vocale | Niveau au-dessus d'un plancher de bruit adaptatif, et périodicité |

Le **poids vocal** est une perception sans mesure acoustique consensuelle. L'indice affiché combine H1\*−A3\* (65 %) et H1\*−H2\* (35 %) ; ces parts sont un choix de conception. Il dépend du micro.

## Repères

| Repère | Moyenne hommes | Moyenne femmes | Statut |
|---|---|---|---|
| F0 | 125 Hz | 200 Hz | publié (Titze, 1994, cité dans JSLHR 2022) |
| Φ | 506 Hz | 592,5 Hz | calculé à partir des données de [Hillenbrand et al., 1995](https://doi.org/10.1121/1.411872), 45 hommes et 48 femmes (`npm run references`) |
| H1\*−A3\* | 13,8 dB | 23,4 dB | l'écart de 9,6 dB est publié ([Hanson & Chuang, 1999](https://doi.org/10.1121/1.427116)), la position absolue est supposée |
| H1\*−H2\* | 0 dB | 3,1 dB | sens publié, valeurs supposées |
| Mélodie | 2 demi-tons | 4 demi-tons | hypothèse de conception |

Ces moyennes décrivent des locuteurs, pas des auditeurs, et les deux populations se recouvrent.

## Le score

1. Chaque indice reçoit une position : −1 à la moyenne des hommes, +1 à celle des femmes, bornée à ±2,2. F0 est placée sur une échelle logarithmique.
2. Les positions sont additionnées selon leur poids : hauteur 40, résonance 38, poids vocal 14, mélodie 8.
3. La somme passe par une fonction logistique réglée pour que −1 donne 15 et +1 donne 85.

L'ordre des poids suit Skuk & Schweinberger. Leur valeur exacte est un **choix de conception** éclairé par Chen et al., pas un ajustement sur des jugements. Ils sont modifiables dans les réglages.

Sans hauteur ou sans résonance, aucun score n'est affiché. La mélodie ne compte qu'après 3 s de voix. Le souffle est affiché sans entrer dans le score. Les fenêtres courtes utilisent la médiane, celles de 10 s et de session la moyenne.

La **qualité du signal** combine durée de voix, rapport signal sur bruit, saturation, suivi des formants et F0 très élevée. Elle dit si le signal suffit, pas si le score est juste. En dessous de 35, aucun score n'est affiché.

Catégories (limites conventionnelles) : 0–15, 15–30, 30–43, 43–57, 57–70, 70–85, 85–100.

## Vérifications faites

**Signaux synthétiques** (`npm test`) : sinus, voyelles de synthèse à formants connus, bruit, sauts d'octave, saturation, silence. Sur des voyelles construites avec les moyennes de Hillenbrand, de 90 à 300 Hz de F0, Φ est retrouvé à environ 2,5 % près.

**Comparaison avec Praat** sur cinq voix de synthèse vocale, F0 médiane en Hz :

| VoxShift | Praat |
|---|---|
| 126,2 | 126,4 |
| 175,6 | 175,3 |
| 86,4 | 86,3 |
| 100,6 | 100,7 |
| 164,7 | 165,2 |

Φ est proche des résultats de Praat avec des plafonds de 5000 et 5500 Hz. Pour deux voix féminines il est légèrement au-dessus : 600 contre 572–595 Hz, et 597 contre 580–590 Hz. Le HNR de VoxShift est environ 3 à 7 dB plus élevé que celui de Praat : les deux ne sont pas interchangeables.

**Délai d'analyse** mesuré dans le navigateur : 25 à 30 ms, sans compter le tampon de la carte son.

## Ce qui n'a pas été vérifié

- Le score n'a été comparé à aucun jugement d'auditeurs.
- Les comparaisons portent sur des voix de synthèse, pas sur un corpus de voix humaines ni de personnes trans.
- Les repères de résonance viennent de voyelles isolées d'anglophones du Michigan et de sa région ; le français peut s'en écarter.
- L'articulation, dont le timbre des « s », n'est pas mesurée.

## Cibles d'entraînement

Les plages proposées pour chaque objectif sont des points de départ modifiables, pas des normes cliniques. Les remarques de l'application sont tirées des mesures et n'incitent jamais à forcer.
