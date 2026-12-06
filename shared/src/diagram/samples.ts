import type { Arrow, Diagram, DiagramObject, Frame, Point } from './schema';

/**
 * Sample board: "Cutback after reaching the byline"
 * Arrows show what happens between this step and the next.
 */
const objects: DiagramObject[] = [
  { id: 'u7', type: 'player', team: 'us', label: '7', name: 'Winger', isGK: false, memberId: null },
  { id: 'u8', type: 'player', team: 'us', label: '8', name: 'Central MF', isGK: false, memberId: null },
  { id: 'u9', type: 'player', team: 'us', label: '9', name: 'Striker', isGK: false, memberId: null },
  { id: 'u10', type: 'player', team: 'us', label: '10', name: '', isGK: false, memberId: null },
  { id: 't1', type: 'player', team: 'them', label: '1', name: '', isGK: true, memberId: null },
  { id: 't2', type: 'player', team: 'them', label: '2', name: '', isGK: false, memberId: null },
  { id: 't3', type: 'player', team: 'them', label: '3', name: '', isGK: false, memberId: null },
  { id: 't4', type: 'player', team: 'them', label: '4', name: '', isGK: false, memberId: null },
  { id: 't5', type: 'player', team: 'them', label: '5', name: '', isGK: false, memberId: null },
  { id: 't6', type: 'player', team: 'them', label: '6', name: '', isGK: false, memberId: null },
  { id: 'ball', type: 'ball' },
];

type Pos = Record<string, Point>;

const p1: Pos = {
  u7: { x: 70, y: 88 }, u8: { x: 60, y: 58 }, u9: { x: 79, y: 52 }, u10: { x: 70, y: 36 },
  t1: { x: 98, y: 50 }, t2: { x: 85, y: 26 }, t3: { x: 84, y: 80 }, t4: { x: 86, y: 60 }, t5: { x: 86, y: 42 }, t6: { x: 76, y: 58 },
  ball: { x: 71.5, y: 87 },
};
const p2: Pos = {
  ...p1,
  u7: { x: 95, y: 80 }, u9: { x: 93, y: 56 }, ball: { x: 96, y: 78.5 },
  t1: { x: 98, y: 54 }, t3: { x: 92, y: 79 }, t4: { x: 94, y: 59 }, t5: { x: 93, y: 46 }, t2: { x: 89, y: 32 }, t6: { x: 82, y: 60 },
};
const p3: Pos = {
  ...p2,
  u8: { x: 86, y: 61 }, u10: { x: 82, y: 40 },
  t4: { x: 96, y: 57 }, t5: { x: 95, y: 47 }, t6: { x: 86, y: 66 },
};
const p4: Pos = { ...p3, ball: { x: 87, y: 62 } };
const p5: Pos = { ...p4, ball: { x: 100.5, y: 47 } };

const arrow = (id: string, kind: Arrow['kind'], from: Point, to: Point, attachTo: string | null = null, curve = 0): Arrow => ({
  id, kind, from, to, curve, attachTo,
});

const frame = (id: string, caption: string, positions: Pos, arrows: Arrow[] = [], extra: Partial<Frame> = {}): Frame => ({
  id, caption, durationMs: 1600, positions, hidden: [], arrows, zones: [], texts: [], ...extra,
});

export const cutbackSample: Diagram = {
  schemaVersion: 1,
  pitch: { type: 'full11', view: 'half' },
  objects,
  frames: [
    frame('f1', '7 receives wide and dribbles to the byline; 9 runs to the near post', p1, [
      arrow('a1', 'dribble', p1.u7!, p2.u7!, 'u7'),
      arrow('a2', 'run', p1.u9!, p2.u9!, 'u9', 0.2),
    ]),
    frame('f2', '8 arrives late toward the penalty spot (don\'t wait in the box)', p2, [
      arrow('a3', 'run', p2.u8!, p3.u8!, 'u8'),
      arrow('a4', 'run', p2.u10!, p3.u10!, 'u10'),
    ], {
      zones: [{ id: 'z1', shape: 'ellipse', x: 87, y: 60, w: 8, h: 12, color: '#FFD54F' }],
    }),
    frame('f3', '7 cuts the ball back to 8, low and hard', p3, [arrow('a5', 'pass', p3.ball!, p4.ball!, 'u7')], {
      zones: [{ id: 'z1', shape: 'ellipse', x: 87, y: 60, w: 8, h: 12, color: '#FFD54F' }],
      texts: [{ id: 'x1', x: 90, y: 70, text: 'Defenders face their own goal' }],
    }),
    frame('f4', '8 shoots first time', p4, [arrow('a6', 'shot', p4.ball!, p5.ball!, 'u8')], { durationMs: 1200 }),
    frame('f5', 'Goal! Defenders running back toward goal can\'t block it', p5, [], { durationMs: 1500 }),
  ],
};
