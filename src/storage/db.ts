import type { Report } from '../audio/protocol';
import type { GoalId, Target } from '../perception/goals';

export interface SessionRecord {
  id: string;
  startedAt: number;
  kind: 'free' | 'exercise';
  exerciseId?: string;
  goal: GoalId;
  target: Target;
  report: Report;
  /** Share of scored time inside the target band, 0..1; NaN when nothing could be scored. */
  inTarget: number;
}

export interface RecordingMeta {
  id: string;
  name: string;
  createdAt: number;
  duration: number;
  rate: number;
  origin: 'microphone' | 'import';
  report: Report;
}
export interface RecordingRecord extends RecordingMeta { audio: Blob }

const NAME = 'voxshift';
let connection: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('sessions', { keyPath: 'id' });
      request.result.createObjectStore('recordings', { keyPath: 'id' });
      // Audio lives apart so that listing recordings does not load it.
      request.result.createObjectStore('audio');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { connection = null; reject(request.error); };
  });
  return connection;
}

async function run<T>(stores: string[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => IDBRequest<T> | void): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const request = work(tx);
    tx.oncomplete = () => resolve((request ? request.result : undefined) as T);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export const db = {
  sessions: () => run<SessionRecord[]>(['sessions'], 'readonly', (tx) => tx.objectStore('sessions').getAll())
    .then((all) => all.sort((a, b) => b.startedAt - a.startedAt)),
  saveSession: (s: SessionRecord) => run<void>(['sessions'], 'readwrite', (tx) => { tx.objectStore('sessions').put(s); }),
  deleteSession: (id: string) => run<void>(['sessions'], 'readwrite', (tx) => { tx.objectStore('sessions').delete(id); }),

  recordings: () => run<RecordingMeta[]>(['recordings'], 'readonly', (tx) => tx.objectStore('recordings').getAll())
    .then((all) => all.sort((a, b) => b.createdAt - a.createdAt)),
  saveRecording: ({ audio, ...meta }: RecordingRecord) => run<void>(['recordings', 'audio'], 'readwrite', (tx) => {
    tx.objectStore('recordings').put(meta);
    tx.objectStore('audio').put(audio, meta.id);
  }),
  updateRecording: (meta: RecordingMeta) => run<void>(['recordings'], 'readwrite', (tx) => { tx.objectStore('recordings').put(meta); }),
  deleteRecording: (id: string) => run<void>(['recordings', 'audio'], 'readwrite', (tx) => {
    tx.objectStore('recordings').delete(id);
    tx.objectStore('audio').delete(id);
  }),
  audio: (id: string) => run<Blob | undefined>(['audio'], 'readonly', (tx) => tx.objectStore('audio').get(id)),

  clear: () => run<void>(['sessions', 'recordings', 'audio'], 'readwrite', (tx) => {
    for (const s of ['sessions', 'recordings', 'audio']) tx.objectStore(s).clear();
  }),
};
