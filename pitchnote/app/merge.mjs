// 피치노트 원본 사본(pitchnote-src.html)에 patches.txt의 변경을 차례로 적용해 index.html을 만듦.
// 사용: bun pitchnote/app/merge.mjs                  원본 사본 → pitchnote-merged.html, index.html
//       bun pitchnote/app/merge.mjs <본체.html> <결과.html>   다른 본체(예: 라이브 최신본)에 같은 변경 적용
//       bun pitchnote/app/merge.mjs --with <추가 목록.txt> [--with …] --out <결과.html>
//                                                    patches.txt 뒤에 추가 목록을 차례로 더 적용 (기능 하나만 따로 만들어 볼 때)
// 원본 사본은 고치지 않음. 각 old는 본체에 딱 한 번 나와야 하고, 아니면 멈춤(본체가 바뀌었다는 뜻).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..');
const read = p => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const argv = process.argv.slice(2), extra = [], rest = [];
let outOpt = null;
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--with') extra.push(argv[++i]);
  else if (argv[i] === '--out') outOpt = argv[++i];
  else rest.push(argv[i]);
}
const SRC = rest[0], OUT = outOpt || rest[1];
if (SRC && !OUT) throw new Error('본체를 지정하면 결과 파일 이름도 필요');
if (extra.length && !OUT) throw new Error('--with 를 쓰면 --out 도 필요');
let html = read(SRC || join(HERE, 'pitchnote-src.html'));

// 본체 LIBRARY와 같은 글자 모양(따옴표 없는 키, 작은따옴표 문자열)으로 적기
const isId = k => /^[A-Za-z_$][\w$]*$/.test(k);
const lit = v => Array.isArray(v) ? '[' + v.map(lit).join(',') + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).map(k => (isId(k) ? k : lit(k)) + ':' + lit(v[k])).join(',') + '}'
  : typeof v === 'string' ? "'" + v.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'" : String(v);
const drafts = JSON.parse(read(join(ROOT, 'drafts', 'seed-drafts.json'))).items;
const libraryItems = [' /* 아래 13종: 본체 프리셋·세트피스 움직임 6종 + 전술 백과 그림 변환 7종. pitchnote/convert 로 만든 초안 */',
  ...drafts.map(it => {
    const { _meta, steps, zones, ...head } = it;
    return ` {${Object.keys(head).map(k => k + ':' + lit(head[k])).join(',')},` + (zones && zones.length ? `\n  zones:${lit(zones)},` : '')
      + `\n  steps:[\n${steps.map(s => '  ' + lit(s)).join(',\n')}]},`;
  })].join('\n');
const pfGeometry = read(join(ROOT, 'analysis', 'pf-geometry.js')).replace(/^export /gm, '').trim();
// 재생 움직임 계산(analysis/motion.js)은 시험하는 파일 그대로 넣음
const motion = read(join(ROOT, 'analysis', 'motion.js')).replace(/^export .*$/gm, '').trim();
const fill = { LIBRARY_ITEMS: libraryItems, PF_GEOMETRY: pfGeometry, MOTION: motion };

const blocks = [join(HERE, 'patches.txt'), ...extra].flatMap(f => read(f).split(/^=== /m).slice(1)), failed = [];
for (const b of blocks) {
  const name = b.slice(0, b.indexOf('\n'));
  const m = b.match(/\n--- old\n([\s\S]*?)\n--- new\n([\s\S]*)$/);
  if (!m) throw new Error(`형식 오류: ${name}`);
  const old = m[1], neu = m[2].replace(/\n+$/, '').replace(/\{\{(\w+)\}\}/g, (_, k) => { if (!(k in fill)) throw new Error(`채울 값 없음: ${k}`); return fill[k]; });
  const n = html.split(old).length - 1;
  if (n !== 1) { failed.push(`'${name}': old가 본체에 ${n}번 나옴(1번이어야 함)`); continue; }
  html = html.replace(old, () => neu);
}
if (failed.length) { console.error([`적용 안 됨 ${failed.length}건 (아무것도 저장하지 않음)`, ...failed].join('\n')); process.exit(1); }
if (/<\/script/i.test(libraryItems + pfGeometry + motion)) throw new Error('넣는 글자에 </script 가 있음');
// 원본은 아티팩트용 조각(문서 머리 없음). 같은 모양 그대로는 pitchnote-merged.html 로,
// 브라우저에서 바로 열어 볼 것은 글자 인코딩·화면 폭 선언을 앞에 붙여 index.html 로 저장
if (OUT) { writeFileSync(OUT, html, 'utf8'); console.log(`변경 ${blocks.length}건 적용 (기본 전술 ${drafts.length}종 추가) → ${OUT}`); process.exit(0); }
writeFileSync(join(HERE, 'pitchnote-merged.html'), html, 'utf8');
const shell = /^\s*<!doctype/i.test(html) ? '' : ['<!doctype html>', '<html lang="ko">', '<meta charset="utf-8">', '<meta name="viewport" content="width=device-width,initial-scale=1">', ''].join('\n');
writeFileSync(join(HERE, 'index.html'), shell + html, 'utf8');
console.log(`변경 ${blocks.length}건 적용 (기본 전술 ${drafts.length}종 추가) → app/pitchnote-merged.html, app/index.html`);
