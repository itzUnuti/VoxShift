// Runs on the audio thread: mixes the input to mono and ships batches to the analysis worker.
const BATCH = 512;

class CaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.batch = new Float32Array(BATCH);
    this.fill = 0;
    this.out = null;
    this.port.onmessage = (e) => { this.out = e.data.port; };
  }

  process(inputs) {
    const channels = inputs[0];
    if (!channels.length) return true;
    const n = channels[0].length;
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (const c of channels) s += c[i];
      this.batch[this.fill++] = s / channels.length;
      if (this.fill === BATCH) {
        const samples = this.batch;
        this.out?.postMessage({ samples, time: currentTime + (i + 1) / sampleRate }, [samples.buffer]);
        this.batch = new Float32Array(BATCH);
        this.fill = 0;
      }
    }
    return true;
  }
}

registerProcessor('voxshift-capture', CaptureProcessor);
