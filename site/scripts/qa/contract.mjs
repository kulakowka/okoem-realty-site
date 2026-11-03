#!/usr/bin/env node
// Гейт [contract] по src (SPEC §6.3, §7.3, D73; минимум до фазы 1 — D124): атрибуты data-*, цели commandfor,
// якоря <a href="#…"> и острова — только из канона src/types/contracts.ts. По dist и вариантам пропсов — фаза 1 (qa).
//   node scripts/qa/contract.mjs [--json file]   код 1 — есть нарушения, строки «✗ …»
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ANCHORS, DATA_ATTRS, DIALOG_IDS, ISLANDS } from '../../src/types/contracts.ts';

const SITE = fileURLToPath(new URL('../..', import.meta.url));
/** Стандартные атрибуты вне канона: data-nosnippet — директива поисковиков (слой бара и cookie, 60 §60.5) */
const EXTERNAL = new Set(['nosnippet']);
/** Локальные якоря страниц (§7.3 Д): #spisok (T09), #q{n} (/faq/), #k{n}, #k{n}-e{m} (T10) */
const LOCAL_ANCHOR = /^(?:spisok|q\d+|k\d+|k\d+-e\d+)$/;
const KNOWN_ANCHORS = new Set([...DIALOG_IDS, ...ANCHORS]);
const DATA = new Set([...DATA_ATTRS, ...EXTERNAL]);

/** Без комментариев JS/CSS/HTML: в пояснениях можно называть запрещённое */
export const stripComments = (src) =>
  src
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\'"`])\/\/[^\n]*/g, '$1');

const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/**
 * Нарушения канона в одном файле
 * @param {string} file — путь от site/
 * @param {string} src
 * @returns {string[]}
 */
export function checkFile(file, src) {
  const out = [];
  const code = stripComments(src);
  const at = (i) => `${file}:${code.slice(0, i).split('\n').length}`;
  for (const m of code.matchAll(/(?<![\w-])data-([a-z][a-z0-9-]*)(?=[\s=>"'`}/]|$)/g))
    if (!DATA.has(m[1])) out.push(`[contract] ${at(m.index)}: data-${m[1]} вне §7.3 Е`);
  for (const m of code.matchAll(/\.dataset\.([a-zA-Z]+)/g))
    if (!DATA.has(kebab(m[1]))) out.push(`[contract] ${at(m.index)}: dataset.${m[1]} (data-${kebab(m[1])}) вне §7.3 Е`);
  for (const m of code.matchAll(/\scommandfor="([^"{]+)"/g))
    if (!DIALOG_IDS.includes(m[1])) out.push(`[contract] ${at(m.index)}: commandfor="${m[1]}" — не диалог §7.3 Д`);
  for (const m of code.matchAll(/<a\b[^>]*?\shref="#([^"{]+)"/g))
    if (!KNOWN_ANCHORS.has(m[1]) && !LOCAL_ANCHOR.test(m[1])) out.push(`[contract] ${at(m.index)}: якорь #${m[1]} вне §7.3 Д`);
  const island = /^src\/components\/([^/]+)\/islands\/([a-z][a-z0-9-]*)\.ts$/.exec(file);
  if (island) {
    const [, dir, tag] = island;
    const spec = ISLANDS[tag];
    if (!spec) out.push(`[contract] ${file}: остров <${tag}> вне §7.3 Ж (новый остров — только через ядро)`);
    else if (spec.dir !== dir) out.push(`[contract] ${file}: остров <${tag}> — папка ${spec.dir}, не ${dir}`);
    const defined = [...code.matchAll(/customElements\.define\(\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
    if (!defined.includes(tag)) out.push(`[contract] ${file}: нет customElements.define('${tag}')`);
  }
  return out;
}

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.name.startsWith('.') ? [] : e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );

/** Все нарушения по src (без тестов и витрин src/dev/) + острова канона без файла */
export function contractIssues(root = SITE) {
  const files = walk(join(root, 'src'))
    .map((f) => relative(root, f).replace(/\\/g, '/'))
    .filter((f) => /\.(?:astro|ts|mjs)$/.test(f) && !/\.test\.|^src\/dev\/|\/\.generated\//.test(f) && f !== 'src/types/contracts.ts');
  const out = files.flatMap((f) => checkFile(f, readFileSync(join(root, f), 'utf8')));
  const have = new Set(files);
  for (const [tag, spec] of Object.entries(ISLANDS))
    if (!have.has(`src/components/${spec.dir}/islands/${tag}.ts`))
      out.push(`[contract] нет src/components/${spec.dir}/islands/${tag}.ts (§7.3 Ж, заглушка зоны ${spec.zone})`);
  return out;
}

if (import.meta.main) {
  const argv = process.argv.slice(2);
  const issues = contractIssues();
  for (const e of issues) console.log(`✗ ${e}`);
  console.log(issues.length ? `[contract] нарушений: ${issues.length}` : '[contract] ✓ канон §7.3 соблюдён');
  const ji = argv.indexOf('--json');
  if (ji >= 0) writeFileSync(argv[ji + 1], JSON.stringify({ errors: issues }, null, 2));
  process.exit(issues.length ? 1 : 0);
}
