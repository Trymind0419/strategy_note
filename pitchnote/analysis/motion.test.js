import { test, expect, describe } from 'bun:test';
import Motion from './motion.js';

const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const P = (id, team, role = 'CM') => ({ id, team, role, num: 1 });

// 장면 하나: 위치, 공, (선택) 공 경로 제어점, 화살표
const F = (pos, ball, extra = {}) => ({ pos, ball, arrows: [], ...extra });

// 우리팀 3명 + 상대 2명. h1 이 공을 가짐. 필요한 곳만 바꿔 씀.
const players = [P('h1', 'home'), P('h2', 'home'), P('h3', 'home', 'CB'), P('a1', 'away'), P('a2', 'away', 'CB')];
const base = { h1: [30, 34], h2: [52, 20], h3: [12, 40], a1: [45, 40], a2: [80, 50] };
const ball0 = [31.5, 34.8];
const at = (over = {}) => ({ ...base, ...over });
// h1 → h2 쪽 빈 곳(58,22)으로 패스 (화살표만 그리고 h2 이동선은 안 그림)
const passFrames = () => [F(at(), ball0, { arrows: [{ t: 'pass' }] }), F(at(), [58, 22])];
const run = (frames, k, t, list = players) => Motion.sample(Motion.track(frames, list), k, t);

describe('그린 것은 그대로', () => {
  test('아무것도 움직이지 않는 장면에서는 아무도 움직이지 않음', () => {
    const s = run([F(at(), ball0), F(at(), ball0)], 0, 0.5);
    for (const id in base) expect(d(s.pos[id], base[id])).toBeLessThan(0.01);
    expect(d(s.ball, ball0)).toBeLessThan(0.01);
  });

  test('이동선을 그린 선수는 그린 곳에서 출발해 그린 곳에 도착', () => {
    const frames = [F(at(), ball0), F(at({ h3: [40, 55] }), ball0)];
    expect(d(run(frames, 0, 0).pos.h3, [12, 40])).toBeLessThan(0.01);
    expect(d(run(frames, 0, 1).pos.h3, [40, 55])).toBeLessThan(0.01);
  });

  test('장면을 처음 보는 순간(0)에는 모두 그린 위치', () => {
    const s = run(passFrames(), 0, 0);
    for (const id in base) expect(d(s.pos[id], base[id])).toBeLessThan(0.01);
  });
});

describe('패스 받으러 가기', () => {
  test('공이 떨어지는 곳 가까이의 동료가 마중 나감', () => {
    const s = run(passFrames(), 0, 1);
    expect(d(s.pos.h2, [58, 22])).toBeLessThan(2);
  });

  test('공과 함께 도착: 중간에는 아직 가는 중', () => {
    const s = run(passFrames(), 0, 0.5);
    expect(d(s.pos.h2, base.h2)).toBeGreaterThan(0.5);
    expect(d(s.pos.h2, [58, 22])).toBeGreaterThan(2);
  });

  test('더 가까워도 상대 선수는 받는 선수가 아님', () => {
    const s = run([F(at({ a1: [59, 25] }), ball0, { arrows: [{ t: 'pass' }] }), F(at({ a1: [59, 25] }), [58, 22])], 0, 1);
    expect(d(s.pos.h2, [58, 22])).toBeLessThan(2);
  });

  test('차는 선수가 공에서 5m 떨어져 있어도(킥오프 배치) 같은 편이 받음', () => {
    const over = { h1: [26, 34], a1: [59, 25] };
    const s = run([F(at(over), ball0, { arrows: [{ t: 'pass' }] }), F(at(over), [58, 22])], 0, 1);
    expect(d(s.pos.h2, [58, 22])).toBeLessThan(2);
  });

  test('공 도착 지점으로 이동선을 그린 선수가 있으면 다른 선수는 대신 받으러 가지 않음', () => {
    const frames = [F(at(), ball0, { arrows: [{ t: 'pass' }] }), F(at({ a1: [59, 23] }), [58, 22])];
    expect(d(run(frames, 0, 1).pos.h2, [58, 22])).toBeGreaterThan(2.5);
  });

  test('슈팅은 받으러 가지 않음', () => {
    const h2 = [96, 30];
    const frames = [F(at({ h1: [86, 34], h2 }), [87.5, 34.8], { arrows: [{ t: 'shot' }] }), F(at({ h1: [86, 34], h2 }), [105.8, 33])];
    // 팀을 따라가는 이동은 최대 5m, 받으러 갔다면 공 옆 약 1m 까지(9m 가까이) 움직임
    expect(d(run(frames, 0, 1).pos.h2, h2)).toBeLessThanOrEqual(5.01);
    expect(d(run(frames, 0, 1).pos.h2, [105.8, 33])).toBeGreaterThan(4);
  });

  test('숨긴 선수(목록에 없음)는 받는 선수가 아님', () => {
    const s = run(passFrames(), 0, 1, players.filter(p => p.id !== 'h2'));
    expect(d(s.pos.h2 || base.h2, base.h2)).toBeLessThan(0.01);
  });
});

describe('드리블', () => {
  test('공이 몰고 가는 선수 발밑에 붙어 감', () => {
    const frames = [F(at(), ball0), F(at({ h1: [55, 30] }), [56.5, 30.8])];
    for (const t of [0.2, 0.5, 0.8]) {
      const s = run(frames, 0, t);
      expect(d(s.ball, s.pos.h1)).toBeLessThan(2);
    }
  });
});

describe('팀 반응', () => {
  test('공이 오른쪽 앞으로 가면 서 있던 수비도 그쪽으로 조금 이동', () => {
    const s = run(passFrames(), 0, 1);
    const moved = s.pos.a2[0] - base.a2[0];
    expect(moved).toBeGreaterThan(1);
    expect(d(s.pos.a2, base.a2)).toBeLessThanOrEqual(6.01);
  });

  test('가장 가까운 상대 한 명은 공에 다가가되 겹치지 않음', () => {
    const s = run(passFrames(), 0, 1);
    expect(d(s.pos.a1, [58, 22])).toBeLessThan(d(base.a1, [58, 22]) - 3);
    expect(d(s.pos.a1, [58, 22])).toBeGreaterThan(2);
  });

  test('자동으로 움직인 선수는 원래 붙어 있지 않던 선수에게 3.5m 안까지 겹쳐 서지 않음', () => {
    // h3 가 그린 이동선의 끝이 h2 가 받으러 갈 자리에서 약 2.9m
    const s = run([F(at(), ball0, { arrows: [{ t: 'pass' }] }), F(at({ h3: [55, 23.9] }), [58, 22])], 0, 1);
    expect(s.pos.h3).toEqual([55, 23.9]);
    expect(d(s.pos.h2, s.pos.h3)).toBeGreaterThanOrEqual(3.4);
  });

  test('처음부터 붙어 있던 마크 짝은 억지로 떼어 놓지 않음', () => {
    const over = { h3: [12, 40], a2: [13.8, 40] };
    const s = run([F(at(over), ball0, { arrows: [{ t: 'pass' }] }), F(at(over), [58, 22])], 0, 1);
    expect(d(s.pos.h3, s.pos.a2)).toBeLessThan(3.2);
  });

  test('골키퍼는 거의 제자리', () => {
    const list = [...players, P('ak', 'away', 'GK')];
    const gk = { ak: [102, 34] };
    const frames = [F(at(gk), ball0, { arrows: [{ t: 'pass' }] }), F(at(gk), [90, 8])];
    expect(d(run(frames, 0, 1, list).pos.ak, gk.ak)).toBeLessThanOrEqual(2.01);
  });

  test('공이 처음 자리로 돌아오면 관계없던 선수도 처음 자리로', () => {
    const frames = [F(at(), ball0, { arrows: [{ t: 'pass' }] }), F(at(), [58, 22], { arrows: [{ t: 'pass' }] }), F(at(), ball0)];
    expect(d(run(frames, 1, 1).pos.h3, base.h3)).toBeLessThan(0.5);
  });

  test('경기장 밖으로 나가지 않음', () => {
    const edge = { a2: [103.5, 66.5] };
    const frames = [F(at(edge), ball0, { arrows: [{ t: 'pass' }] }), F(at(edge), [100, 66])];
    const s = run(frames, 0, 1);
    for (const id in s.pos) {
      expect(s.pos[id][0]).toBeGreaterThanOrEqual(0);
      expect(s.pos[id][0]).toBeLessThanOrEqual(105);
      expect(s.pos[id][1]).toBeGreaterThanOrEqual(0);
      expect(s.pos[id][1]).toBeLessThanOrEqual(68);
    }
  });
});

describe('흐름', () => {
  test('장면이 바뀌는 순간에 아무도 순간이동하지 않음', () => {
    const frames = [
      F(at(), ball0, { arrows: [{ t: 'pass' }] }),
      F(at(), [58, 22], { arrows: [{ t: 'pass' }] }),
      F(at({ h3: [40, 55] }), [41.5, 55.8]),
    ];
    const end = run(frames, 0, 1), next = run(frames, 1, 0);
    for (const id in end.pos) expect(d(end.pos[id], next.pos[id])).toBeLessThan(0.01);
  });

  test('다음 단계에 이동선이 있는 선수는 그 출발점에 가 있음', () => {
    const frames = [F(at(), ball0, { arrows: [{ t: 'pass' }] }), F(at(), [58, 22]), F(at({ a2: [70, 40] }), [58, 22])];
    expect(d(run(frames, 1, 0).pos.a2, base.a2)).toBeLessThan(0.01);
  });

  test('모두가 같은 박자로 움직이지는 않음', () => {
    const frames = [F(at(), ball0), F(at({ h2: [72, 20], h3: [32, 40], a1: [65, 40] }), ball0)];
    const s = run(frames, 0, 0.3);
    const prog = id => (s.pos[id][0] - base[id][0]) / 20;
    const list = ['h2', 'h3', 'a1'].map(prog);
    expect(Math.max(...list) - Math.min(...list)).toBeGreaterThan(0.03);
  });

  test('같은 전술은 몇 번을 계산해도 같은 움직임', () => {
    expect(run(passFrames(), 0, 0.37)).toEqual(run(passFrames(), 0, 0.37));
  });
});

describe('슈팅 공 속도', () => {
  const shot = (from, to, arrows = [{ t: 'shot' }]) => [F(at(), from, { arrows }), F(at(), to)];
  test('단계가 길어도 20m 슈팅은 0.4초 안에 골에 도착', () => {
    const [A, B] = shot([85, 34], [105.5, 32]);
    expect(Motion.ballT(A, B, 400 / 2400, 2400)).toBe(1);
    expect(Motion.ballT(A, B, 100 / 2400, 2400)).toBeGreaterThan(0.2);
    expect(Motion.ballT(A, B, 0, 2400)).toBe(0);
  });
  test('화살표 종류가 없어도 골문 안으로 가면 슈팅', () => {
    const [A, B] = shot([85, 34], [105.5, 32], []);
    expect(Motion.ballT(A, B, 0.5, 900)).toBe(1);
  });
  test('패스는 그대로', () => {
    const [A, B] = shot([30, 34], [50, 20], [{ t: 'pass' }]);
    expect(Motion.ballT(A, B, 0.5, 900)).toBe(0.5);
  });
});
