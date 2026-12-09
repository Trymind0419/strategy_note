// 피치노트 본체(단일 HTML)에서 장면 계산에 쓰는 함수와 프리셋 자료를 글자 그대로 뽑아 pn-core.js로 저장.
// 변환기와 미리보기가 본체와 똑같은 계산을 쓰게 하려는 것. 본체가 바뀌면 다시 실행.
// 사용: bun pitchnote/convert/extract-pn-core.mjs "<PitchNote html 경로>"
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, basename } from 'node:path';

const src = process.argv[2];
if (!src) { console.error('PitchNote html 경로가 필요함'); process.exit(1); }
const lines = readFileSync(src, 'utf8').split(/\r?\n/);

// [시작 줄, 끝 줄, 시작 글자, 끝 글자] — 줄 번호는 2026-12-09 사본 기준. 글자가 다르면 멈춤.
const PARTS = [
  [498, 498, 'const clamp=', ';'],
  [500, 501, 'const dist=', ';'],
  [503, 503, 'const clone=', ';'],
  [523, 523, 'const L=105,W=68;', ';'],
  [556, 602, 'function formationSlots(', '}'],
  [725, 727, 'const GH=', '}'],
  [729, 740, 'function blockPos(', '}'],
  [1039, 1039, 'function mkArrow(', '}'],
  [1235, 1269, 'function separate(', '}'],
  [1270, 1360, "const CORNER_SETUP=", '];'],
];

const out = [];
for (const [a, b, head, tail] of PARTS) {
  const chunk = lines.slice(a - 1, b);
  if (!chunk[0].startsWith(head)) throw new Error(`${a}행이 '${head}'로 시작하지 않음: ${chunk[0].slice(0, 60)}`);
  if (!chunk[chunk.length - 1].trimEnd().endsWith(tail)) throw new Error(`${b}행이 '${tail}'로 끝나지 않음`);
  out.push(`/* 본체 ${a}${b > a ? '~' + b : ''}행 */`, ...chunk);
}

const header = [
  `/* 피치노트 본체에서 뽑은 장면 계산 코드. 손으로 고치지 않음(본체와 같아야 함).`,
  `   출처: ${basename(src)} · 추출: extract-pn-core.mjs */`,
];
const dest = join(dirname(fileURLToPath(import.meta.url)), 'pn-core.js');
writeFileSync(dest, [...header, ...out, ''].join('\n'), 'utf8');
console.log(`pn-core.js 저장: ${out.length}줄`);
