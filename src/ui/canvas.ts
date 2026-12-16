import { useEffect, useRef } from 'react';
import { engineState, live } from '../audio/engine';

export type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;

export const INK = '#e9edf5', INK2 = '#a3adc0', INK3 = '#78849b', LINE = '#1c2433', BG = '#080b12', TARGET = '#00a888';
export const font = (px: number, weight = 400) => `${weight} ${px}px "Geist Variable", system-ui, sans-serif`;

/**
 * Canvas bound to its CSS size and pixel ratio. Redraws every display frame while listening;
 * otherwise only after a change, plus a second to let animations settle.
 */
export function useCanvas(draw: Draw) {
  const ref = useRef<HTMLCanvasElement>(null);
  const latest = useRef(draw);
  const until = useRef(0);
  latest.current = draw;
  // Any React render may have changed what is drawn.
  useEffect(() => { until.current = performance.now() + 1000; });

  useEffect(() => {
    const canvas = ref.current!;
    const c = canvas.getContext('2d')!;
    let raf = 0;
    const wake = () => { until.current = performance.now() + 1000; };
    const observer = new ResizeObserver(wake);
    observer.observe(canvas);
    canvas.addEventListener('pointermove', wake);
    canvas.addEventListener('pointerleave', wake);
    void document.fonts.ready.then(wake);
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (engineState.get().status !== 'running' && now > until.current) return;
      const w = canvas.clientWidth, h = canvas.clientHeight, dpr = devicePixelRatio || 1;
      if (!w || !h) return;
      const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
      if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);
      latest.current(c, w, h);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); observer.disconnect(); };
  }, []);
  return ref;
}

/** Pointer position inside a canvas, or null. */
export function usePointer(ref: React.RefObject<HTMLCanvasElement | null>) {
  const pos = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const el = ref.current!;
    const move = (e: PointerEvent) => { pos.current = { x: e.offsetX, y: e.offsetY }; };
    const leave = () => { pos.current = null; };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); };
  }, [ref]);
  return pos;
}

/** Stream time at this instant, extrapolated between worker messages so charts scroll evenly. */
export const streamNow = () =>
  live.time + (engineState.get().status === 'running' ? Math.min(0.06, (performance.now() - live.arrived) / 1000) : 0);

const channel = (hex: string, i: number) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
export function mixColor(a: string, b: string, t: number): string {
  return `#${[0, 1, 2].map((i) => Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * t).toString(16).padStart(2, '0')).join('')}`;
}
export function scoreColor(score: number, { low, mid, high }: { low: string; mid: string; high: string }): string {
  return score < 50 ? mixColor(low, mid, Math.max(0, score) / 50) : mixColor(mid, high, (Math.min(100, score) - 50) / 50);
}

export function tooltip(c: CanvasRenderingContext2D, w: number, x: number, y: number, text: string) {
  c.font = font(12, 500);
  const tw = c.measureText(text).width + 14;
  const left = x + tw + 10 > w ? x - tw - 8 : x + 8;
  const top = Math.max(2, y - 28);
  c.fillStyle = '#1c2433';
  c.beginPath();
  c.roundRect(left, top, tw, 22, 5);
  c.fill();
  c.fillStyle = INK;
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.fillText(text, left + 7, top + 11.5);
}
