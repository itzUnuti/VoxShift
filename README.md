# VoxShift

**See your voice change while you speak.**

VoxShift is a free voice training app for feminization, masculinization, androgyny, or any target you choose. Talk into your microphone and it shows, live, how your pitch, resonance and vocal weight combine, and where your voice may land between masculine and feminine.

Everything stays on your computer. No account, no upload, no tracking.

**[Try it online](https://itzunuti.github.io/VoxShift/)**, nothing to install. Use Chrome or Edge, click **Listen** and allow the microphone. Your voice is analysed in your browser and is never sent to the website.

![The live view, with the perception gauge on top and pitch, resonance, spectrogram and formants below](docs/images/live.png)

## Install

The [online version](https://itzunuti.github.io/VoxShift/) does everything. Install VoxShift if you prefer to run it yourself or use it offline.

1. Install [Node.js](https://nodejs.org) (the LTS version).
2. [Download VoxShift](https://github.com/itzUnuti/VoxShift/archive/refs/heads/main.zip) and unzip it.
3. Open a terminal in the unzipped folder and run:

   ```
   npm install
   npm run dev
   ```

4. Open the address it shows, usually http://localhost:5173, in Chrome or Edge.
5. Click **Listen** and allow the microphone.

Next time, you only need `npm run dev`. To quit, close the terminal.

**Never used a terminal? Follow the steps above, or ask your favorite AI to explain.** You can paste this:

```
I want to install VoxShift on my computer: https://github.com/itzUnuti/VoxShift. 
I have never used a terminal. Walk me through it one step at a time, and ask which system I use first.
```

## What you can do

### Watch your voice live

Pick a goal and speak. The gauge moves as you talk, and short remarks tell you what is working and what you could try next. You also see what drives the result, so you know whether to work on pitch, resonance or something else.

Want less on screen? The compact view keeps only the essentials. You can also hide the results and simply talk.

![The compact view, with a large gauge and four measurements](docs/images/compact.png)

### Practice with guided exercises

Vowels, glides, everyday sentences and short texts in English and French, or free conversation. After each exercise, you see how it compares with last time.

![A training exercise, with sentences to read aloud under the gauge](docs/images/training.png)

### Compare two recordings

Record yourself or import a WAV, MP3 or M4A file, then switch between A and B while listening. You can also set a recording as your reference voice.

![Two recordings compared side by side](docs/images/compare.png)

### Follow your progress

Your sessions are charted day by day. You can export your results and recordings at any time.

*The screenshots show the real app analysing computer-generated voices.*

## Get good results

- **Keep the same setup.** Use the same microphone at the same distance, in a quiet room.
- **Prefer a wired or built-in microphone.** Bluetooth headsets often cut the high frequencies VoxShift needs.
- **Trust the 10 s average, not the instant value.** Resonance changes with every vowel.
- **Compare yourself with yourself.** Progress over weeks says more than one score.
- **Stay comfortable.** If your voice hurts, tires or gets hoarse, stop and rest.

## What the score means

The 0 to 100 score is an **experimental estimate** of how your voice may be heard. It combines pitch, resonance, vocal weight and melody, using published voice research.

It has not been tested with real listeners, and it is not a probability. It says nothing about your gender. People also listen to your words, your articulation and the context, which VoxShift does not measure. The reference voices are mostly North American English, so other languages may differ a little.

VoxShift does not replace a speech therapist or voice coach.

## Questions

**Where are my recordings?**
In your browser, on your computer. Clearing the browser's data for this site deletes them, so export what you want to keep.

**It does not hear me.**
Check that the browser is allowed to use the microphone, then choose the right one in **Settings**.

**There is no score.**
Speak for a few more seconds, a little closer to the microphone. VoxShift shows no score when the sound is too short or too noisy.

**Can I use it in French?**
Yes. Switch the language in **Settings**.

**How does it work?**
Open the **Method** page in the app, or read the [full scientific notes](docs/SCIENCE.md).
