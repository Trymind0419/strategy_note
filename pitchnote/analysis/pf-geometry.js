// 팀 간격·커버 섀도·5레인·화면 범위 계산.
// PitchFlow(webapp/src/engine/geometry, features/board/PitchStaticLayer)의 계산을 그대로 옮김.
// 바꾼 것: TypeScript → JS, 점 {xMeters,yMeters} → 피치노트의 [x,y] 배열(미터, 105×68 기준).
// 화면(DOM)·외부 의존성 없음. 피치노트 단일 HTML의 분석 구역에 그대로 붙일 수 있음(export 글자만 지움).

const crossZ = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

/** 볼록 껍질(Andrew monotone chain). 점 2개 이하면 그대로 돌려줌 */
export function convexHull(points) {
  if (points.length <= 2) return points.map(p => [p[0], p[1]]);
  const s = points.map(p => [p[0], p[1]]).sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] - b[0]));
  const lower = [];
  for (const p of s) {
    while (lower.length >= 2 && crossZ(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = s.length - 1; i >= 0; i--) {
    const p = s[i];
    while (upper.length >= 2 && crossZ(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop(); upper.pop();
  return lower.concat(upper);
}

/** 팀 간격: 필드 선수 위치 → 껍질, 넓이(m²), 폭(좌우), 깊이(앞뒤), 중심. 점 3개 미만이면 null */
export function teamCompactness(points) {
  if (points.length < 3) return null;
  const hull = convexHull(points);
  if (hull.length < 3) return null;
  let twice = 0;
  for (let i = 0; i < hull.length; i++) {
    const c = hull[i], n = hull[(i + 1) % hull.length];
    twice += c[0] * n[1] - n[0] * c[1];
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, sx = 0, sy = 0;
  for (const p of points) {
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
    sx += p[0]; sy += p[1];
  }
  return { hull, area: Math.abs(twice) * 0.5, depth: maxX - minX, width: maxY - minY, centroid: [sx / points.length, sy / points.length] };
}

/**
 * 커버 섀도: 공에서 볼 때 수비수 뒤로 가려지는 패스 길(끝이 잘린 부채꼴, 꼭짓점 4개).
 * 수비수가 너무 멀거나(maxDist 초과) 공과 겹치면 null.
 * opt: { length=105, width=68, radius, maxDist, shadowLen } — 작은 경기장은 length에 비례해 줄어듦
 */
export function coverShadowCone(ball, defender, opt = {}) {
  const len = opt.length ?? 105, wid = opt.width ?? 68, k = len / 105;
  const radius = opt.radius ?? Math.max(0.65, 1.05 * k);
  const maxDist = opt.maxDist ?? Math.max(12, 26 * k);
  const shadowLen = opt.shadowLen ?? Math.max(7.5, 16 * k);
  const dx = defender[0] - ball[0], dy = defender[1] - ball[1], dist = Math.hypot(dx, dy);
  if (dist > maxDist || dist < 0.35) return null;
  const base = Math.atan2(dy, dx);
  const half = Math.asin(Math.min(0.88, radius / Math.max(dist, radius + 0.12)));
  const near = Math.max(0.2, dist), far = near + shadowLen;
  const pt = (ang, d) => [Math.min(len, Math.max(0, ball[0] + Math.cos(ang) * d)), Math.min(wid, Math.max(0, ball[1] + Math.sin(ang) * d))];
  return { polygon: [pt(base - half, near), pt(base + half, near), pt(base + half, far), pt(base - half, far)], ballDist: dist };
}

/** 받는 선수가 수비수의 커버 섀도 안에 있는지(패스 길이 막혔는지) */
export function inCoverShadow(ball, defender, receiver, radius = 1.05) {
  const dbx = defender[0] - ball[0], dby = defender[1] - ball[1], rbx = receiver[0] - ball[0], rby = receiver[1] - ball[1];
  const dD = Math.hypot(dbx, dby), rD = Math.hypot(rbx, rby);
  if (dD < 0.3 || rD <= dD) return false;
  let diff = Math.abs(Math.atan2(rby, rbx) - Math.atan2(dby, dbx));
  if (diff > Math.PI) diff = Math.PI * 2 - diff;
  return diff <= Math.asin(Math.min(0.88, radius / Math.max(dD, radius + 0.1)));
}

/** 5레인 경계(y, 미터): 페널티 박스 옆선과 골 에어리어 옆선에 맞춤. 피치노트의 3레인(22.7 / 45.3)보다 촘촘함 */
export const LANES5 = [0, 13.84, 24.84, 43.16, 54.16, 68];
export const LANE5_NAMES = ['왼쪽 측면', '왼쪽 하프스페이스', '중앙', '오른쪽 하프스페이스', '오른쪽 측면'];
/** y 좌표가 속한 레인 번호(0~4). 홈팀 공격 방향(+x) 기준 y 작은 쪽이 왼쪽 */
export function laneOf(y) {
  for (let i = 0; i < 5; i++) if (y < LANES5[i + 1]) return i;
  return 4;
}

/** 화면 범위(미터 viewBox [x, y, w, h]). half는 PitchFlow의 attacking_half(길이 45%~100%)와 같음 */
export const VIEWBOX = { full: [-3, -3, 111, 74], half: [0.45 * 105 - 1.5, -3, 0.55 * 105 + 4.5, 74], box: [70, 4, 38, 60] };

/** 점들이 모두 들어가는 가장 좁은 화면 범위 이름. 가장자리에서 3m는 여유로 둠(토큰 반지름 + 공) */
export function fitView(points) {
  for (const name of ['box', 'half']) {
    const [x, y, w, h] = VIEWBOX[name];
    if (points.every(p => p[0] >= x + 3 && p[0] <= x + w && p[1] >= Math.max(y + 3, 0) && p[1] <= Math.min(y + h - 3, 68))) return name;
  }
  return 'full';
}
