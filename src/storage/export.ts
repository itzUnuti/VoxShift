import { breathiness, vocalWeight } from '../perception/model';
import type { Report } from '../audio/protocol';
import type { RecordingMeta, SessionRecord } from './db';

type Cell = string | number | undefined;

export function csvOf(rows: Record<string, Cell>[]): string {
  if (!rows.length) return '';
  const keys = Object.keys(rows[0]);
  const cell = (v: Cell) => {
    if (v === undefined || (typeof v === 'number' && !Number.isFinite(v))) return '';
    const s = String(v);
    return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return [keys.join(','), ...rows.map((r) => keys.map((k) => cell(r[k])).join(','))].join('\r\n') + '\r\n';
}

const round = (x: number, digits = 2) => (Number.isFinite(x) ? Number(x.toFixed(digits)) : NaN);

/** One flat row per take, with units in the column names. */
function summary(report: Report): Record<string, Cell> {
  const a = report.aggregate;
  return {
    duration_s: round(a.duration), voiced_s: round(a.voicedSeconds),
    perception_estimate_0_100: round(report.estimate.score, 1), signal_confidence_0_100: round(report.estimate.confidence, 1),
    f0_median_hz: round(a.f0), f0_mean_hz: round(a.f0Mean), f0_min_hz: round(a.f0Min), f0_max_hz: round(a.f0Max),
    f0_range_p5_p95_st: round(a.rangeSt), f0_sd_st: round(a.f0SdSt), melody_sd_2s_st: round(a.melodySt), final_slope_st_per_s: round(a.finalSlope), steadiness_cents: round(a.steadinessCents),
    f1_hz: round(a.f1, 0), f2_hz: round(a.f2, 0), f3_hz: round(a.f3, 0), f4_hz: round(a.f4, 0),
    formant_scale_hz: round(a.phi, 1), vtl_cm: round(a.vtl),
    weight_index_0_100: round(vocalWeight(a), 1), h1h2_corrected_db: round(a.h1h2), h1a3_corrected_db: round(a.h1a3), tilt_db_per_octave: round(a.tilt),
    centroid_hz: round(a.centroid, 0), hnr_db: round(a.hnr), cpp_db: round(a.cpp), breathiness_index_0_100: round(breathiness(a), 1),
    level_dbfs: round(a.level), snr_db: round(a.snr), clipped_share: round(a.clipRatio, 4),
    regularity_f0_st: round(report.regularity.f0St), regularity_formant_scale_hz: round(report.regularity.phiHz),
  };
}

const iso = (ms: number) => new Date(ms).toISOString();

export const sessionsCsv = (sessions: SessionRecord[]) => csvOf(sessions.map((s) => ({
  id: s.id, started_at: iso(s.startedAt), kind: s.kind, exercise: s.exerciseId ?? '', goal: s.goal,
  time_in_target: round(s.inTarget, 3), ...summary(s.report),
})));

export const recordingsCsv = (recordings: RecordingMeta[]) => csvOf(recordings.map((r) => ({
  id: r.id, name: r.name, created_at: iso(r.createdAt), origin: r.origin, ...summary(r.report),
})));

export const seriesCsv = ({ series: s }: Report) => csvOf(s.t.map((t, i) => ({
  time_s: t, f0_hz: round(s.f0[i]), formant_scale_hz: round(s.phi[i], 1), perception_estimate_0_100: round(s.score[i], 1),
  weight_index_0_100: round(s.weight[i], 1), level_dbfs: round(s.level[i], 1),
})));

/** NaN becomes null in JSON, which reads as "not measured". */
export const toJson = (data: unknown) =>
  JSON.stringify({ application: 'VoxShift', exportedAt: new Date().toISOString(), note: 'The perception estimate is an experimental heuristic, not a probability.', data }, null, 2);

export function download(name: string, content: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const fileStamp = (ms: number) => iso(ms).slice(0, 16).replace(/[T:]/g, '-');
