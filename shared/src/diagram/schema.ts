import { z } from 'zod';

/** Tactic board limits */
export const DIAGRAM_LIMITS = {
  frames: { min: 1, max: 20 },
  playersPerTeam: 11,
  balls: 1,
  cones: 20,
  arrowsPerFrame: 30,
  zonesPerFrame: 10,
  textsPerFrame: 10,
  coord: { min: -5, max: 105 },
  captionMax: 200,
  durationMs: { min: 500, max: 5000, default: 1200 },
  labelMax: 3,
  nameMax: 14,
  textMax: 40,
  jsonBytesMax: 200 * 1024,
} as const;

export const ARROW_KINDS = ['pass', 'run', 'dribble', 'shot', 'cross'] as const;
export type ArrowKind = (typeof ARROW_KINDS)[number];

const id = z.string().min(1).max(40);
const coord = z.number().finite().min(DIAGRAM_LIMITS.coord.min).max(DIAGRAM_LIMITS.coord.max);
const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

export const pointSchema = z.object({ x: coord, y: coord });

export const playerObjectSchema = z.object({
  id,
  type: z.literal('player'),
  team: z.enum(['us', 'them']),
  label: z.string().trim().min(1).max(DIAGRAM_LIMITS.labelMax),
  name: z.string().trim().max(DIAGRAM_LIMITS.nameMax).default(''),
  isGK: z.boolean().default(false),
  memberId: z.number().int().positive().nullable().default(null),
});

export const ballObjectSchema = z.object({ id, type: z.literal('ball') });
export const coneObjectSchema = z.object({ id, type: z.literal('cone') });

export const diagramObjectSchema = z.discriminatedUnion('type', [
  playerObjectSchema,
  ballObjectSchema,
  coneObjectSchema,
]);

export const arrowSchema = z.object({
  id,
  kind: z.enum(ARROW_KINDS),
  from: pointSchema,
  to: pointSchema,
  /** -1 to 1. 0 is straight; the sign sets the bend direction */
  curve: z.number().min(-1).max(1).default(0),
  /** Object the arrow is attached to (used by "move along arrows") */
  attachTo: id.nullable().default(null),
});

/** Zone: x, y is the center */
export const zoneSchema = z.object({
  id,
  shape: z.enum(['rect', 'ellipse']),
  x: coord,
  y: coord,
  w: z.number().min(1).max(110),
  h: z.number().min(1).max(110),
  color: hexColor,
});

export const textBoxSchema = z.object({
  id,
  x: coord,
  y: coord,
  text: z.string().trim().min(1).max(DIAGRAM_LIMITS.textMax),
});

export const frameSchema = z.object({
  id,
  caption: z.string().max(DIAGRAM_LIMITS.captionMax).default(''),
  durationMs: z
    .number()
    .int()
    .min(DIAGRAM_LIMITS.durationMs.min)
    .max(DIAGRAM_LIMITS.durationMs.max)
    .default(DIAGRAM_LIMITS.durationMs.default),
  positions: z.record(z.string(), pointSchema),
  hidden: z.array(id).default([]),
  arrows: z.array(arrowSchema).max(DIAGRAM_LIMITS.arrowsPerFrame).default([]),
  zones: z.array(zoneSchema).max(DIAGRAM_LIMITS.zonesPerFrame).default([]),
  texts: z.array(textBoxSchema).max(DIAGRAM_LIMITS.textsPerFrame).default([]),
});

export const pitchSchema = z.object({
  type: z.enum(['full11']),
  view: z.enum(['full', 'half']),
});

export const diagramSchema = z
  .object({
    schemaVersion: z.literal(1),
    pitch: pitchSchema,
    objects: z.array(diagramObjectSchema),
    frames: z.array(frameSchema).min(DIAGRAM_LIMITS.frames.min).max(DIAGRAM_LIMITS.frames.max),
  })
  .superRefine((d, ctx) => {
    const ids = new Set<string>();
    let us = 0;
    let them = 0;
    let balls = 0;
    let cones = 0;
    d.objects.forEach((o, i) => {
      if (ids.has(o.id)) ctx.addIssue({ code: 'custom', path: ['objects', i, 'id'], message: `Duplicate object id: ${o.id}` });
      ids.add(o.id);
      if (o.type === 'player') o.team === 'us' ? us++ : them++;
      else if (o.type === 'ball') balls++;
      else cones++;
    });
    if (us > DIAGRAM_LIMITS.playersPerTeam) ctx.addIssue({ code: 'custom', path: ['objects'], message: `Our team can have at most ${DIAGRAM_LIMITS.playersPerTeam} players` });
    if (them > DIAGRAM_LIMITS.playersPerTeam) ctx.addIssue({ code: 'custom', path: ['objects'], message: `The opponent can have at most ${DIAGRAM_LIMITS.playersPerTeam} players` });
    if (balls > DIAGRAM_LIMITS.balls) ctx.addIssue({ code: 'custom', path: ['objects'], message: 'Only one ball is allowed' });
    if (cones > DIAGRAM_LIMITS.cones) ctx.addIssue({ code: 'custom', path: ['objects'], message: `At most ${DIAGRAM_LIMITS.cones} cones` });

    const frameIds = new Set<string>();
    d.frames.forEach((f, fi) => {
      if (frameIds.has(f.id)) ctx.addIssue({ code: 'custom', path: ['frames', fi, 'id'], message: `Duplicate frame id: ${f.id}` });
      frameIds.add(f.id);
      for (const oid of ids) {
        if (!f.positions[oid]) ctx.addIssue({ code: 'custom', path: ['frames', fi, 'positions'], message: `Missing position: ${oid}` });
      }
      for (const pid of Object.keys(f.positions)) {
        if (!ids.has(pid)) ctx.addIssue({ code: 'custom', path: ['frames', fi, 'positions', pid], message: `Unknown object: ${pid}` });
      }
      f.hidden.forEach((h, hi) => {
        if (!ids.has(h)) ctx.addIssue({ code: 'custom', path: ['frames', fi, 'hidden', hi], message: `Unknown object: ${h}` });
      });
      f.arrows.forEach((a, ai) => {
        if (a.attachTo && !ids.has(a.attachTo)) ctx.addIssue({ code: 'custom', path: ['frames', fi, 'arrows', ai, 'attachTo'], message: `Unknown object: ${a.attachTo}` });
      });
    });
  });

export type Point = z.infer<typeof pointSchema>;
export type PlayerObject = z.infer<typeof playerObjectSchema>;
export type DiagramObject = z.infer<typeof diagramObjectSchema>;
export type Arrow = z.infer<typeof arrowSchema>;
export type Zone = z.infer<typeof zoneSchema>;
export type TextBox = z.infer<typeof textBoxSchema>;
export type Frame = z.infer<typeof frameSchema>;
export type Diagram = z.infer<typeof diagramSchema>;

export type DiagramParseResult =
  | { ok: true; diagram: Diagram }
  | { ok: false; errors: string[] };

/** Validates a JSON string or object, including the 200 KB size limit */
export function parseDiagram(input: unknown): DiagramParseResult {
  let value = input;
  const json = typeof input === 'string' ? input : JSON.stringify(input);
  if (new TextEncoder().encode(json).byteLength > DIAGRAM_LIMITS.jsonBytesMax) {
    return { ok: false, errors: ['Tactic board data is too large (max 200 KB)'] };
  }
  if (typeof input === 'string') {
    try {
      value = JSON.parse(input);
    } catch {
      return { ok: false, errors: ['Not valid JSON'] };
    }
  }
  const r = diagramSchema.safeParse(value);
  if (r.success) return { ok: true, diagram: r.data };
  return { ok: false, errors: r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
}

/** Publish rule: every frame needs a step caption */
export function publishIssues(d: Diagram): string[] {
  const issues: string[] = [];
  d.frames.forEach((f, i) => {
    if (f.caption.trim().length === 0) issues.push(`Step ${i + 1} caption is empty`);
  });
  return issues;
}
