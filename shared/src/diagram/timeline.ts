import type { Diagram, Frame, Point } from './schema';

/**
 * Playback timeline
 *
 * Frame i lasts frames[i].durationMs
 *  - first HOLD_RATIO: hold on frame i (arrows shown)
 *  - the rest: move from frame i to i+1 (ease-in-out, arrows fade out)
 * The last frame only holds.
 */
export const HOLD_RATIO = 0.4;

export function easeInOut(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpPoint(a: Point, b: Point, t: number): Point {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
}

export function totalDuration(d: Diagram): number {
  return d.frames.reduce((s, f) => s + f.durationMs, 0);
}

export function frameStartTime(d: Diagram, index: number): number {
  let t = 0;
  for (let i = 0; i < index && i < d.frames.length; i++) t += d.frames[i]!.durationMs;
  return t;
}

export interface PlaybackState {
  frameIndex: number;
  phase: 'hold' | 'move';
  /** Move progress before easing (0-1). 0 while holding */
  moveProgress: number;
  positions: Record<string, Point>;
  /** Object opacity (hidden objects fade) */
  opacity: Record<string, number>;
  /** Opacity of the current frame's arrows, zones and texts */
  overlayOpacity: number;
}

function objectOpacity(frame: Frame, oid: string): number {
  return frame.hidden.includes(oid) ? 0 : 1;
}

/** State paused on a given frame */
export function stateAtFrame(d: Diagram, index: number): PlaybackState {
  const i = Math.min(Math.max(0, index), d.frames.length - 1);
  const f = d.frames[i]!;
  const opacity: Record<string, number> = {};
  for (const o of d.objects) opacity[o.id] = objectOpacity(f, o.id);
  return { frameIndex: i, phase: 'hold', moveProgress: 0, positions: { ...f.positions }, opacity, overlayOpacity: 1 };
}

/** State at playback time (ms) */
export function stateAt(d: Diagram, timeMs: number): PlaybackState {
  const total = totalDuration(d);
  const t = Math.min(Math.max(0, timeMs), total);
  let start = 0;
  for (let i = 0; i < d.frames.length; i++) {
    const f = d.frames[i]!;
    const end = start + f.durationMs;
    const isLast = i === d.frames.length - 1;
    if (t < end || isLast) {
      const local = (t - start) / f.durationMs;
      if (isLast || local <= HOLD_RATIO) return stateAtFrame(d, i);
      const next = d.frames[i + 1]!;
      const moveProgress = (local - HOLD_RATIO) / (1 - HOLD_RATIO);
      const e = easeInOut(moveProgress);
      const positions: Record<string, Point> = {};
      const opacity: Record<string, number> = {};
      for (const o of d.objects) {
        const a = f.positions[o.id];
        const b = next.positions[o.id];
        if (a && b) positions[o.id] = lerpPoint(a, b, e);
        else if (a) positions[o.id] = a;
        opacity[o.id] = lerp(objectOpacity(f, o.id), objectOpacity(next, o.id), e);
      }
      // Arrows and zones fade out during the first half of the move
      const overlayOpacity = Math.max(0, 1 - moveProgress * 2);
      return { frameIndex: i, phase: 'move', moveProgress, positions, opacity, overlayOpacity };
    }
    start = end;
  }
  return stateAtFrame(d, 0);
}
