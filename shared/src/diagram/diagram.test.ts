import { describe, expect, test } from 'bun:test';
import {
  addArrow,
  addFrameAfter,
  addObject,
  applyFormation,
  cutbackSample,
  DIAGRAM_LIMITS,
  easeInOut,
  emptyDiagram,
  frameStartTime,
  HOLD_RATIO,
  moveFrame,
  moveObject,
  parseDiagram,
  positionsAfterArrows,
  publishIssues,
  removeFrame,
  removeObject,
  samplePlays,
  stateAt,
  totalDuration,
  type Diagram,
} from '../index';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

describe('diagram schema', () => {
  test('the cutback sample is valid', () => {
    const r = parseDiagram(cutbackSample);
    expect(r.ok).toBe(true);
  });

  test('every example play is valid and ready to publish', () => {
    expect(samplePlays.length).toBeGreaterThanOrEqual(5);
    expect(new Set(samplePlays.map((s) => s.id)).size).toBe(samplePlays.length);
    for (const s of samplePlays) {
      const r = parseDiagram(s.diagram);
      expect(r.ok).toBe(true);
      if (r.ok) expect(publishIssues(r.diagram)).toEqual([]);
    }
  });

  test('validates JSON strings too', () => {
    expect(parseDiagram(JSON.stringify(cutbackSample)).ok).toBe(true);
    expect(parseDiagram('{not json').ok).toBe(false);
  });

  test('rejects 0 or 21 frames', () => {
    const d = clone(cutbackSample);
    d.frames = [];
    expect(parseDiagram(d).ok).toBe(false);
    const d2 = clone(cutbackSample);
    d2.frames = Array.from({ length: 21 }, (_, i) => ({ ...clone(cutbackSample.frames[0]!), id: `f${i}` }));
    expect(parseDiagram(d2).ok).toBe(false);
  });

  test('rejects 12 players on a team', () => {
    let d: Diagram = applyFormation(emptyDiagram(), 'us', '4-4-2');
    const extra = { id: 'u99', type: 'player' as const, team: 'us' as const, label: '99', name: '', isGK: false, memberId: null };
    d = { ...d, objects: [...d.objects, extra], frames: d.frames.map((f) => ({ ...f, positions: { ...f.positions, u99: { x: 1, y: 1 } } })) };
    const r = parseDiagram(d);
    expect(r.ok).toBe(false);
  });

  test('rejects two balls', () => {
    const d = clone(cutbackSample);
    d.objects.push({ id: 'ball2', type: 'ball' });
    d.frames.forEach((f) => (f.positions.ball2 = { x: 50, y: 50 }));
    expect(parseDiagram(d).ok).toBe(false);
  });

  test('rejects a frame missing an object position', () => {
    const d = clone(cutbackSample);
    delete d.frames[1]!.positions.u7;
    const r = parseDiagram(d);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join()).toContain('u7');
  });

  test('rejects coordinates outside -5..105', () => {
    const d = clone(cutbackSample);
    d.frames[0]!.positions.u7 = { x: 106, y: 50 };
    expect(parseDiagram(d).ok).toBe(false);
  });

  test('rejects 31 arrows', () => {
    const d = clone(cutbackSample);
    d.frames[0]!.arrows = Array.from({ length: 31 }, (_, i) => ({ id: `a${i}`, kind: 'pass', from: { x: 1, y: 1 }, to: { x: 2, y: 2 }, curve: 0, attachTo: null }));
    expect(parseDiagram(d).ok).toBe(false);
  });

  test('duration range (500-5000 ms)', () => {
    const d = clone(cutbackSample);
    d.frames[0]!.durationMs = 400;
    expect(parseDiagram(d).ok).toBe(false);
    d.frames[0]!.durationMs = 5001;
    expect(parseDiagram(d).ok).toBe(false);
  });

  test('rejects data over 200 KB', () => {
    const d = clone(cutbackSample);
    d.frames[0]!.caption = 'x'.repeat(DIAGRAM_LIMITS.jsonBytesMax);
    expect(parseDiagram(d).ok).toBe(false);
  });

  test('publish rule: finds empty step captions', () => {
    const d = clone(cutbackSample);
    expect(publishIssues(d)).toEqual([]);
    d.frames[2]!.caption = '  ';
    expect(publishIssues(d)).toEqual(['Step 3 caption is empty']);
  });
});

describe('timeline interpolation', () => {
  test('easeInOut endpoints and symmetry', () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBeCloseTo(0.5);
    expect(easeInOut(0.25) + easeInOut(0.75)).toBeCloseTo(1);
  });

  test('total duration = sum of frame durations', () => {
    expect(totalDuration(cutbackSample)).toBe(cutbackSample.frames.reduce((s, f) => s + f.durationMs, 0));
    expect(frameStartTime(cutbackSample, 2)).toBe(cutbackSample.frames[0]!.durationMs + cutbackSample.frames[1]!.durationMs);
  });

  test('during hold: frame positions, arrows visible', () => {
    const s = stateAt(cutbackSample, 10);
    expect(s.frameIndex).toBe(0);
    expect(s.phase).toBe('hold');
    expect(s.positions.u7).toEqual(cutbackSample.frames[0]!.positions.u7!);
    expect(s.overlayOpacity).toBe(1);
  });

  test('mid-move: positions between the two frames', () => {
    const f0 = cutbackSample.frames[0]!;
    const f1 = cutbackSample.frames[1]!;
    const mid = f0.durationMs * (HOLD_RATIO + (1 - HOLD_RATIO) / 2);
    const s = stateAt(cutbackSample, mid);
    expect(s.phase).toBe('move');
    const x = s.positions.u7!.x;
    expect(x).toBeCloseTo((f0.positions.u7!.x + f1.positions.u7!.x) / 2, 5);
    expect(s.overlayOpacity).toBeCloseTo(0, 5);
  });

  test('at the next frame start: next frame positions', () => {
    const s = stateAt(cutbackSample, frameStartTime(cutbackSample, 1));
    expect(s.frameIndex).toBe(1);
    expect(s.positions.u7).toEqual(cutbackSample.frames[1]!.positions.u7!);
  });

  test('past the end: stays on the last frame', () => {
    const s = stateAt(cutbackSample, totalDuration(cutbackSample) + 9999);
    expect(s.frameIndex).toBe(cutbackSample.frames.length - 1);
    expect(s.phase).toBe('hold');
  });

  test('hidden objects fade', () => {
    const d = clone(cutbackSample);
    d.frames[1]!.hidden = ['u10'];
    const f0 = d.frames[0]!;
    expect(stateAt(d, 0).opacity.u10).toBe(1);
    expect(stateAt(d, f0.durationMs - 1).opacity.u10).toBeLessThan(0.1);
    expect(stateAt(d, frameStartTime(d, 1)).opacity.u10).toBe(0);
  });
});

describe('formation presets', () => {
  test('places 11 players with one GK, board is valid', () => {
    for (const f of ['4-4-2', '4-3-3', '4-2-3-1', '3-5-2', '3-4-3'] as const) {
      let d = applyFormation(emptyDiagram(), 'us', f);
      d = applyFormation(d, 'them', f);
      const us = d.objects.filter((o) => o.type === 'player' && o.team === 'us');
      expect(us.length).toBe(11);
      expect(us.filter((o) => o.type === 'player' && o.isGK).length).toBe(1);
      expect(parseDiagram(d).ok).toBe(true);
    }
  });

  test('opponent is rotated 180° (GK in the right goal)', () => {
    const d = applyFormation(emptyDiagram(), 'them', '4-4-2');
    const gk = d.objects.find((o) => o.type === 'player' && o.isGK)!;
    expect(d.frames[0]!.positions[gk.id]!.x).toBeGreaterThan(90);
  });

  test('re-applying replaces that team\'s players', () => {
    let d = applyFormation(emptyDiagram(), 'us', '4-4-2');
    d = applyFormation(d, 'us', '3-5-2');
    expect(d.objects.filter((o) => o.type === 'player' && o.team === 'us').length).toBe(11);
    expect(parseDiagram(d).ok).toBe(true);
  });
});

describe('edit operations', () => {
  test('adding an object places it in every frame', () => {
    let d = emptyDiagram();
    const r0 = addFrameAfter(d, 0);
    if (!r0.ok) throw new Error();
    d = r0.diagram;
    const r = addObject(d, { type: 'ball' }, { x: 50, y: 50 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.diagram.frames.every((f) => f.positions[r.id])).toBe(true);
    expect(parseDiagram(r.diagram).ok).toBe(true);
    const again = addObject(r.diagram, { type: 'ball' }, { x: 1, y: 1 });
    expect(again.ok).toBe(false);
  });

  test('blocks a 12th player', () => {
    const d = applyFormation(emptyDiagram(), 'us', '4-3-3');
    const r = addObject(d, { type: 'player', team: 'us', label: '12', name: '', isGK: false, memberId: null }, { x: 10, y: 10 });
    expect(r.ok).toBe(false);
  });

  test('move changes only the current frame and drags attached arrow starts', () => {
    const d = moveObject(cutbackSample, 0, 'u7', { x: 60, y: 80 });
    expect(d.frames[0]!.positions.u7).toEqual({ x: 60, y: 80 });
    expect(d.frames[1]!.positions.u7).toEqual(cutbackSample.frames[1]!.positions.u7!);
    const a1 = d.frames[0]!.arrows.find((a) => a.id === 'a1')!;
    expect(a1.from).toEqual({ x: 60, y: 80 });
  });

  test('delete removes from all frames and detaches arrows', () => {
    const d = removeObject(cutbackSample, 'u7');
    expect(d.objects.find((o) => o.id === 'u7')).toBeUndefined();
    expect(d.frames.every((f) => !f.positions.u7)).toBe(true);
    expect(d.frames[0]!.arrows.find((a) => a.id === 'a1')!.attachTo).toBeNull();
    expect(parseDiagram(d).ok).toBe(true);
  });

  test('add next step: duplicates after current, arrows cleared', () => {
    const r = addFrameAfter(cutbackSample, 0);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.index).toBe(1);
    expect(r.diagram.frames.length).toBe(cutbackSample.frames.length + 1);
    expect(r.diagram.frames[1]!.positions).toEqual(cutbackSample.frames[0]!.positions);
    expect(r.diagram.frames[1]!.arrows).toEqual([]);
    expect(parseDiagram(r.diagram).ok).toBe(true);
  });

  test('move along arrows: dribbler, ball and runner go to arrow ends', () => {
    const f0 = cutbackSample.frames[0]!;
    const pos = positionsAfterArrows(cutbackSample, f0);
    expect(pos.u7).toEqual(cutbackSample.frames[1]!.positions.u7!);
    expect(pos.u9).toEqual(cutbackSample.frames[1]!.positions.u9!);
    // The ball follows the player, keeping its offset
    expect(pos.ball!.x - pos.u7!.x).toBeCloseTo(f0.positions.ball!.x - f0.positions.u7!.x, 5);
  });

  test('move along arrows: a pass sends the ball to its end', () => {
    const f2 = cutbackSample.frames[2]!;
    const pos = positionsAfterArrows(cutbackSample, f2);
    expect(pos.ball).toEqual(f2.arrows[0]!.to);
  });

  test('steps: max 20, min 1', () => {
    let d = emptyDiagram();
    for (let i = 0; i < 19; i++) {
      const r = addFrameAfter(d, d.frames.length - 1);
      if (!r.ok) throw new Error(r.reason);
      d = r.diagram;
    }
    expect(d.frames.length).toBe(20);
    expect(addFrameAfter(d, 0).ok).toBe(false);
    const one = emptyDiagram();
    expect(removeFrame(one, 0).frames.length).toBe(1);
  });

  test('reorder steps', () => {
    const d = moveFrame(cutbackSample, 0, 2);
    expect(d.frames.map((f) => f.id)).toEqual(['f2', 'f3', 'f1', 'f4', 'f5']);
  });

  test('arrow limit', () => {
    let d: Diagram = emptyDiagram();
    for (let i = 0; i < 30; i++) {
      const r = addArrow(d, 0, { kind: 'pass', from: { x: 1, y: 1 }, to: { x: 2, y: 2 }, curve: 0, attachTo: null });
      if (typeof r === 'string') throw new Error(r);
      d = r;
    }
    expect(typeof addArrow(d, 0, { kind: 'pass', from: { x: 1, y: 1 }, to: { x: 2, y: 2 }, curve: 0, attachTo: null })).toBe('string');
  });
});
