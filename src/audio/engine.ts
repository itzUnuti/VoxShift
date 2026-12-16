import { PITCH_DELAY_SECONDS, type Frame } from '../dsp/analyzer';
import { aggregate, type Aggregate } from '../dsp/aggregate';
import { estimate } from '../perception/model';
import { settings } from '../state/settings';
import { createStore, useStore } from '../state/store';
import workletUrl from './capture.worklet.js?url&no-inline';
import type { FromWorker, Report, ToWorker, WindowResult } from './protocol';

export type EngineError = 'denied' | 'noDevice' | 'busy' | 'unsupported' | 'lost' | 'unknown';

export interface Take { samples: Float32Array; rate: number; report: Report }

const nothing = aggregate([]);
const empty = (): WindowResult => ({ aggregate: nothing, estimate: estimate(nothing, 'instant') });

/** Text-rate state, updated about ten times per second. */
const initial = () => ({
  status: 'idle' as 'idle' | 'starting' | 'running',
  error: null as EngineError | null,
  detail: '',
  recordingSince: null as number | null,
  instant: empty(), short: empty(), medium: empty(), session: empty(),
  previous: nothing as Aggregate,
  level: -100,
  voiced: false,
  rate: 0,
  /** Measured capture-to-result delay, ms. Excludes the sound card's own input buffer. */
  latency: NaN,
  /** Processing options the browser actually applied. */
  applied: null as MediaTrackSettings | null,
  label: '',
});
export const engineState = createStore(initial());
export const useEngine = () => useStore(engineState);

const KEEP_SECONDS = 65;

/** Frame-rate data read directly by the canvases, outside React. */
export const live = {
  frames: [] as Frame[],
  scope: new Float32Array(2048) as Float32Array,
  instant: empty(),
  /** Stream time of the newest frame and when it arrived, to scroll smoothly between messages. */
  time: 0,
  arrived: 0,
  onColumns: new Set<(columns: Uint8Array[]) => void>(),
  onReset: new Set<() => void>(),
};

class Engine {
  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private worker: Worker | null = null;
  private takeResolver: ((t: Take) => void) | null = null;
  private reportResolver: ((r: Report) => void) | null = null;
  private latency = NaN;
  startedAt = 0;

  async start(): Promise<boolean> {
    if (engineState.get().status !== 'idle') return engineState.get().status === 'running';
    engineState.set({ ...initial(), status: 'starting' });
    live.frames = [];
    live.time = 0;
    live.instant = empty();
    for (const fn of live.onReset) fn();
    const s = settings.get();
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) throw new DOMException('', 'NotSupportedError');
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: s.deviceId ? { exact: s.deviceId } : undefined,
          channelCount: 1,
          autoGainControl: s.autoGainControl,
          echoCancellation: s.echoCancellation,
          noiseSuppression: s.noiseSuppression,
        },
      });
      const track = this.stream.getAudioTracks()[0];
      track.addEventListener('ended', () => { void this.stop('lost'); });

      this.context = new AudioContext({ sampleRate: s.sampleRate, latencyHint: 'interactive' });
      await this.context.resume();
      await this.context.audioWorklet.addModule(workletUrl);
      const node = new AudioWorkletNode(this.context, 'voxshift-capture', { numberOfInputs: 1, numberOfOutputs: 0 });
      this.context.createMediaStreamSource(this.stream).connect(node);

      const channel = new MessageChannel();
      node.port.postMessage({ port: channel.port1 }, [channel.port1]);
      this.worker = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<FromWorker>) => this.receive(e.data);
      this.worker.onerror = (e) => { void this.stop('unknown', e.message); };
      this.send({
        type: 'start', rate: this.context.sampleRate, port: channel.port2, weights: s.weights,
        options: { minHz: s.minHz, maxHz: s.maxHz, vadMarginDb: s.vadMarginDb },
      }, [channel.port2]);

      this.startedAt = Date.now();
      this.latency = NaN;
      engineState.set({ status: 'running', rate: this.context.sampleRate, applied: track.getSettings(), label: track.label });
      return true;
    } catch (e) {
      this.release();
      const name = e instanceof DOMException ? e.name : '';
      const error: EngineError =
        name === 'NotAllowedError' ? 'denied'
          : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'noDevice'
            : name === 'NotReadableError' ? 'busy'
              : name === 'NotSupportedError' ? 'unsupported' : 'unknown';
      engineState.set({ status: 'idle', error, detail: e instanceof Error ? e.message : '' });
      return false;
    }
  }

  /** Stops capture and returns the session report, or null if nothing was running. */
  async stop(error: EngineError | null = null, detail = ''): Promise<Report | null> {
    if (engineState.get().status !== 'running' || !this.worker) return null;
    for (const t of this.stream?.getTracks() ?? []) t.stop();
    engineState.set({ status: 'idle', error, detail, recordingSince: null, voiced: false, level: -100 });
    const report = error === 'unknown' ? null : await new Promise<Report | null>((resolve) => {
      this.reportResolver = resolve;
      setTimeout(() => resolve(null), 3000);
      this.send({ type: 'stop' });
    });
    this.release();
    return report;
  }

  startRecording() {
    if (engineState.get().status !== 'running') return;
    this.send({ type: 'record', on: true });
    engineState.set({ recordingSince: Date.now() });
  }

  stopRecording(): Promise<Take | null> {
    if (engineState.get().recordingSince === null) return Promise.resolve(null);
    engineState.set({ recordingSince: null });
    return new Promise((resolve) => {
      this.takeResolver = resolve;
      this.send({ type: 'record', on: false });
    });
  }

  updateWeights() {
    if (this.worker) this.send({ type: 'weights', weights: settings.get().weights });
  }

  private send(message: ToWorker, transfer: Transferable[] = []) { this.worker?.postMessage(message, transfer); }

  private release() {
    for (const t of this.stream?.getTracks() ?? []) t.stop();
    void this.context?.close();
    this.worker?.terminate();
    this.stream = this.context = this.worker = null;
  }

  private receive(m: FromWorker) {
    switch (m.type) {
      case 'frames': {
        live.frames.push(...m.frames);
        const last = m.frames[m.frames.length - 1];
        live.time = last.t;
        live.arrived = performance.now();
        live.scope = m.scope;
        live.instant = m.instant;
        if (live.frames[0].t < last.t - KEEP_SECONDS - 5) {
          live.frames.splice(0, live.frames.findIndex((f) => f.t >= last.t - KEEP_SECONDS));
        }
        for (const fn of live.onColumns) fn(m.columns);
        if (this.context) {
          const ms = (this.context.currentTime - m.time + PITCH_DELAY_SECONDS) * 1000;
          this.latency = Number.isFinite(this.latency) ? this.latency + 0.05 * (ms - this.latency) : ms;
        }
        break;
      }
      case 'windows': {
        const last = live.frames[live.frames.length - 1];
        if (engineState.get().status !== 'running') break;
        engineState.set({
          instant: live.instant, short: m.short, medium: m.medium, previous: m.previous, session: m.session,
          level: last.level, voiced: last.voiced, latency: this.latency,
        });
        break;
      }
      case 'recording':
        this.takeResolver?.(m);
        this.takeResolver = null;
        break;
      case 'report':
        this.reportResolver?.(m.report);
        this.reportResolver = null;
    }
  }
}

export const engine = new Engine();

/** Analyses a decoded file in its own worker with the same code as the live path. */
export function analyzeFile(samples: Float32Array, rate: number, onProgress: (done: number) => void): Promise<Report> {
  const worker = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
  const s = settings.get();
  return new Promise<Report>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if (data.type === 'progress') onProgress(data.done);
      if (data.type === 'report') resolve(data.report);
    };
    worker.onerror = (e) => reject(new Error(e.message));
    worker.postMessage({
      type: 'file', samples, rate, weights: s.weights,
      options: { minHz: s.minHz, maxHz: s.maxHz, vadMarginDb: s.vadMarginDb },
    } satisfies ToWorker);
  }).finally(() => worker.terminate());
}

/** Decodes WAV, MP3, M4A and anything else the browser supports, to mono at 48 kHz. */
export async function decodeFile(file: Blob): Promise<{ samples: Float32Array; rate: number }> {
  const buffer = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await file.arrayBuffer());
  const samples = new Float32Array(buffer.length);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) samples[i] += data[i] / buffer.numberOfChannels;
  }
  return { samples, rate: buffer.sampleRate };
}
