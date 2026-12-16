import { createStore, useStore } from './store';

export type View = 'live' | 'training' | 'recordings' | 'progress' | 'science';

export const ui = createStore({
  view: 'live' as View,
  /** True while an exercise owns the microphone. */
  exercising: false,
  notice: '' as string,
});
export const useUi = () => useStore(ui);

let timer = 0;
export function notify(text: string) {
  clearTimeout(timer);
  ui.set({ notice: text });
  timer = window.setTimeout(() => ui.set({ notice: '' }), 5000);
}
