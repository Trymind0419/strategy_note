import type { Arrow, Diagram, DiagramObject, Frame, Point } from './schema';
import { cutbackSample } from './samples';

/**
 * Built-in example plays shown in the demo.
 * Coordinates: x 0 = our goal line → 100 = their goal line, y 0 = top touchline → 100 = bottom.
 * Each frame's arrows show what happens on the way to the next frame.
 */

type Pos = Record<string, Point>;

const player = (id: string, team: 'us' | 'them', label: string, name = '', isGK = false): DiagramObject => ({
  id, type: 'player', team, label, name, isGK, memberId: null,
});
const ball: DiagramObject = { id: 'ball', type: 'ball' };

const arrow = (id: string, kind: Arrow['kind'], from: Point, to: Point, attachTo: string | null = null, curve = 0): Arrow => ({
  id, kind, from, to, curve, attachTo,
});

const frame = (id: string, caption: string, positions: Pos, arrows: Arrow[] = [], extra: Partial<Frame> = {}): Frame => ({
  id, caption, durationMs: 1600, positions, hidden: [], arrows, zones: [], texts: [], ...extra,
});

const YELLOW = '#FFD54F';

// ─────────────────────────────────────────────────────────────
// 1. One-two (wall pass) to beat a defender — beginner
// ─────────────────────────────────────────────────────────────
const oneTwo: Diagram = (() => {
  const objects = [
    player('u10', 'us', '10', 'Playmaker'), player('u9', 'us', '9', 'Striker'), player('u7', 'us', '7'),
    player('t1', 'them', '1', '', true), player('t4', 'them', '4'), player('t5', 'them', '5'), player('t6', 'them', '6'),
    ball,
  ];
  const p1: Pos = {
    u10: { x: 64, y: 50 }, u9: { x: 82, y: 38 }, u7: { x: 74, y: 84 },
    t1: { x: 98, y: 50 }, t4: { x: 87, y: 42 }, t5: { x: 87, y: 58 }, t6: { x: 74, y: 52 },
    ball: { x: 65.5, y: 50 },
  };
  const p2: Pos = { ...p1, u10: { x: 69, y: 51 }, ball: { x: 70.5, y: 50.5 }, u9: { x: 77, y: 42 }, t6: { x: 73, y: 51 }, t4: { x: 85, y: 42 } };
  const p3: Pos = { ...p2, u10: { x: 80, y: 56 }, ball: { x: 77, y: 43.5 }, t6: { x: 74, y: 49 } };
  const p4: Pos = { ...p3, ball: { x: 84.5, y: 56 }, u10: { x: 83, y: 56 }, t5: { x: 85, y: 63 }, t6: { x: 76, y: 52 } };
  const p5: Pos = { ...p4, ball: { x: 100.5, y: 46 }, t1: { x: 98, y: 53 } };
  return {
    schemaVersion: 1,
    pitch: { type: 'full11', view: 'half' },
    objects,
    frames: [
      frame('f1', '10 carries the ball at the defender; 9 comes short to offer a wall', p1, [
        arrow('a1', 'dribble', p1.u10!, p2.u10!, 'u10'),
        arrow('a2', 'run', p1.u9!, p2.u9!, 'u9'),
      ]),
      frame('f2', '10 passes into 9\'s feet and sprints past the defender', p2, [
        arrow('a3', 'pass', p2.ball!, p3.ball!, 'u10'),
        arrow('a4', 'run', p2.u10!, p3.u10!, 'u10', -0.3),
      ], { texts: [{ id: 'x1', x: 66, y: 66, text: 'Pass, then GO!' }] }),
      frame('f3', '9 returns it first time into 10\'s path', p3, [arrow('a5', 'pass', p3.ball!, p4.ball!, 'u9')], {
        zones: [{ id: 'z1', shape: 'ellipse', x: 84, y: 56, w: 8, h: 12, color: YELLOW }],
      }),
      frame('f4', '10 is through on goal and shoots', p4, [arrow('a6', 'shot', p4.ball!, p5.ball!, 'u10')], { durationMs: 1200 }),
      frame('f5', 'Goal! Two quick passes took the defender out of the game', p5, [], { durationMs: 1500 }),
    ],
  };
})();

// ─────────────────────────────────────────────────────────────
// 2. Full-back overlap and cross — beginner
// ─────────────────────────────────────────────────────────────
const overlap: Diagram = (() => {
  const objects = [
    player('u7', 'us', '7', 'Winger'), player('u2', 'us', '2', 'Full-back'), player('u9', 'us', '9', 'Striker'), player('u11', 'us', '11'),
    player('t1', 'them', '1', '', true), player('t3', 'them', '3'), player('t4', 'them', '4'), player('t5', 'them', '5'), player('t6', 'them', '6'),
    ball,
  ];
  const p1: Pos = {
    u7: { x: 72, y: 84 }, u2: { x: 60, y: 92 }, u9: { x: 80, y: 50 }, u11: { x: 76, y: 22 },
    t1: { x: 98, y: 50 }, t3: { x: 79, y: 84 }, t4: { x: 88, y: 58 }, t5: { x: 88, y: 42 }, t6: { x: 70, y: 68 },
    ball: { x: 73.5, y: 83.5 },
  };
  const p2: Pos = { ...p1, u7: { x: 75, y: 79 }, ball: { x: 76.5, y: 78.5 }, u2: { x: 80, y: 94 }, t3: { x: 79, y: 79 }, t6: { x: 72, y: 72 } };
  const p3: Pos = { ...p2, u2: { x: 86, y: 93 }, ball: { x: 87.5, y: 92 }, t3: { x: 81, y: 84 } };
  const p4: Pos = {
    ...p3, u2: { x: 92, y: 90 }, ball: { x: 93.5, y: 88.5 }, u9: { x: 94, y: 57 }, u11: { x: 91, y: 38 },
    t3: { x: 87, y: 88 }, t4: { x: 95, y: 56 }, t5: { x: 94, y: 49 }, t1: { x: 98, y: 55 },
  };
  const p5: Pos = { ...p4, ball: { x: 92, y: 39.5 } };
  const p6: Pos = { ...p5, ball: { x: 100.5, y: 46 }, t1: { x: 98, y: 50 } };
  return {
    schemaVersion: 1,
    pitch: { type: 'full11', view: 'half' },
    objects,
    frames: [
      frame('f1', '7 holds the ball wide; full-back 2 sprints round the outside', p1, [
        arrow('a1', 'dribble', p1.u7!, p2.u7!, 'u7'),
        arrow('a2', 'run', p1.u2!, p2.u2!, 'u2', 0.2),
      ]),
      frame('f2', 'The defender stays with 7, so 7 slips the ball outside to 2', p2, [
        arrow('a3', 'pass', p2.ball!, p3.ball!, 'u7'),
        arrow('a4', 'run', p2.u2!, p3.u2!, 'u2'),
      ], {
        zones: [{ id: 'z1', shape: 'rect', x: 80, y: 86, w: 14, h: 18, color: YELLOW }],
        texts: [{ id: 'x1', x: 66, y: 80, text: '2 v 1 on the wing' }],
      }),
      frame('f3', '2 carries it to the box; 9 attacks the near post, 11 the far post', p3, [
        arrow('a5', 'dribble', p3.u2!, p4.u2!, 'u2'),
        arrow('a6', 'run', p3.u9!, p4.u9!, 'u9'),
        arrow('a7', 'run', p3.u11!, p4.u11!, 'u11', 0.2),
      ]),
      frame('f4', '2 whips the cross over the defenders toward the far post', p4, [
        arrow('a8', 'cross', p4.ball!, p5.ball!, 'u2', 0.35),
      ], { zones: [{ id: 'z2', shape: 'ellipse', x: 91, y: 39, w: 8, h: 10, color: YELLOW }] }),
      frame('f5', '11 arrives unmarked at the far post and finishes', p5, [arrow('a9', 'shot', p5.ball!, p6.ball!, 'u11')], { durationMs: 1200 }),
      frame('f6', 'Goal! The overlap made a 2 v 1 the defender couldn\'t solve', p6, [], { durationMs: 1500 }),
    ],
  };
})();

// ─────────────────────────────────────────────────────────────
// 3. Win it and break in three lanes — beginner (full pitch)
// ─────────────────────────────────────────────────────────────
const counter: Diagram = (() => {
  const objects = [
    player('u6', 'us', '6', 'Ball winner'), player('u9', 'us', '9', 'Striker'), player('u7', 'us', '7'), player('u11', 'us', '11'),
    player('t1', 'them', '1', '', true), player('t2', 'them', '2'), player('t3', 'them', '3'), player('t4', 'them', '4'), player('t5', 'them', '5'), player('t8', 'them', '8'),
    ball,
  ];
  const p1: Pos = {
    u6: { x: 40, y: 50 }, u9: { x: 54, y: 52 }, u7: { x: 44, y: 82 }, u11: { x: 44, y: 18 },
    t1: { x: 96, y: 50 }, t2: { x: 60, y: 80 }, t3: { x: 60, y: 22 }, t4: { x: 63, y: 44 }, t5: { x: 63, y: 58 }, t8: { x: 36, y: 45 },
    ball: { x: 41.5, y: 50 },
  };
  const p2: Pos = {
    ...p1, ball: { x: 55.5, y: 51.5 }, u6: { x: 44, y: 50 }, u7: { x: 62, y: 84 }, u11: { x: 62, y: 16 },
    t2: { x: 66, y: 76 }, t3: { x: 66, y: 26 }, t4: { x: 68, y: 45 }, t5: { x: 68, y: 57 }, t8: { x: 40, y: 46 },
  };
  const p3: Pos = {
    ...p2, u9: { x: 70, y: 50 }, ball: { x: 71.5, y: 50 }, u7: { x: 78, y: 80 }, u11: { x: 78, y: 20 },
    t2: { x: 74, y: 72 }, t3: { x: 74, y: 30 }, t4: { x: 75, y: 46 }, t5: { x: 75, y: 55 }, t8: { x: 46, y: 46 },
  };
  const p4: Pos = {
    ...p3, ball: { x: 85.5, y: 22 }, u11: { x: 84, y: 22 }, u7: { x: 88, y: 64 }, u9: { x: 76, y: 50 },
    t3: { x: 79, y: 29 }, t2: { x: 82, y: 70 }, t4: { x: 80, y: 44 }, t5: { x: 81, y: 54 }, t1: { x: 96, y: 44 },
  };
  const p5: Pos = { ...p4, ball: { x: 89.5, y: 62 }, t1: { x: 96, y: 52 } };
  const p6: Pos = { ...p5, ball: { x: 100.5, y: 56 } };
  return {
    schemaVersion: 1,
    pitch: { type: 'full11', view: 'full' },
    objects,
    frames: [
      frame('f1', '6 wins the ball in midfield while the opponent is pushed up', p1, [
        arrow('a1', 'pass', p1.ball!, p2.ball!, 'u6'),
        arrow('a2', 'run', p1.u7!, p2.u7!, 'u7'),
        arrow('a3', 'run', p1.u11!, p2.u11!, 'u11'),
      ], { texts: [{ id: 'x1', x: 36, y: 36, text: 'Ball won!' }] }),
      frame('f2', 'First pass goes forward at once; both wingers sprint wide', p2, [
        arrow('a4', 'dribble', p2.u9!, p3.u9!, 'u9'),
        arrow('a5', 'run', p2.u7!, p3.u7!, 'u7'),
        arrow('a6', 'run', p2.u11!, p3.u11!, 'u11'),
      ]),
      frame('f3', '9 drives at the centre-backs and draws them in, then finds 11', p3, [
        arrow('a7', 'pass', p3.ball!, p4.ball!, 'u9', -0.2),
        arrow('a8', 'run', p3.u7!, p4.u7!, 'u7', 0.2),
      ], { zones: [{ id: 'z1', shape: 'rect', x: 86, y: 22, w: 12, h: 16, color: YELLOW }] }),
      frame('f4', '11 is free on the left and crosses low for 7 at the far post', p4, [
        arrow('a9', 'cross', p4.ball!, p5.ball!, 'u11', 0.15),
      ]),
      frame('f5', '7 slides in and finishes', p5, [arrow('a10', 'shot', p5.ball!, p6.ball!, 'u7')], { durationMs: 1200 }),
      frame('f6', 'Goal in under 10 seconds: win it, go forward, use the width', p6, [], { durationMs: 1800 }),
    ],
  };
})();

// ─────────────────────────────────────────────────────────────
// 4. Near-post corner flick-on — beginner (set piece)
// ─────────────────────────────────────────────────────────────
const cornerFlick: Diagram = (() => {
  const objects = [
    player('u7', 'us', '7', 'Taker'), player('u5', 'us', '5', 'Flick-on'), player('u9', 'us', '9', 'Striker'), player('u4', 'us', '4'), player('u10', 'us', '10'),
    player('t1', 'them', '1', '', true), player('t2', 'them', '2'), player('t3', 'them', '3'), player('t4', 'them', '4'), player('t5', 'them', '5'), player('t6', 'them', '6'),
    ball,
  ];
  const p1: Pos = {
    u7: { x: 101.5, y: 101.5 }, u5: { x: 87, y: 68 }, u9: { x: 88, y: 40 }, u4: { x: 86, y: 54 }, u10: { x: 80, y: 62 },
    t1: { x: 99, y: 50 }, t2: { x: 98, y: 59 }, t3: { x: 92, y: 56 }, t4: { x: 92, y: 44 }, t5: { x: 90, y: 50 }, t6: { x: 84, y: 64 },
    ball: { x: 100, y: 99.5 },
  };
  const p2: Pos = {
    ...p1, u5: { x: 95, y: 62 }, u9: { x: 95, y: 42 }, u4: { x: 93, y: 51 },
    t3: { x: 94, y: 57 }, t4: { x: 93, y: 46 }, t5: { x: 92, y: 52 }, t6: { x: 87, y: 63 },
  };
  const p3: Pos = { ...p2, ball: { x: 95.5, y: 60.5 } };
  const p4: Pos = { ...p3, ball: { x: 95.5, y: 43.5 }, t1: { x: 99, y: 55 } };
  const p5: Pos = { ...p4, ball: { x: 100.5, y: 47 } };
  return {
    schemaVersion: 1,
    pitch: { type: 'full11', view: 'half' },
    objects,
    frames: [
      frame('f1', 'Corner from the right: 5, 9 and 4 start outside the crowd', p1, [
        arrow('a1', 'run', p1.u5!, p2.u5!, 'u5', -0.2),
        arrow('a2', 'run', p1.u9!, p2.u9!, 'u9'),
        arrow('a3', 'run', p1.u4!, p2.u4!, 'u4'),
      ], { durationMs: 1800 }),
      frame('f2', '7 drives the ball in hard and low to the near post', p2, [
        arrow('a4', 'cross', p2.ball!, p3.ball!, 'u7', 0.2),
      ], {
        zones: [{ id: 'z1', shape: 'ellipse', x: 95, y: 61, w: 7, h: 9, color: YELLOW }],
        texts: [{ id: 'x1', x: 84, y: 76, text: 'Aim for the near post' }],
      }),
      frame('f3', '5 flicks it on with the back of the head across the six-yard box', p3, [
        arrow('a5', 'pass', p3.ball!, p4.ball!, 'u5', 0.15),
      ], { zones: [{ id: 'z1', shape: 'ellipse', x: 95, y: 61, w: 7, h: 9, color: YELLOW }] }),
      frame('f4', '9 is waiting at the far post and taps in', p4, [arrow('a6', 'shot', p4.ball!, p5.ball!, 'u9')], { durationMs: 1200 }),
      frame('f5', 'Goal! The keeper can\'t react to a change of direction this close', p5, [], { durationMs: 1500 }),
    ],
  };
})();

export type SamplePlay = {
  id: string;
  title: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  diagram: Diagram;
};

export const samplePlays: SamplePlay[] = [
  { id: 'cutback', title: 'Cutback after reaching the byline', level: 'Intermediate', diagram: cutbackSample },
  { id: 'one-two', title: 'One-two to beat a defender', level: 'Beginner', diagram: oneTwo },
  { id: 'overlap', title: 'Full-back overlap and cross', level: 'Beginner', diagram: overlap },
  { id: 'counter', title: 'Win it and break in three lanes', level: 'Beginner', diagram: counter },
  { id: 'corner-flick', title: 'Near-post corner flick-on', level: 'Beginner', diagram: cornerFlick },
];
