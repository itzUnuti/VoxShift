# Scientific notes

This document explains what VoxShift measures, where its reference values come from, what is published, what is assumed, and what has been checked.

## Three things not to confuse

1. **Physical measurement**: F0, formants, levels. It has an error, but a clear definition.
2. **Acoustic estimate**: the 0 to 100 score, computed from the measurements with a chosen formula.
3. **Human perception**: what a person hears. VoxShift does not measure it.

The score is not a probability. It is not a classification of the speaker's sex either.

## What the literature says

| Source | Finding used |
|---|---|
| [Hillenbrand & Clark, 2009](https://doi.org/10.3758/app.71.5.1150) | Shifting F0 and formants together changes the perceived sex in about 82% of cases; either one alone is rarely enough. |
| [Skuk & Schweinberger, 2014](https://doi.org/10.1044/1092-4388(2013/12-0314)) | Order of importance: F0, formants, spectral level. No systematic effect of aperiodicity. |
| [Leung, Oates & Chan, 2018](https://doi.org/10.1044/2017_jslhr-s-17-0067) | Meta-analysis: F0 explains 41.6% of the variance. Mixed findings on breathiness. |
| [Merritt & Bent, 2022](https://doi.org/10.1121/10.0009282) | With cis and trans speakers, F0 and formants are not enough; articulation matters. |
| [Gallena et al., 2018](https://doi.org/10.1016/j.jvoice.2017.06.023) | Raising formants increases perceived femininity beyond F0. |
| [Chen et al., 2022](https://arxiv.org/abs/2102.07982) | Model trained on human ratings: correlation up to 0.63 (women) and 0.77 (men). |

### Why there is no machine learning model

No public model trained on **perceptual ratings** was found. The available models (audeering wav2vec2 age-gender, an ECAPA classifier trained on VoxCeleb) learn the labelled sex or gender of speakers. Presenting them as a measure of perception would be wrong. The weights and data of Chen et al. were not found in open access.

## Measurement chain

| Measure | Method |
|---|---|
| F0 | YIN ([de Cheveigné & Kawahara, 2002](https://doi.org/10.1121/1.1458024)) at 16 kHz, 42 ms window, 10 ms hop, with octave jump correction |
| Formants F1 to F4 | Burg LPC of order 10 over 50 ms; five analysis ceilings from 4500 to 6500 Hz, the most consistent one is kept for the voice |
| Resonance Φ | Φ = Σ wₙFₙ/(2n−1) / Σ wₙ, weights 0.089, 0.102, 0.121 and 0.669 ([Lammert & Narayanan, 2015](https://doi.org/10.1371/journal.pone.0132193), Table 2) |
| Vocal tract length | L = 35000 / (4Φ) cm. Acoustic length, not anatomical. Published error on human voices: about 1.3 cm |
| H1\*−H2\*, H1\*−A3\* | Harmonic amplitudes corrected for formants ([Iseli, Shue & Alwan, 2007](https://doi.org/10.1121/1.2697522)) |
| HNR, CPP | Autocorrelation (Boersma, 1993), cepstral peak prominence (Hillenbrand et al., 1994) |
| Melody | Standard deviation of F0 in semitones within 2 s blocks of voice |
| Voice activity | Level above an adaptive noise floor, plus periodicity |

**Vocal weight** is a percept with no agreed acoustic measure. The displayed index combines H1\*−A3\* (65%) and H1\*−H2\* (35%); these shares are a design choice. It depends on the microphone.

## Reference values

| Reference | Men's average | Women's average | Status |
|---|---|---|---|
| F0 | 125 Hz | 200 Hz | published (Titze, 1994, quoted in JSLHR 2022) |
| Φ | 506 Hz | 592.5 Hz | computed from the data of [Hillenbrand et al., 1995](https://doi.org/10.1121/1.411872), 45 men and 48 women (`npm run references`) |
| H1\*−A3\* | 13.8 dB | 23.4 dB | the 9.6 dB gap is published ([Hanson & Chuang, 1999](https://doi.org/10.1121/1.427116)), the absolute position is assumed |
| H1\*−H2\* | 0 dB | 3.1 dB | direction published, values assumed |
| Melody | 2 semitones | 4 semitones | design assumption |

These averages describe speakers, not listeners, and the two populations overlap.

## The score

1. Each cue gets a position: −1 at the men's average, +1 at the women's average, limited to ±2.2. F0 is placed on a logarithmic scale.
2. The positions are added according to their weights: pitch 40, resonance 38, vocal weight 14, melody 8.
3. The sum goes through a logistic function set so that −1 gives 15 and +1 gives 85.

The order of the weights follows Skuk & Schweinberger. Their exact values are a **design choice** informed by Chen et al., not a fit to ratings. They can be changed in the settings.

Without pitch or without resonance, no score is shown. Melody only counts after 3 s of voice. Breathiness is displayed but does not enter the score. Short windows use the median; the 10 s and session windows use the mean.

**Signal quality** combines voice duration, signal-to-noise ratio, clipping, formant tracking and very high F0. It tells whether the signal is sufficient, not whether the score is right. Below 35, no score is shown.

Categories (limits set by convention): 0–15, 15–30, 30–43, 43–57, 57–70, 70–85, 85–100.

## Checks performed

**Synthetic signals** (`npm test`): sines, synthetic vowels with known formants, noise, octave jumps, clipping, silence. On vowels built from Hillenbrand's averages, with F0 from 90 to 300 Hz, Φ is recovered within about 2.5%.

**Comparison with Praat** on five text-to-speech voices, median F0 in Hz:

| VoxShift | Praat |
|---|---|
| 126.2 | 126.4 |
| 175.6 | 175.3 |
| 86.4 | 86.3 |
| 100.6 | 100.7 |
| 164.7 | 165.2 |

Φ is close to Praat's results with ceilings of 5000 and 5500 Hz. For two female voices it is slightly higher: 600 versus 572–595 Hz, and 597 versus 580–590 Hz. VoxShift's HNR is about 3 to 7 dB higher than Praat's: the two are not interchangeable.

**Analysis delay** measured in the browser: 25 to 30 ms, not counting the sound card buffer.

## What has not been checked

- The score has not been compared with any listener ratings.
- The comparisons use synthetic voices, not a corpus of human voices or of trans speakers.
- The resonance references come from isolated vowels spoken by English speakers from Michigan and the surrounding region; other languages may differ.
- Articulation, including the timbre of "s" sounds, is not measured.

## Training targets

The ranges suggested for each goal are editable starting points, not clinical norms. The app's remarks come from the measurements and never encourage straining.
