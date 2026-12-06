import { DIAGRAM_LIMITS, type Arrow, type Diagram, type DiagramObject, type Frame, type Point, type TextBox, type Zone } from './schema';

/**
 * Tactic board edit operations — all pure functions (return a new Diagram)
 * The editor changes state only through these, which keeps undo simple.
 */

export function emptyDiagram(view: 'full' | 'half' = 'full'): Diagram {
  return {
    schemaVersion: 1,
    pitch: { type: 'full11', view },
    objects: [],
    frames: [newFrame('f1', {})],
  };
}

export function newFrame(id: string, positions: Record<string, Point>): Frame {
  return {
    id,
    caption: '',
    durationMs: DIAGRAM_LIMITS.durationMs.default,
    positions,
    hidden: [],
    arrows: [],
    zones: [],
    texts: [],
  };
}

/** A new id that does not clash with existing ids */
export function nextId(d: Diagram, prefix: string): string {
  const used = new Set<string>();
  for (const o of d.objects) used.add(o.id);
  for (const f of d.frames) {
    used.add(f.id);
    for (const a of f.arrows) used.add(a.id);
    for (const z of f.zones) used.add(z.id);
    for (const t of f.texts) used.add(t.id);
  }
  let n = 1;
  while (used.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

export function clampPoint(p: Point): Point {
  const c = (v: number) => Math.round(Math.min(DIAGRAM_LIMITS.coord.max, Math.max(DIAGRAM_LIMITS.coord.min, v)) * 10) / 10;
  return { x: c(p.x), y: c(p.y) };
}

/** Omit id from each member of the union */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type NewObject = DistributiveOmit<DiagramObject, 'id'> & { id?: string };

export type AddObjectResult = { ok: true; diagram: Diagram; id: string } | { ok: false; reason: string };

/** Add an object — placed at the same position in every frame */
export function addObject(d: Diagram, obj: NewObject, at: Point): AddObjectResult {
  const counts = countObjects(d);
  if (obj.type === 'player') {
    const team = obj.team;
    if (counts[team] >= DIAGRAM_LIMITS.playersPerTeam) return { ok: false, reason: `${team === 'us' ? 'Our team' : 'The opponent'} can have at most ${DIAGRAM_LIMITS.playersPerTeam} players` };
  } else if (obj.type === 'ball' && counts.ball >= DIAGRAM_LIMITS.balls) {
    return { ok: false, reason: 'Only one ball is allowed' };
  } else if (obj.type === 'cone' && counts.cone >= DIAGRAM_LIMITS.cones) {
    return { ok: false, reason: `At most ${DIAGRAM_LIMITS.cones} cones` };
  }
  const prefix = obj.type === 'player' ? (obj.team === 'us' ? 'u' : 't') : obj.type === 'ball' ? 'ball' : 'c';
  const id = obj.id ?? nextId(d, prefix);
  const p = clampPoint(at);
  const full = { ...obj, id } as DiagramObject;
  return {
    ok: true,
    id,
    diagram: {
      ...d,
      objects: [...d.objects, full],
      frames: d.frames.map((f) => ({ ...f, positions: { ...f.positions, [id]: p } })),
    },
  };
}

export function countObjects(d: Diagram) {
  const c = { us: 0, them: 0, ball: 0, cone: 0 };
  for (const o of d.objects) {
    if (o.type === 'player') c[o.team]++;
    else c[o.type]++;
  }
  return c;
}

/** Remove an object from every frame and detach its arrows */
export function removeObject(d: Diagram, id: string): Diagram {
  return {
    ...d,
    objects: d.objects.filter((o) => o.id !== id),
    frames: d.frames.map((f) => {
      const { [id]: _removed, ...positions } = f.positions;
      return {
        ...f,
        positions,
        hidden: f.hidden.filter((h) => h !== id),
        arrows: f.arrows.map((a) => (a.attachTo === id ? { ...a, attachTo: null } : a)),
      };
    }),
  };
}

export function updateObject(d: Diagram, id: string, patch: Partial<DiagramObject>): Diagram {
  return {
    ...d,
    objects: d.objects.map((o) => (o.id === id ? ({ ...o, ...patch, id: o.id, type: o.type } as DiagramObject) : o)),
  };
}

/** Move an object in the current frame only; attached arrow starts move with it */
export function moveObject(d: Diagram, frameIndex: number, id: string, to: Point): Diagram {
  const p = clampPoint(to);
  return mapFrame(d, frameIndex, (f) => {
    const prev = f.positions[id];
    const dx = prev ? p.x - prev.x : 0;
    const dy = prev ? p.y - prev.y : 0;
    return {
      ...f,
      positions: { ...f.positions, [id]: p },
      arrows: f.arrows.map((a) => (a.attachTo === id ? { ...a, from: clampPoint({ x: a.from.x + dx, y: a.from.y + dy }) } : a)),
    };
  });
}

export function toggleHidden(d: Diagram, frameIndex: number, id: string): Diagram {
  return mapFrame(d, frameIndex, (f) => ({
    ...f,
    hidden: f.hidden.includes(id) ? f.hidden.filter((h) => h !== id) : [...f.hidden, id],
  }));
}

export function mapFrame(d: Diagram, frameIndex: number, fn: (f: Frame) => Frame): Diagram {
  return { ...d, frames: d.frames.map((f, i) => (i === frameIndex ? fn(f) : f)) };
}

export function updateFrame(d: Diagram, frameIndex: number, patch: Partial<Pick<Frame, 'caption' | 'durationMs'>>): Diagram {
  return mapFrame(d, frameIndex, (f) => ({ ...f, ...patch }));
}

export type AddFrameResult = { ok: true; diagram: Diagram; index: number } | { ok: false; reason: string };

/**
 * Add next step: duplicate frame frameIndex and insert it right after.
 * With followArrows=true, objects in the copy move to their arrow ends ("move along arrows").
 * The new frame starts with no arrows or texts; zones are kept.
 */
export function addFrameAfter(d: Diagram, frameIndex: number, followArrows = false): AddFrameResult {
  if (d.frames.length >= DIAGRAM_LIMITS.frames.max) return { ok: false, reason: `At most ${DIAGRAM_LIMITS.frames.max} steps` };
  const src = d.frames[frameIndex];
  if (!src) return { ok: false, reason: 'Frame not found' };
  const positions = followArrows ? positionsAfterArrows(d, src) : { ...src.positions };
  const id = nextId(d, 'f');
  // Zone ids only need to be unique within a frame, so copy them as is
  const frame: Frame = {
    ...newFrame(id, positions),
    hidden: [...src.hidden],
    zones: src.zones.map((z) => ({ ...z })),
    durationMs: src.durationMs,
  };
  const frames = [...d.frames];
  frames.splice(frameIndex + 1, 0, frame);
  return { ok: true, diagram: { ...d, frames }, index: frameIndex + 1 };
}

const BALL_NEAR = 4;

/** Positions after moving along arrows */
export function positionsAfterArrows(d: Diagram, f: Frame): Record<string, Point> {
  const pos: Record<string, Point> = { ...f.positions };
  const ball = d.objects.find((o) => o.type === 'ball');
  const ballPos = ball ? f.positions[ball.id] : undefined;
  let ballTarget: Point | undefined;

  for (const a of f.arrows) {
    if ((a.kind === 'run' || a.kind === 'dribble') && a.attachTo && a.attachTo !== ball?.id) {
      const before = f.positions[a.attachTo];
      pos[a.attachTo] = clampPoint(a.to);
      // If the dribbler has the ball, the ball moves too (keeping its offset)
      if (a.kind === 'dribble' && ball && ballPos && before && dist(before, ballPos) <= BALL_NEAR && !ballTarget) {
        ballTarget = clampPoint({ x: a.to.x + (ballPos.x - before.x), y: a.to.y + (ballPos.y - before.y) });
      }
    }
  }
  // Pass/shot/cross: the ball goes to the end of the last ball arrow
  for (const a of f.arrows) {
    if (a.kind === 'pass' || a.kind === 'shot' || a.kind === 'cross') ballTarget = clampPoint(a.to);
  }
  if (ball && ballTarget) pos[ball.id] = ballTarget;
  return pos;
}

function dist(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function removeFrame(d: Diagram, frameIndex: number): Diagram {
  if (d.frames.length <= DIAGRAM_LIMITS.frames.min) return d;
  return { ...d, frames: d.frames.filter((_, i) => i !== frameIndex) };
}

export function moveFrame(d: Diagram, from: number, to: number): Diagram {
  if (from === to || from < 0 || to < 0 || from >= d.frames.length || to >= d.frames.length) return d;
  const frames = [...d.frames];
  const [f] = frames.splice(from, 1);
  frames.splice(to, 0, f!);
  return { ...d, frames };
}

export type OverlayKind = 'arrows' | 'zones' | 'texts';

export function addArrow(d: Diagram, frameIndex: number, arrow: Omit<Arrow, 'id'>): Diagram | string {
  const f = d.frames[frameIndex];
  if (!f) return 'Frame not found';
  if (f.arrows.length >= DIAGRAM_LIMITS.arrowsPerFrame) return `At most ${DIAGRAM_LIMITS.arrowsPerFrame} arrows per step`;
  const id = nextId(d, 'a');
  return mapFrame(d, frameIndex, (fr) => ({ ...fr, arrows: [...fr.arrows, { ...arrow, id, from: clampPoint(arrow.from), to: clampPoint(arrow.to) }] }));
}

export function addZone(d: Diagram, frameIndex: number, zone: Omit<Zone, 'id'>): Diagram | string {
  const f = d.frames[frameIndex];
  if (!f) return 'Frame not found';
  if (f.zones.length >= DIAGRAM_LIMITS.zonesPerFrame) return `At most ${DIAGRAM_LIMITS.zonesPerFrame} zones per step`;
  const id = nextId(d, 'z');
  return mapFrame(d, frameIndex, (fr) => ({ ...fr, zones: [...fr.zones, { ...zone, id }] }));
}

export function addText(d: Diagram, frameIndex: number, text: Omit<TextBox, 'id'>): Diagram | string {
  const f = d.frames[frameIndex];
  if (!f) return 'Frame not found';
  if (f.texts.length >= DIAGRAM_LIMITS.textsPerFrame) return `At most ${DIAGRAM_LIMITS.textsPerFrame} text boxes per step`;
  const id = nextId(d, 'x');
  return mapFrame(d, frameIndex, (fr) => ({ ...fr, texts: [...fr.texts, { ...text, id }] }));
}

export function removeOverlay(d: Diagram, frameIndex: number, kind: OverlayKind, id: string): Diagram {
  return mapFrame(d, frameIndex, (f) => ({ ...f, [kind]: (f[kind] as { id: string }[]).filter((x) => x.id !== id) }));
}

export function updateOverlay<K extends OverlayKind>(
  d: Diagram,
  frameIndex: number,
  kind: K,
  id: string,
  patch: Partial<Frame[K][number]>,
): Diagram {
  return mapFrame(d, frameIndex, (f) => ({
    ...f,
    [kind]: (f[kind] as { id: string }[]).map((x) => (x.id === id ? { ...x, ...patch, id } : x)),
  }));
}
