// 실행: bun test pitchnote/analysis
// 앞의 두 테스트는 PitchFlow 원본(engine/__tests__/geometry.test.ts)의 값을 그대로 옮긴 것.
import { describe, expect, it } from 'bun:test';
import { convexHull, teamCompactness, coverShadowCone, inCoverShadow, laneOf, LANES5, fitView, VIEWBOX } from './pf-geometry.js';

describe('팀 간격', () => {
  it('20m × 10m 사각형 + 안쪽 점 → 껍질 4점, 넓이 200m²', () => {
    const pts = [[10, 10], [30, 10], [30, 20], [10, 20], [20, 15]];
    expect(convexHull(pts).length).toBe(4);
    const m = teamCompactness(pts);
    expect(m.area).toBeCloseTo(200, 4);
    expect(m.depth).toBeCloseTo(20, 4);
    expect(m.width).toBeCloseTo(10, 4);
    expect(m.centroid[0]).toBeCloseTo(20, 4);
  });
  it('피치노트 새 판 4-3-3 필드 선수 10명 → 이름표 값: 면적 1420m² · 폭 50m · 깊이 33m, 중심 (30.45, 34)', () => {
    // 전술판 팀 간격 이름표·범례에 나오는 숫자의 기준값(골키퍼 제외). 껍질은 수비 4 + 윙어 2 = 6점
    const pts = [[18, 9], [15, 77 / 3], [15, 127 / 3], [18, 59], [31.5, 15], [31.5, 34], [31.5, 53], [48, 15], [48, 34], [48, 53]];
    const m = teamCompactness(pts);
    expect(m.hull.length).toBe(6);
    expect(m.area).toBeCloseTo(1420, 6);
    expect(m.width).toBeCloseTo(50, 6);
    expect(m.depth).toBeCloseTo(33, 6);
    expect(m.centroid[0]).toBeCloseTo(30.45, 6);
    expect(m.centroid[1]).toBeCloseTo(34, 6);
  });
  it('점이 3개 미만이거나 한 줄이면 null', () => {
    expect(teamCompactness([[1, 1], [2, 2]])).toBeNull();
    expect(teamCompactness([[1, 1], [2, 2], [3, 3]])).toBeNull();
  });
});

describe('커버 섀도', () => {
  const ball = [50, 34], defender = [60, 34];
  it('꼭짓점 4개, NaN 없음', () => {
    const cone = coverShadowCone(ball, defender);
    expect(cone.polygon.length).toBe(4);
    for (const v of cone.polygon) { expect(Number.isNaN(v[0])).toBe(false); expect(Number.isNaN(v[1])).toBe(false); }
    expect(cone.ballDist).toBeCloseTo(10, 6);
  });
  it('공과 겹친 수비수, 너무 먼 수비수는 null', () => {
    expect(coverShadowCone(ball, [50.1, 34])).toBeNull();
    expect(coverShadowCone(ball, [90, 34])).toBeNull();
  });
  it('수비수 바로 뒤 선수는 막힘, 옆으로 벗어난 선수는 열림', () => {
    expect(inCoverShadow(ball, defender, [72, 34.4])).toBe(true);
    expect(inCoverShadow(ball, defender, [72, 44])).toBe(false);
    expect(inCoverShadow(ball, defender, [55, 34])).toBe(false); // 수비수보다 공에 가까움
  });
  it('작은 경기장(40m)은 범위가 줄어듦', () => {
    expect(coverShadowCone([10, 10], [24, 10], { length: 40, width: 20 })).toBeNull(); // 12m 초과
    expect(coverShadowCone([10, 10], [18, 10], { length: 40, width: 20 })).not.toBeNull();
  });
});

describe('5레인과 화면 범위', () => {
  it('경계는 페널티 박스·골 에어리어 옆선', () => {
    expect(LANES5).toEqual([0, 13.84, 24.84, 43.16, 54.16, 68]);
    expect([5, 20, 34, 50, 60].map(laneOf)).toEqual([0, 1, 2, 3, 4]);
    expect(laneOf(68)).toBe(4);
  });
  it('점이 모두 들어가는 가장 좁은 화면을 고름', () => {
    expect(fitView([[95, 30], [100, 40]])).toBe('box');
    expect(fitView([[60, 10], [100, 40]])).toBe('half');
    expect(fitView([[20, 10], [100, 40]])).toBe('full');
    expect(VIEWBOX.half[0]).toBeCloseTo(45.75, 6);
  });
});
