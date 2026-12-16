import type { Aggregate } from '../dsp/aggregate';
import type { AnalyzerOptions, Frame } from '../dsp/analyzer';
import type { CueWeights, Estimate } from '../perception/model';

export interface WindowResult { aggregate: Aggregate; estimate: Estimate }

/** Time series kept for a session or a file, one point every `SERIES_STEP` seconds. NaN marks gaps. */
export interface Series {
  t: number[]; f0: number[]; phi: number[]; score: number[]; weight: number[]; level: number[];
}
export const SERIES_STEP = 0.2;

export interface Report extends WindowResult {
  series: Series;
  /** Regularity between successive 5 s blocks of speech. */
  regularity: Regularity;
}

/** SD of block medians. NaN with fewer than three usable blocks. */
export interface Regularity { blocks: number; f0St: number; phiHz: number; weight: number; score: number }

type Options = Pick<AnalyzerOptions, 'minHz' | 'maxHz' | 'vadMarginDb'>;

export type ToWorker =
  | { type: 'start'; rate: number; port: MessagePort; options: Options; weights: CueWeights }
  | { type: 'weights'; weights: CueWeights }
  | { type: 'record'; on: boolean }
  | { type: 'stop' }
  | { type: 'file'; samples: Float32Array; rate: number; options: Options; weights: CueWeights };

export type FromWorker =
  | { type: 'frames'; frames: Frame[]; columns: Uint8Array[]; scope: Float32Array; instant: WindowResult; time: number }
  | { type: 'windows'; short: WindowResult; medium: WindowResult; previous: Aggregate; session: WindowResult }
  | { type: 'recording'; samples: Float32Array; rate: number; report: Report }
  | { type: 'report'; report: Report }
  | { type: 'progress'; done: number };
