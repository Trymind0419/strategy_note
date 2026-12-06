import type { Arrow, Point } from '@jn/shared';

/** Real pitch size (m). Coordinates 0–100 are scaled to this for drawing */
export const PITCH_W = 105;
export const PITCH_H = 68;
const MARGIN = 3;

export const toSvg = (p: Point) => ({ x: (p.x / 100) * PITCH_W, y: (p.y / 100) * PITCH_H });
export const fromSvg = (x: number, y: number): Point => ({ x: (x / PITCH_W) * 100, y: (y / PITCH_H) * 100 });
export const sx = (v: number) => (v / 100) * PITCH_W;
export const sy = (v: number) => (v / 100) * PITCH_H;

/**
 * Screen orientation: landscape (we attack → right) / portrait (we attack → up).
 * Portrait draws all content rotated by -90°. Stored coordinates do not change.
 */
export type Orientation = 'horizontal' | 'vertical';

export function viewBoxFor(view: 'full' | 'half', orientation: Orientation = 'horizontal'): string {
  const x0 = view === 'half' ? PITCH_W / 2 - MARGIN : -MARGIN;
  const w = view === 'half' ? PITCH_W / 2 + MARGIN * 2 : PITCH_W + MARGIN * 2;
  const h = PITCH_H + MARGIN * 2;
  if (orientation === 'vertical') {
    // rotate(-90): (x, y) → (y, -x)
    return `${-MARGIN} ${-(x0 + w)} ${h} ${w}`;
  }
  return `${x0} ${-MARGIN} ${w} ${h}`;
}

/** Screen coords (clientX/Y) → board coords (0–100), relative to the rotated content group */
export function clientToBoard(svg: SVGSVGElement, clientX: number, clientY: number): Point {
  const root = svg.querySelector<SVGGElement>('g[data-board-root]') ?? svg;
  const ctm = root.getScreenCTM();
  if (!ctm) return { x: 0, y: 0 };
  const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
  return fromSvg(pt.x, pt.y);
}

/** Control point of the arrow curve (SVG coords) */
function controlPoint(a: { x: number; y: number }, b: { x: number; y: number }, curve: number) {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  // Vector perpendicular to the direction of travel
  const nx = -dy / len;
  const ny = dx / len;
  return { x: mx + nx * curve * len * 0.5, y: my + ny * curve * len * 0.5 };
}

function bezier(a: { x: number; y: number }, c: { x: number; y: number }, b: { x: number; y: number }, t: number) {
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
}

/** Arrow path. Dribbles are drawn as a wavy line */
export function arrowPath(arrow: Pick<Arrow, 'kind' | 'from' | 'to' | 'curve'>): string {
  const a = toSvg(arrow.from);
  const b = toSvg(arrow.to);
  const c = controlPoint(a, b, arrow.curve);
  if (arrow.kind !== 'dribble') {
    return arrow.curve === 0 ? `M${a.x},${a.y} L${b.x},${b.y}` : `M${a.x},${a.y} Q${c.x},${c.y} ${b.x},${b.y}`;
  }
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const waves = Math.max(2, Math.round(len / 2.2));
  const steps = waves * 8;
  const amp = 0.55;
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = bezier(a, c, b, t);
    // Wiggle perpendicular to the tangent (last 10% stays straight so the arrowhead looks right)
    const t2 = Math.min(1, t + 0.01);
    const q = bezier(a, c, b, t2);
    const tx = q.x - p.x;
    const ty = q.y - p.y;
    const tl = Math.hypot(tx, ty) || 1;
    const w = t > 0.9 ? 0 : Math.sin(t * waves * Math.PI * 2) * amp;
    pts.push(`${(p.x + (-ty / tl) * w).toFixed(2)},${(p.y + (tx / tl) * w).toFixed(2)}`);
  }
  return `M${pts.join(' L')}`;
}
