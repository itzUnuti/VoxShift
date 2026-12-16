import { db, type RecordingMeta, type SessionRecord } from '../storage/db';
import { createStore, useStore } from './store';

/** In-memory mirror of what IndexedDB holds. */
const library = createStore({ sessions: [] as SessionRecord[], recordings: [] as RecordingMeta[], ready: false, error: '' });
export const useLibrary = () => useStore(library);

export async function refreshLibrary() {
  try {
    const [sessions, recordings] = await Promise.all([db.sessions(), db.recordings()]);
    library.set({ sessions, recordings, ready: true, error: '' });
  } catch (e) {
    library.set({ ready: true, error: e instanceof Error ? e.message : String(e) });
  }
}
