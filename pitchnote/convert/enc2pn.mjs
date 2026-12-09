// 전술 백과 그림(tactics_data.json, 380×240 픽셀) → 피치노트 시나리오 형식(미터, 자리 키) 초안.
// 결과는 초안. 사람이 검수하고 tweaks.mjs에서 손봄.
// 단독 실행: bun pitchnote/convert/enc2pn.mjs "<tactics_data.json>" [id,id,...]  → 전체 변환 점검표 출력
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const CORE_NAMES = 'L,W,clamp,dist,uid,clone,formationSlots,numberSlots,genTeam,ghostBlock,teamRef,blockPos,teamFrame,minOutfieldX,shapeBoard,separate,mkArrow,buildScenario,CORNER_SETUP,PRESETS,SETPIECES';

/** 피치노트 본체에서 뽑은 장면 계산 코드를 불러옴 */
export function loadCore() {
  const src = readFileSync(join(HERE, 'pn-core.js'), 'utf8');
  return new Function(`${src}\nreturn {${CORE_NAMES}};`)();
}

/* ---------- 좌표 환산: 픽셀 → 미터 (홈팀이 +x 방향 공격, y 작은 쪽이 공격 기준 왼쪽) ---------- */
const pw = pts => v => {
  let i = 0;
  while (i < pts.length - 2 && v > pts[i + 1][0]) i++;
  const [a, A] = pts[i], [b, B] = pts[i + 1];
  return A + (v - a) / (b - a) * (B - A);
};
const r1 = v => Math.round(v * 10) / 10;
const VIEWS = {
  // 경기장 전체: 사각형 x16..364, y16..224
  full: (() => { const X = pw([[16, 0], [364, 105]]), Y = pw([[16, 0], [224, 68]]); return (x, y) => [X(x), Y(y)]; })(),
  // 공격 절반: x22=중앙선, x254=페널티 박스 선, y44·y196=박스 옆선
  'att-half': (() => {
    const X = pw([[22, 52.5], [254, 88.5], [364, 105]]), Y = pw([[16, 0], [44, 13.84], [196, 54.16], [224, 68]]);
    return (x, y) => [X(x), Y(y)];
  })(),
  // 박스 확대: 골문이 위. 세로(y)가 골라인에서의 거리, 가로(x)가 좌우
  'box-zoom': (() => {
    const D = pw([[22, 0], [64, 5.5], [108, 11], [146, 16.5], [215, 26.5]]);
    const S = pw([[20, 0], [64, 13.84], [126, 24.84], [158, 30.34], [190, 34], [222, 37.66], [254, 43.16], [316, 54.16], [360, 68]]);
    return (x, y) => [105 - D(y), S(x)];
  })(),
};
export const toMeters = (view, x, y) => { const p = VIEWS[view](x, y); return [r1(p[0]), r1(p[1])]; };

/* ---------- 선수 표기 → 자리 종류 힌트 ---------- */
const HINT = {
  a: { GK: ['GK'], CB: ['CB'], 'CB!': ['CB'], LCB: ['CB'], RCB: ['CB'], LB: ['FB'], RB: ['FB'], LWB: ['FB', 'WM'], RWB: ['FB', 'WM'],
    6: ['CM', 'DM'], 8: ['CM', 'AM', 'DM'], CM: ['CM', 'DM', 'AM'], 10: ['AM', 'CM'], LM: ['WM', 'W', 'CM'], RM: ['WM', 'W', 'CM'],
    LW: ['W', 'WM'], RW: ['W', 'WM'], IW: ['W', 'WM'], 9: ['ST'], F9: ['ST'], TW: ['ST'] },
  d: { GK: ['GK'], CB: ['CB'], LB: ['FB'], RB: ['FB'], ST: ['ST'], CM: ['CM', 'DM'], M: ['CM', 'DM', 'WM', 'AM'] },
};
const sideOf = label => (/^(L[BWM]|LWB|LCB)$/.test(label) ? 'L' : /^(R[BWM]|RWB|RCB)$/.test(label) ? 'R' : null);

/** 최소 비용 배정(선수 n ≤ 자리 m ≤ 11). cost[i][j] */
function solveAssign(cost) {
  const n = cost.length, m = n ? cost[0].length : 0, memo = new Map();
  const go = (i, mask) => {
    if (i === n) return [0, []];
    const k = i * 4096 + mask;
    if (memo.has(k)) return memo.get(k);
    let best = [Infinity, []];
    for (let j = 0; j < m; j++) {
      if (mask & (1 << j)) continue;
      const [c, rest] = go(i + 1, mask | (1 << j));
      if (cost[i][j] + c < best[0]) best = [cost[i][j] + c, [j, ...rest]];
    }
    memo.set(k, best);
    return best;
  };
  return go(0, 0)[1];
}

const TONE = [[/250,\s*204,\s*21/, 'aim'], [/56,\s*189,\s*248/, 'ours'], [/(248,\s*113,\s*113|239,\s*68,\s*68)/, 'theirs']];
const toneOf = color => (TONE.find(([re]) => re.test(color)) || [0, 'note'])[1];

const NEAR = 14; // 픽셀. 선 끝과 선수를 같은 것으로 볼 거리
const hyp = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * 백과 전술 하나를 피치노트 시나리오 초안으로 바꿈.
 * opt: { home, away, dropPlayers:[백과 선수 id], dropLines:[줄 번호], air:[단계 번호] }
 */
export function convertTactic(t, core, opt = {}) {
  const g = t.diagram, view = g.pitch;
  const M = (x, y) => toMeters(view, x, y);
  const homeF = opt.home || '4-3-3', awayF = opt.away || '4-4-2';
  const flags = [];
  const players = g.players.filter(p => !(opt.dropPlayers || []).includes(p.id));
  const lines = g.lines.map((l, i) => ({ ...l, i })).filter(l => !(opt.dropLines || []).includes(l.i));
  const cur = {};
  players.forEach(p => { cur[p.id] = { x: p.x, y: p.y }; });
  const find = (pt, pos, prefer) => {
    let best = null, bd = NEAR + 1e-9;
    for (const pass of [prefer, null]) {
      for (const p of players) {
        if (pass && p.t !== pass) continue;
        const d = hyp(pos[p.id], pt);
        if (d <= bd) { bd = d; best = p; }
      }
      if (best) return best;
    }
    return null;
  };

  /* 1) seq → 단계. 한 단계에 공 사건(드리블·패스)은 하나 */
  let ball = g.ball ? { x: g.ball.x, y: g.ball.y } : null;
  let holder = ball ? find(ball, cur, 'a') : null;
  if (ball && !holder) flags.push('처음에 공 가진 선수 없음');
  const snap = () => Object.fromEntries(players.map(p => [p.id, { ...cur[p.id] }]));
  const raw = [{ pos: snap(), holder: holder && holder.id, ball: ball && { ...ball }, ev: null, moved: [] }];
  const seqs = [...new Set(lines.map(l => l.seq || 1))].sort((a, b) => a - b);
  for (const s of seqs) {
    const ls = lines.filter(l => (l.seq || 1) === s);
    const moves = ls.filter(l => l.type === 'run' || l.type === 'def-move');
    const screens = ls.filter(l => l.type === 'screen');
    const evs = [...ls.filter(l => l.type === 'dribble'), ...ls.filter(l => l.type === 'pass')];
    if (evs.length > 1) flags.push(`seq ${s}: 공 사건 ${evs.length}개 → 단계 나눔`);
    const groups = evs.length ? evs.map((ev, k) => ({ ev, moves: k ? [] : moves, screens: k ? [] : screens })) : [{ ev: null, moves, screens }];
    for (const grp of groups) {
      const before = snap(), moved = [], scr = [];
      for (const l of grp.moves) {
        const who = find({ x: l.x1, y: l.y1 }, before, l.type === 'def-move' ? 'd' : 'a');
        if (!who) { flags.push(`줄 ${l.i}: 출발 선수 못 찾음(${l.type})`); continue; }
        cur[who.id] = { x: l.x2, y: l.y2 };
        moved.push(who.id);
        if (l.curve) flags.push(`줄 ${l.i}: 휘어진 달리기 → 직선으로`);
      }
      for (const l of grp.screens) {
        const who = find({ x: l.x1, y: l.y1 }, before, 'a');
        scr.push({ by: who && who.id, p: [M(l.x1, l.y1), M(l.x2, l.y2)] });
        if (!who) flags.push(`줄 ${l.i}: 스크린 선수 못 찾음`);
      }
      const step = { ev: null, moved, screens: scr };
      const ev = grp.ev;
      // 공 가진 선수가 드리블 없이 달리기만 하면(더미 런 등) 공은 제자리에 둠
      if ((!ev || ev.type !== 'dribble') && holder && moved.includes(holder.id)) holder = null;
      if (ev) {
        const a = { x: ev.x1, y: ev.y1 }, b = { x: ev.x2, y: ev.y2 };
        if (ball && hyp(a, ball) > NEAR) flags.push(`줄 ${ev.i}: 공 위치와 선 시작점이 떨어져 있음`);
        if (ev.type === 'dribble') {
          const who = find(a, before, 'a');
          if (who) { cur[who.id] = { ...b }; moved.push(who.id); holder = who; } else flags.push(`줄 ${ev.i}: 드리블 선수 못 찾음`);
          ball = { ...b };
          step.ev = { kind: 'drib', by: who && who.id };
        } else {
          const end = M(b.x, b.y);
          const shot = end[0] >= 104.2 && Math.abs(end[1] - 34) <= 5.5;
          const passer = find(a, before, 'a');
          const recv = shot ? null : find(b, cur, passer ? passer.t : 'a');
          let ctrl = null;
          if (ev.curve) { // 백과: 가운데 점에서 수직으로 curve 픽셀만큼 민 점이 조절점
            const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
            ctrl = M((a.x + b.x) / 2 - dy / d * ev.curve, (a.y + b.y) / 2 + dx / d * ev.curve);
          }
          const from = M(a.x, a.y), len = Math.hypot(end[0] - from[0], end[1] - from[1]);
          step.ev = { kind: shot ? 'shot' : 'pass', by: passer && passer.id, to: recv && recv.id, end, ctrl, len,
            intoRun: !!(recv && moved.includes(recv.id)) };
          if (!shot && !recv) flags.push(`줄 ${ev.i}: 패스 받는 선수 없음 → 공간 패스`);
          ball = { ...b };
          holder = recv || null;
        }
      }
      raw.push({ pos: snap(), holder: holder && holder.id, ball: ball && { ...ball }, ...step });
    }
  }
  if (!lines.some(l => l.type === 'pass')) flags.push('패스 없음');

  /* 2) 자리 배정: 팀 블록 모델이 놓는 위치와의 거리 + 종류·좌우 벌점 */
  const h = core.genTeam('home', homeF, true), a = core.genTeam('away', awayF, true);
  const all = [...h.players, ...a.players], base = { ...h.pos, ...a.pos };
  const refs = { home: core.minOutfieldX(all, 'home', base), away: core.minOutfieldX(all, 'away', base) };
  const ball0 = raw[0].ball ? M(raw[0].ball.x, raw[0].ball.y) : [52.5, 34];
  const slotOf = {}, info = [];
  for (const [code, team] of [['a', 'home'], ['d', 'away']]) {
    const pre = team === 'home' ? 'h:' : 'a:', forced = opt.slots || {};
    let mine = players.filter(p => p.t === code), slots = all.filter(p => p.team === team);
    // 검수에서 자리를 직접 정한 선수는 먼저 배정
    for (const p of mine.filter(q => forced[q.id])) {
      const s = slots.find(x => pre + x.key === forced[p.id]);
      if (!s) { flags.push(`지정한 자리 ${forced[p.id]} 없음`); continue; }
      slotOf[p.id] = forced[p.id];
      info.push({ src: p.id, label: p.l, team, slot: slotOf[p.id], num: s.num, role: s.role });
      slots = slots.filter(x => x !== s);
    }
    mine = mine.filter(p => !slotOf[p.id]);
    if (mine.length > slots.length) { flags.push(`${team} 선수 ${mine.length}명 > 자리 ${slots.length}`); mine.length = slots.length; }
    const shaped = slots.map(s => core.shapeBoard(s, base[s.id], refs[team], ball0, team === 'home'));
    const cost = mine.map(p => {
      const P = M(p.x, p.y), hint = HINT[code][p.l], side = sideOf(p.l);
      return slots.map((s, j) => {
        let c = core.dist(P, shaped[j]);
        if (s.role === 'GK') c += p.l === 'GK' ? 0 : 500;
        else if (p.l === 'GK') c += 500;
        else if (hint && !hint.includes(s.role)) c += 18;
        if (hint && /^\d+$/.test(p.l) && +p.l === s.num) c -= 3;
        if (side) { const top = base[s.id][1] < 34; const wantTop = (side === 'L') === (team === 'home'); if (top !== wantTop) c += 12; }
        return c;
      });
    });
    solveAssign(cost).forEach((j, i) => {
      const s = slots[j], p = mine[i];
      slotOf[p.id] = pre + s.key;
      info.push({ src: p.id, label: p.l, team, slot: slotOf[p.id], num: s.num, role: s.role });
    });
  }
  const numOf = Object.fromEntries(info.map(x => [x.src, x.num]));
  const teamOf = Object.fromEntries(info.map(x => [x.src, x.team]));
  const who = id => (teamOf[id] === 'away' ? '상대 ' : '') + numOf[id] + '번';

  /* 3) 시나리오 단계 */
  const steps = raw.map((f, k) => {
    const st = {};
    const o = {};
    for (const p of players) if (slotOf[p.id]) { const m = M(f.pos[p.id].x, f.pos[p.id].y); o[slotOf[p.id]] = [core.clamp(m[0], -1.5, 106.5), core.clamp(m[1], -1.5, 69.5)]; }
    const ev = f.ev, movers = (f.moved || []).filter(id => slotOf[id]);
    const runTxt = movers.filter(id => !ev || (id !== ev.by || ev.kind !== 'drib')).map(who);
    let cap = '';
    if (k === 0) {
      if (f.holder && slotOf[f.holder]) st.hold = slotOf[f.holder]; else if (f.ball) st.ball = M(f.ball.x, f.ball.y);
      cap = (g.caption || '').replace(/\s+/g, ' ').trim();
    } else if (ev && ev.kind === 'drib') {
      if (ev.by && slotOf[ev.by]) st.hold = slotOf[ev.by]; else st.ball = M(f.ball.x, f.ball.y);
      st.drib = true;
      cap = `${ev.by ? who(ev.by) : ''} 드리블`;
    } else if (ev && ev.kind === 'shot') {
      st.ball = [105.6, r1(core.clamp(ev.end[1], 31.2, 36.8))]; st.shot = true;
      cap = `${ev.by ? who(ev.by) : ''} 슈팅`;
    } else if (ev) {
      if (ev.to && slotOf[ev.to]) st.hold = slotOf[ev.to]; else st.ball = ev.end;
      if (ev.ctrl) st.curve = ev.ctrl;
      if ((ev.ctrl && ev.len > 22) || (opt.air || []).includes(k)) st.air = true;
      if (!ev.to || ev.intoRun) st.land = true;
      cap = `${ev.by ? who(ev.by) : ''} → ${ev.to ? who(ev.to) : '빈 공간'} ${st.air ? '공중 패스' : '패스'}`;
    } else {
      if (f.holder && slotOf[f.holder]) st.hold = slotOf[f.holder]; else if (f.ball) st.ball = M(f.ball.x, f.ball.y);
    }
    if (k && runTxt.length) cap = cap ? `${cap}. ${runTxt.join('·')} 이동` : `${runTxt.join('·')} 이동`;
    if (f.screens && f.screens.length) st.screens = f.screens.map(s => ({ by: s.by && slotOf[s.by], p: s.p }));
    st.o = o; st.cap = cap.trim();
    return st;
  });

  /* 4) 구역 강조 */
  const zones = (g.zones || []).map(z => {
    const base0 = { tone: toneOf(z.color), label: z.label || '' };
    if (z.type === 'rect') { const p = M(z.x, z.y), q = M(z.x + z.w, z.y + z.h); return { ...base0, shape: 'rect', a: [Math.min(p[0], q[0]), Math.min(p[1], q[1])], b: [Math.max(p[0], q[0]), Math.max(p[1], q[1])] }; }
    if (z.type === 'ellipse') {
      const c = M(z.cx, z.cy), e1 = M(z.cx + z.rx, z.cy + z.ry), e0 = M(z.cx - z.rx, z.cy - z.ry);
      return { ...base0, shape: 'ellipse', c, r: [r1(Math.abs(e1[0] - e0[0]) / 2), r1(Math.abs(e1[1] - e0[1]) / 2)] };
    }
    return { ...base0, shape: 'poly', pts: z.points.trim().split(/\s+/).map(s => { const [x, y] = s.split(',').map(Number); return M(x, y); }) };
  });

  return { id: t.id, title: t.title, view, flags, map: info, def: { home: homeF, away: awayF, steps, zones } };
}

/** 초안이 본체 계산으로 실제로 열리는지 확인. 지정한 위치와 계산된 위치의 최대 차이(m)를 돌려줌 */
export function checkDef(def, core) {
  const st = core.buildScenario({ title: 'check', ...def });
  const key = {};
  st.players.forEach(p => { key[(p.team === 'home' ? 'h:' : 'a:') + p.key] = p.id; });
  let maxDev = 0, bad = 0;
  def.steps.forEach((s, k) => {
    for (const slot in s.o || {}) {
      const id = key[slot];
      if (!id) { bad++; continue; }
      maxDev = Math.max(maxDev, core.dist(st.frames[k].pos[id], s.o[slot]));
    }
    if (s.hold && !key[s.hold]) bad++;
  });
  return { frames: st.frames.length, arrows: st.frames.map(f => f.arrows.map(x => x.t).join('+') || '-'), maxDev: r1(maxDev), badKeys: bad, state: st };
}

if (import.meta.main) {
  const file = process.argv[2];
  if (!file) { console.error('tactics_data.json 경로가 필요함'); process.exit(1); }
  const only = process.argv[3] ? process.argv[3].split(',') : null;
  const data = JSON.parse(readFileSync(file, 'utf8'));
  const core = loadCore();
  let clean = 0, total = 0;
  for (const t of data.tactics) {
    if (only && !only.includes(t.id)) continue;
    total++;
    const r = convertTactic(t, core), c = checkDef(r.def, core);
    if (!r.flags.length) clean++;
    console.log(`${t.id.padEnd(20)} ${r.view.padEnd(8)} 단계 ${String(c.frames).padStart(2)}  위치 차이 ${String(c.maxDev).padStart(4)}m  ${c.arrows.join(' | ')}`);
    for (const f of r.flags) console.log(`    ! ${f}`);
    if (only) {
      console.log('    자리:', r.map.map(m => `${m.label}→${m.slot}(${m.num})`).join(' '));
      r.def.steps.forEach((s, k) => console.log(`    ${k}: ${JSON.stringify(s)}`));
      console.log('    구역:', JSON.stringify(r.def.zones));
    }
  }
  console.log(`\n${total}종 중 표시 없음 ${clean}종, 검수 표시 ${total - clean}종`);
}
