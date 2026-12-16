import { aggregate } from '../dsp/aggregate';
import { Analyzer, type Frame } from '../dsp/analyzer';
import { DEFAULT_WEIGHTS, estimate, type CueWeights, type WindowKind } from '../perception/model';
import type { FromWorker, ToWorker, WindowResult } from './protocol';
import { Reporter } from './reporter';

const post = (message: FromWorker, transfer: Transferable[] = []) => self.postMessage(message, { transfer });

const SCOPE_SAMPLES = 2048;
let weights: CueWeights = DEFAULT_WEIGHTS;
let live: LiveSession | null = null;

class LiveSession {
  private readonly analyzer: Analyzer;
  private columns: Uint8Array[] = [];
  private history: Frame[] = [];
  private sinceWindows = 0;
  private readonly scope = new Float32Array(SCOPE_SAMPLES);
  private readonly session = new Reporter(weights);
  private take: { chunks: Float32Array[]; reporter: Reporter } | null = null;

  constructor(private readonly rate: number, private readonly port: MessagePort, options: object) {
    this.analyzer = new Analyzer(rate, { ...options, onSpectrum: (c) => this.columns.push(c) });
    port.onmessage = (e: MessageEvent<{ samples: Float32Array; time: number }>) => this.feed(e.data.samples, e.data.time);
  }

  setWeights() {
    this.session.setWeights(weights);
    this.take?.reporter.setWeights(weights);
  }

  private feed(samples: Float32Array, time: number) {
    this.take?.chunks.push(samples);
    this.scope.copyWithin(0, samples.length);
    this.scope.set(samples, SCOPE_SAMPLES - samples.length);
    const frames = this.analyzer.process(samples);
    if (!frames.length) return;
    for (const f of frames) {
      this.history.push(f);
      this.session.add(f);
      this.take?.reporter.add(f);
    }
    const now = frames[frames.length - 1].t;
    let drop = 0;
    while (this.history[drop].t < now - 20) drop++;
    if (drop > 100) this.history.splice(0, drop);

    const columns = this.columns;
    this.columns = [];
    const scope = this.scope.slice();
    post({ type: 'frames', frames, columns, scope, instant: this.window(now, 0.15, 0, 'instant'), time },
      [scope.buffer, ...columns.map((c) => c.buffer)]);

    this.sinceWindows += frames.length;
    if (this.sinceWindows >= 10) {
      this.sinceWindows = 0;
      const total = this.session.total.result();
      post({
        type: 'windows',
        short: this.window(now, 2, 0, 'short'),
        medium: this.window(now, 10, 0, 'medium'),
        previous: this.window(now, 10, 10, 'medium').aggregate,
        session: { aggregate: total, estimate: estimate(total, 'session', weights) },
      });
    }
  }

  private window(now: number, seconds: number, ago: number, kind: WindowKind): WindowResult {
    const frames: Frame[] = [];
    for (let i = this.history.length - 1; i >= 0; i--) {
      const age = now - this.history[i].t - ago;
      if (age >= seconds) break;
      if (age >= 0) frames.push(this.history[i]);
    }
    const a = aggregate(frames.reverse());
    return { aggregate: a, estimate: estimate(a, kind, weights) };
  }

  record(on: boolean) {
    if (on) {
      this.take = { chunks: [], reporter: new Reporter(weights) };
      return;
    }
    if (!this.take) return;
    const { chunks, reporter } = this.take;
    this.take = null;
    const samples = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
    let at = 0;
    for (const c of chunks) { samples.set(c, at); at += c.length; }
    post({ type: 'recording', samples, rate: this.rate, report: reporter.report() }, [samples.buffer]);
  }

  stop() {
    this.port.close();
    this.record(false);
    post({ type: 'report', report: this.session.report() });
  }
}

self.onmessage = ({ data }: MessageEvent<ToWorker>) => {
  switch (data.type) {
    case 'start':
      weights = data.weights;
      live = new LiveSession(data.rate, data.port, data.options);
      break;
    case 'weights':
      weights = data.weights;
      live?.setWeights();
      break;
    case 'record':
      live?.record(data.on);
      break;
    case 'stop':
      live?.stop();
      live = null;
      break;
    case 'file': {
      const analyzer = new Analyzer(data.rate, data.options);
      const reporter = new Reporter(data.weights);
      const step = data.rate * 2;
      for (let i = 0; i < data.samples.length; i += step) {
        for (const f of analyzer.process(data.samples.subarray(i, i + step))) reporter.add(f);
        post({ type: 'progress', done: Math.min(1, (i + step) / data.samples.length) });
      }
      post({ type: 'report', report: reporter.report() });
    }
  }
};
