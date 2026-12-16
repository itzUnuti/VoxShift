import { analyzeFile, decodeFile, engine, type Take } from '../audio/engine';
import type { Report } from '../audio/protocol';
import { encodeWav } from '../audio/wav';
import { inBand, targetOf, type Band } from '../perception/goals';
import { db, type RecordingMeta, type SessionRecord } from '../storage/db';
import { refreshLibrary } from './library';
import { settings } from './settings';

/** A session shorter than this is a microphone check, not practice. */
const MIN_VOICED_SECONDS = 3;

export function timeInTarget(report: Report, band: Band): number {
  const scored = report.series.score.filter(Number.isFinite);
  return scored.length ? scored.filter((x) => inBand(x, band)).length / scored.length : NaN;
}

function sessionOf(report: Report, startedAt: number, exerciseId?: string): SessionRecord {
  const { goal, custom } = settings.get();
  const target = targetOf(goal, custom);
  return {
    id: crypto.randomUUID(), startedAt, goal, target, report, exerciseId,
    kind: exerciseId ? 'exercise' : 'free', inTarget: timeInTarget(report, target.score),
  };
}

/** Stops listening; keeps the session when it holds enough speech. Returns whether it was saved. */
export async function stopListening(save = true): Promise<boolean> {
  const take = await engine.stopRecording();
  if (take) await saveTake(take);
  const startedAt = engine.startedAt;
  const report = await engine.stop();
  if (!save || !report || report.aggregate.voicedSeconds < MIN_VOICED_SECONDS) return false;
  await db.saveSession(sessionOf(report, startedAt));
  await refreshLibrary();
  return true;
}

export async function saveTake({ samples, rate, report }: Take, name?: string): Promise<RecordingMeta> {
  const now = Date.now();
  const meta: RecordingMeta = {
    id: crypto.randomUUID(), createdAt: now, duration: samples.length / rate, rate, origin: 'microphone', report,
    name: name ?? new Date(now).toLocaleString(settings.get().lang, { dateStyle: 'medium', timeStyle: 'short' }),
  };
  await db.saveRecording({ ...meta, audio: new Blob([encodeWav(samples, rate)], { type: 'audio/wav' }) });
  await refreshLibrary();
  return meta;
}

export async function saveExercise(report: Report, exerciseId: string, startedAt: number) {
  const record = sessionOf(report, startedAt, exerciseId);
  await db.saveSession(record);
  await refreshLibrary();
  return record;
}

export async function importFile(file: File, onProgress: (done: number) => void): Promise<RecordingMeta> {
  const { samples, rate } = await decodeFile(file);
  const report = await analyzeFile(samples, rate, onProgress);
  const meta: RecordingMeta = {
    id: crypto.randomUUID(), name: file.name.replace(/\.[^.]+$/, ''), createdAt: Date.now(),
    duration: samples.length / rate, rate, origin: 'import', report,
  };
  await db.saveRecording({ ...meta, audio: new Blob([encodeWav(samples, rate)], { type: 'audio/wav' }) });
  await refreshLibrary();
  return meta;
}
