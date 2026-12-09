// 초안 13종(drafts/seed-drafts.json)과 검수용 미리보기(preview/index.html)를 만듦.
// 사용: bun pitchnote/convert/build.mjs "<tactics_data.json>" ["<diagrams_svg 폴더>"]
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadCore, convertTactic, checkDef } from './enc2pn.mjs';
import { SEEDS, AUTO_NOTE } from './tweaks.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const [encFile, svgDir] = process.argv.slice(2);
if (!encFile) { console.error('tactics_data.json 경로가 필요함'); process.exit(1); }

const core = loadCore();
const enc = JSON.parse(readFileSync(encFile, 'utf8'));
const svgFiles = svgDir ? readdirSync(svgDir) : [];
const clone = o => JSON.parse(JSON.stringify(o));

const items = [], preview = [];
for (const seed of SEEDS) {
  let def, meta = { n: seed.n, src: seed.src, review: [...(seed.review || [])] }, srcSvg = null;
  if (seed.src.kind === 'preset') {
    const p = core[seed.src.from].find(x => x.title === seed.src.title);
    if (!p) throw new Error(`프리셋 없음: ${seed.src.title}`);
    def = { home: p.home, away: p.away, steps: clone(p.steps), zones: clone(seed.zones || []) };
    if (p.poss) def.poss = p.poss;
    if (p.kind) def.kind = p.kind;
    // 합친 표현 규칙용 표시: 휘어진 패스(크로스·롱볼) = 공중 패스, 뛰는 선수 앞 공간 패스 = 착지 원
    def.steps.forEach((s, k) => { if (s.curve && !s.shot) s.air = true; if ((seed.land || []).includes(k)) s.land = true; });
  } else {
    const t = enc.tactics.find(x => x.id === seed.src.enc);
    if (!t) throw new Error(`백과 전술 없음: ${seed.src.enc}`);
    const r = convertTactic(t, core, seed.opt || {});
    def = r.def;
    for (const fn of seed.post || []) fn(def);
    // 검수에서 자리를 고정한 선수(그림에 없던 선수가 빈 공간을 막을 때): 모든 장면에 같은 위치
    for (const slot in seed.pins || {}) def.steps.forEach(s => { if (!s.o[slot]) s.o[slot] = seed.pins[slot]; });
    meta.src = { ...seed.src, name: t.title, view: t.diagram.pitch };
    meta.map = r.map.map(m => ({ label: m.label, team: m.team, slot: m.slot, num: m.num }));
    meta.review = [...r.flags.map(f => `자동 점검: ${f}`), ...meta.review, AUTO_NOTE];
    const f = svgFiles.find(n => n.replace(/^\d+_/, '').replace(/\.svg$/, '') === seed.src.enc);
    if (f) srcSvg = 'data:image/svg+xml;base64,' + readFileSync(join(svgDir, f)).toString('base64');
  }
  const chk = checkDef(def, core);
  if (chk.badKeys) throw new Error(`${seed.id}: 없는 자리 키 ${chk.badKeys}개`);
  meta.frames = chk.frames; meta.maxDev = chk.maxDev;
  const { zones, ...scn } = def;
  const item = { id: seed.id, ...seed.card, ...scn, zones, _meta: meta };
  items.push(item);
  preview.push(srcSvg ? { ...item, _srcSvg: srcSvg } : item);
  console.log(`${String(seed.n).padStart(2)} ${seed.id.padEnd(18)} ${seed.src.kind.padEnd(6)} 장면 ${chk.frames}  위치 차이 ${chk.maxDev}m  검수 메모 ${meta.review.length}`);
  // 점검: 노림·우위 구역 안이나 패스 길 위에 자동 배치된 선수가 있는지
  if (seed.src.kind === 'enc') {
    const st = chk.state, pinned = new Set();
    const keyOf = p => (p.team === 'home' ? 'h:' : 'a:') + p.key;
    def.steps.forEach(s => Object.keys(s.o).forEach(k => pinned.add(k)));
    const inZone = (z, p) => z.shape === 'rect' ? p[0] >= z.a[0] && p[0] <= z.b[0] && p[1] >= z.a[1] && p[1] <= z.b[1]
      : z.shape === 'ellipse' ? ((p[0] - z.c[0]) / z.r[0]) ** 2 + ((p[1] - z.c[1]) / z.r[1]) ** 2 <= 1 : false;
    const segDist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
    st.frames.forEach((f, k) => {
      for (const p of st.players) {
        if (p.role === 'GK') continue;
        // 그림에 있던 상대도 패스 길 가운데(앞 25%·끝 10% 제외)를 막고 서 있으면 표시
        if (p.team === 'away' && pinned.has(keyOf(p))) {
          for (const a of f.arrows) {
            if (a.t !== 'pass' || (def.steps[k + 1] || {}).air) continue;
            const A = a.p[0], B = a.p[1], dx = B[0] - A[0], dy = B[1] - A[1], t = ((f.pos[p.id][0] - A[0]) * dx + (f.pos[p.id][1] - A[1]) * dy) / (dx * dx + dy * dy || 1);
            if (t > .25 && t < .9 && segDist(f.pos[p.id], A, B) < 2.6) console.log(`      장면 ${k + 1}: pass 길 가운데 그림 속 상대 ${p.num}번(${keyOf(p)}) [${f.pos[p.id].map(v => v.toFixed(0))}]  길 [${A.map(v => v.toFixed(0))}]→[${B.map(v => v.toFixed(0))}]`);
          }
          continue;
        }
        if (pinned.has(keyOf(p))) continue;
        const pos = f.pos[p.id], who = `${p.team === 'away' ? '상대 ' : ''}${p.num}번(${keyOf(p)}) [${pos.map(v => v.toFixed(0))}]`;
        for (const z of zones || []) if (inZone(z, pos) && (z.tone === 'ours' || (z.tone === 'aim' && p.team === 'away'))) console.log(`      장면 ${k + 1}: '${z.label}' 구역 안 ${who}`);
        if (p.team === 'away') for (const a of f.arrows) if ((a.t === 'pass' || a.t === 'shot' || a.t === 'drib') && !(def.steps[k + 1] || {}).air && segDist(pos, a.p[0], a.p[1]) < 2.2) console.log(`      장면 ${k + 1}: ${a.t} 길 위 ${who}`);
      }
    });
  }
}

mkdirSync(join(ROOT, 'drafts'), { recursive: true });
writeFileSync(join(ROOT, 'drafts', 'seed-drafts.json'),
  JSON.stringify({ note: '피치노트 기본 전술 초안. steps는 본체 loadScenario 형식. air·land·zones는 합친 표현 규칙용 새 필드(지금 본체는 무시).', items }, null, 1), 'utf8');

const inline = s => s.replace(/<\/script/gi, '<\\/script');
const tpl = readFileSync(join(ROOT, 'preview', 'template.html'), 'utf8');
const html = tpl
  .replace('/*__PN_CORE__*/', () => inline(readFileSync(join(HERE, 'pn-core.js'), 'utf8')))
  .replace('/*__PF_GEOM__*/', () => inline(readFileSync(join(ROOT, 'analysis', 'pf-geometry.js'), 'utf8').replace(/^export /gm, '')))
  .replace('/*__DATA__*/', () => 'const DATA=' + inline(JSON.stringify({ items: preview })) + ';');
writeFileSync(join(ROOT, 'preview', 'index.html'), html, 'utf8');
console.log(`\ndrafts/seed-drafts.json ${items.length}종, preview/index.html ${(html.length / 1024).toFixed(0)}KB`);
