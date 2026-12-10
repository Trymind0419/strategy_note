// 재생할 때만 쓰는 선수 움직임 계산. 저장되는 전술(장면)은 바꾸지 않음.
// 그린 이동은 그대로 두고 나머지만 더함: 패스 받으러 가기 · 공 따라 팀 이동 · 가까운 상대 압박 · 출발 시차.
// 입력: frames [{pos:{id:[x,y]}, ball:[x,y]|null, ballC?:[x,y], arrows:[{t}]}], players 화면에 보이는 선수 [{id,team,role}]
// 같은 입력이면 항상 같은 결과(무작위 없음). 아무 단계·시점이나 바로 계산할 수 있음.
const Motion = (() => {
  const LEN = 105, WID = 68;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  const inside = p => [clamp(p[0], .5, LEN - .5), clamp(p[1], .8, WID - .8)];
  const cap = (v, max) => { const n = Math.hypot(v[0], v[1]); return n > max ? [v[0] * max / n, v[1] * max / n] : v; };
  const smooth = u => u * u * (3 - 2 * u);
  // 선수마다 늘 같은 0~1 값 (출발 시차용)
  const seed = id => { let h = 2166136261; for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 1000) / 1000; };
  const nearest = (list, at, point, max) => {
    let best = null, d = max;
    for (const p of list) { const n = dist(at(p), point); if (n < d) { d = n; best = p; } }
    return best;
  };
  // from 에서 point 쪽으로 가되 gap 만큼 앞에서 멈추고, 최대 max 까지만
  const approach = (from, point, gap, max) => {
    const d = dist(from, point);
    if (d <= gap) return from.slice();
    const v = cap([(point[0] - from[0]) * (d - gap) / d, (point[1] - from[1]) * (d - gap) / d], max);
    return inside([from[0] + v[0], from[1] + v[1]]);
  };
  const drawn = (A, B, id) => !!(A && B && A.pos[id] && B.pos[id] && dist(A.pos[id], B.pos[id]) > .5);
  // 공이 move 만큼 움직였을 때 서 있던 선수가 따라가는 거리: 수비 쪽이 더 많이, 골키퍼는 옆으로 조금
  const follow = (move, role, attacking) => role === 'GK' ? cap([0, .1 * move[1]], 2)
    : attacking ? cap([.22 * move[0], .14 * move[1]], 5) : cap([.24 * move[0], .3 * move[1]], 6);

  // 자동으로 옮긴 선수만 다른 선수와 겹치지 않게 밀어 냄. 말이 겹치지 않는 3.5m 가 기준이고,
  // 단계 시작 때 이미 더 붙어 있던 짝(마크)은 그 간격(최소 2.4m)까지 붙게 둠
  function spread(end, auto, start) {
    const ids = Object.keys(end);
    for (let n = 0; n < 3; n++) for (const i of auto) for (const j of ids) {
      if (i === j) continue;
      const a = end[i], b = end[j], gap = clamp(dist(start[i], start[j]), 2.4, 3.5);
      let dx = a[0] - b[0], dy = a[1] - b[1], d = Math.hypot(dx, dy);
      if (d >= gap) continue;
      if (d < 1e-3) { dx = .6; dy = .8; d = 1; }
      end[i] = inside([b[0] + dx / d * gap, b[1] + dy / d * gap]);
    }
  }

  // 슈팅 구간인지: 슈팅 화살표가 있거나 공이 골문 안(앞 1m 포함)으로 감
  const isShot = (A, B) => (A.arrows || []).some(a => a.t === 'shot')
    || !!(B.ball && (B.ball[0] >= 104 || B.ball[0] <= 1) && B.ball[1] > 28 && B.ball[1] < 40);

  // 공의 진행 비율. 슈팅은 단계 길이(durMs)와 상관없이 거리에 비례한 짧은 시간 안에 도착, 그 밖에는 단계 진행 그대로
  function ballT(A, B, t, durMs) {
    if (!A.ball || !B.ball || !isShot(A, B)) return t;
    const flight = clamp(dist(A.ball, B.ball) * 16, 180, 400);
    return Math.min(1, t * durMs / flight);
  }

  function track(frames, players) {
    const first = frames.find(f => f.ball), ball0 = first ? first.ball : null;
    // base·anchor: 선수가 마지막으로 자리를 잡은 위치와 그때의 공 위치. 서 있는 선수는 거기서 공이 움직인 만큼의 일부만 따라감
    const base = {}, anchor = {}, now = {};
    for (const p of players) {
      const xy = frames[0].pos[p.id];
      if (!xy) continue;
      base[p.id] = xy.slice(); anchor[p.id] = ball0; now[p.id] = xy.slice();
    }
    let team = null;
    const steps = [];
    for (let k = 0; k + 1 < frames.length; k++) {
      const A = frames[k], B = frames[k + 1], C = frames[k + 2];
      const here = players.filter(p => now[p.id] && B.pos[p.id]);
      const ballA = A.ball, ballB = B.ball;
      const moved = !!(ballA && ballB && dist(ballA, ballB) > 1.5);
      const has = t => (A.arrows || []).some(a => a.t === t);
      // 몰고 가는 선수: 이동선이 있고 출발과 도착 모두 공 곁
      const carrier = moved && !has('pass') && !has('shot')
        ? here.find(p => drawn(A, B, p.id) && dist(now[p.id], ballA) < 3.5 && dist(B.pos[p.id], ballB) < 3.5) : null;
      const holder = carrier || (ballA ? nearest(here, p => now[p.id], ballA, 3.5) : null);
      // 공을 가진 팀: 가진 선수 → 없으면 10m 안의 가장 가까운 선수(킥오프처럼 조금 떨어진 배치) → 직전 팀
      const around = holder || (ballA ? nearest(here, p => now[p.id], ballA, 10) : null);
      if (around) team = around.team;
      const passer = holder || around;
      const shot = isShot(A, B);
      // 받는 선수: 공이 떨어지는 곳에서 가장 가까운 같은 편. 거기로 이동선을 그린 선수(어느 편이든)가 있으면 그 선수가 받으므로 따로 정하지 않음
      const taken = moved && here.some(p => p !== passer && drawn(A, B, p.id) && dist(B.pos[p.id], ballB) < 3.5);
      const receiver = moved && !carrier && !shot && !taken
        ? nearest(here.filter(p => p !== passer && (!team || p.team === team)), p => now[p.id], ballB, 14) : null;
      // 압박: 공이 옮겨 간 곳에서 가장 가까운 상대 한 명
      const presser = moved && team && !shot
        ? nearest(here.filter(p => p.team !== team && p.role !== 'GK' && !drawn(A, B, p.id) && !drawn(B, C, p.id)), p => now[p.id], ballB, 25) : null;

      const end = {}, when = {}, auto = [];
      for (const p of here) {
        const id = p.id, from = now[id], r = seed(id);
        let to, win, settle = true;
        if (drawn(A, B, id)) { to = B.pos[id].slice(); win = [r * .18, .9 + r * .1]; }
        else if (p === receiver) { to = approach(from, ballB, 1.3, 11); win = [.08, 1]; auto.push(id); }
        else if (drawn(B, C, id)) { to = B.pos[id].slice(); win = [.1, 1]; }          // 다음 단계 이동선의 출발점으로
        else if (p === presser) { to = approach(from, ballB, 2.6, 7); win = [.25, 1]; auto.push(id); }
        else {
          settle = false; win = [.2 + r * .15, 1];
          if (p === holder && !moved) to = from.slice();
          else {
            const move = ballB && anchor[id] ? [ballB[0] - anchor[id][0], ballB[1] - anchor[id][1]] : [0, 0];
            const off = follow(move, p.role, !team || p.team === team);
            to = off[0] || off[1] ? inside([base[id][0] + off[0], base[id][1] + off[1]]) : base[id].slice();
            if (dist(to, B.pos[id]) > .01) auto.push(id);
          }
        }
        end[id] = to; when[id] = win;
        if (settle) { base[id] = to; anchor[id] = ballB; }
      }
      spread(end, auto, now);

      const moves = {};
      let far = 0;
      for (const p of here) {
        const id = p.id;
        moves[id] = { from: now[id], to: end[id], t0: when[id][0], t1: when[id][1] };
        if (auto.includes(id)) far = Math.max(far, dist(now[id], end[id]));
        now[id] = end[id];
      }
      steps.push({ moves, carrier: carrier ? carrier.id : null, receiver: receiver ? receiver.id : null, far });
    }
    return { frames, steps };
  }

  function sample(tr, k, t) {
    const A = tr.frames[k], B = tr.frames[k + 1], step = tr.steps[k];
    const pos = {};
    for (const id in B.pos) {
      const m = step.moves[id];
      pos[id] = m ? mix(m.from, m.to, smooth(clamp((t - m.t0) / (m.t1 - m.t0), 0, 1))) : mix(A.pos[id] || B.pos[id], B.pos[id], t);
    }
    let ball = B.ball;
    if (A.ball && B.ball) {
      const m = step.carrier && step.moves[step.carrier];
      if (m) {          // 몰고 가는 공은 선수 발밑을 따라감
        const u = smooth(clamp((t - m.t0) / (m.t1 - m.t0), 0, 1)), me = pos[step.carrier];
        const gap = mix([A.ball[0] - m.from[0], A.ball[1] - m.from[1]], [B.ball[0] - m.to[0], B.ball[1] - m.to[1]], u);
        ball = [me[0] + gap[0], me[1] + gap[1]];
      } else if (B.ballC) {
        const u = 1 - t;
        ball = [u * u * A.ball[0] + 2 * u * t * B.ballC[0] + t * t * B.ball[0], u * u * A.ball[1] + 2 * u * t * B.ballC[1] + t * t * B.ball[1]];
      } else ball = mix(A.ball, B.ball, t);
    }
    return { pos, ball };
  }

  return { track, sample, ballT };
})();
export default Motion;
