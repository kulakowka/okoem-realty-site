#!/usr/bin/env node
// Линтер стилей и опасных вставок по src/ (60 §60.7, §60.15.4; 30 §30.2; D73, D77). usage:
//   node scripts/lint-styles.mjs [--json file]   — известные нарушения (scripts/qa/known.json) идут предупреждениями
// Правила (ошибка CI):
//   [no-style]   <style> и style= в .astro — без исключений (и в SVG: инлайн — классы plan-*, файлы — атрибуты);
//   [no-hex]     HEX, rgb(), hsl() в CSS и .astro вне файлов токенов;
//   [media]      медиазапросы только 24.375 · 37.5 · 64 · 80 · 100em, (max-height: 30em), hover/pointer, reduced motion,
//                forced-colors, print; остальное — container queries;
//   [important]  !important — только в @media (prefers-reduced-motion: reduce), @media print и сбросах [hidden], .vh (D115);
//   [css-rule]   внешний @import, backdrop-filter, #id в селекторе;
//   [css-import] CSS импортируют только pages/ и layouts/ (каркас и critical/); ?url — только site.css, catalog.css, buy.css;
//   [css-owner]  класс в CSS зоны — с её префиксом (zones.json css, самый длинный префикс);
//   [no-sink]    innerHTML/outerHTML (и `el["innerHTML"]`), insertAdjacentHTML, setHTMLUnsafe, parseHTMLUnsafe,
//                createContextualFragment, document.write, eval, Function / new Function, setTimeout и setInterval строкой,
//                on…= (атрибут и `{...{onclick}}`; кроме тестов).
// Разбор — AST @astrojs/compiler-rs (компилятор Astro: шаблон JSX + ESTree фронтматтера, <script> и выражений; .ts/.mjs —
// как фронтматтер): `style=`/`on…=` после `>` в выражении атрибута, `<STYLE>`, spread и строки-ключи не проходят мимо
// (ревью qa r1 P2-27). Не разобралось — запасной разбор регэкспами.
import { parse } from '@astrojs/compiler-rs';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyKnown } from './qa/known.mjs';
import { loadZones, ownersOf } from './zone-guard.mjs';

const SITE = fileURLToPath(new URL('..', import.meta.url));
const TOKEN_FILES = new Set(['src/styles/tokens.css']);
const BREAKPOINTS = new Set(['24.375', '37.5', '64', '80', '100']);
/** Классы канона §7.3 Е без префикса зоны: <html>, состояния, разбиение H1 (D97) */
const FREE_CLASS = /^(?:js|q|consent-set|cta-in-view|hero-passed|motion-ready|started-\d{8}|ended-\d{8}|is-[a-z0-9-]+|main|rest)$/;
/** Под-темы ЖК (30 §30.3.1) — токены core, хотя префикс zhk у complex (D115) */
const CORE_THEME = /^zhk--(?:sg|sl|tz|oy|vl)$/;
const CORE_FRAME = /(?:^|\/)styles\/(?:reset|tokens|fonts|base|layout|utilities)\.css$/;
const URL_CSS = /(?:^|\/)(?:styles\/site|catalog\/catalog|buy\/buy)\.css\?url$/;

// симлинки (src/assets/media в worktree зоны → main: кадры, ни CSS, ни .astro) — мимо: иначе EISDIR
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.name.startsWith('.') || e.isSymbolicLink() ? [] : e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
const lineOf = (src, index) => src.slice(0, index).split('\n').length;
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));

/** .astro → { front, template, offset } (frontmatter между первыми ---) */
export function splitAstro(src) {
  const m = /^---\n[\s\S]*?\n---\n?/.exec(src);
  return m ? { front: m[0], template: src.slice(m[0].length), offset: m[0].length } : { front: '', template: src, offset: 0 };
}

/** Медиазапрос из белого списка 30 §30.2 */
export function mediaAllowed(prelude) {
  const rest = prelude
    .replace(/\(\s*(?:min-width|max-width|width\s*(?:>=|<=|<|>))\s*:?\s*([\d.]+)em\s*\)/g, (m, v) => (BREAKPOINTS.has(v) ? ' ' : m))
    .replace(/\(\s*max-height\s*:\s*30em\s*\)/g, ' ')
    .replace(/\(\s*hover\s*:\s*hover\s*\)|\(\s*pointer\s*:\s*(?:fine|coarse)\s*\)/g, ' ')
    .replace(/\(\s*prefers-reduced-motion\s*:\s*(?:reduce|no-preference)\s*\)|\(\s*forced-colors\s*:\s*active\s*\)/g, ' ')
    .replace(/\b(?:and|not|only|screen|print|all)\b|,/g, ' ');
  return rest.trim() === '';
}

/** Правила CSS-текста: [no-hex], [media], [important], [css-rule]; классы селекторов — для [css-owner] */
export function lintCss(css, { tokens = false } = {}) {
  const src = stripComments(css);
  const errors = [];
  const classes = [];
  const stack = []; // открытые блоки: прелюдии
  let start = 0;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'") {
      const end = src.indexOf(c, i + 1);
      i = end < 0 ? src.length : end;
      continue;
    }
    if (c === '{') {
      const prelude = src.slice(start, i).trim();
      const line = lineOf(src, i);
      if (prelude.startsWith('@media')) {
        if (!mediaAllowed(prelude.slice(6))) errors.push(`[media] ${line}: ${prelude}`);
      } else if (!prelude.startsWith('@') && !stack.some((p) => p.startsWith('@keyframes'))) {
        const sel = prelude.replace(/\[[^\]]*\]/g, '').replace(/"[^"]*"|'[^']*'/g, '');
        if (/#[a-zA-Z_-]/.test(sel)) errors.push(`[css-rule] ${line}: #id в селекторе «${prelude}»`);
        for (const m of sel.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) classes.push({ name: m[1], line });
      }
      stack.push(prelude);
      start = i + 1;
    } else if (c === '}') {
      const decl = src.slice(start, i);
      checkDecl(decl, lineOf(src, start), stack, errors, tokens);
      stack.pop();
      start = i + 1;
    } else if (c === ';') {
      const stmt = src.slice(start, i + 1);
      if (/^\s*@import\s/.test(stmt) && /url\(|["']https?:/.test(stmt)) errors.push(`[css-rule] ${lineOf(src, i)}: внешний @import`);
      else checkDecl(stmt, lineOf(src, start), stack, errors, tokens);
      start = i + 1;
    }
  }
  return { errors, classes };
}

/** !important разрешён (60 §60.7 п. 7, D115): reduced motion, печать, сбросы [hidden] и .vh */
const importantOk = (stack) =>
  stack.some((p) => /prefers-reduced-motion\s*:\s*reduce|^@media\s+print\b/.test(p)) || /^(?:\[hidden\]\S*|\.vh)$/.test(stack.at(-1) ?? '');

function checkDecl(text, line, stack, errors, tokens) {
  if (!text.trim() || /^\s*@import\s/.test(text)) return;
  if (/!important/.test(text) && !importantOk(stack)) errors.push(`[important] ${line}: ${text.trim().slice(0, 80)}`);
  if (/(^|[\s;{])backdrop-filter\s*:/.test(text)) errors.push(`[css-rule] ${line}: backdrop-filter`);
  if (!tokens && hexIn(text)) errors.push(`[no-hex] ${line}: ${text.trim().slice(0, 80)}`);
}

const hexIn = (s) => /(?<![\w&#])#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?![\w-])|\b(?:rgba?|hsla?)\(/.test(s);

/** Обход AST (ESTree + JSX): fn для каждого узла с type */
function walkAst(node, fn) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const n of node) walkAst(n, fn);
    return;
  }
  if (typeof node.type === 'string') fn(node);
  for (const [k, v] of Object.entries(node)) if (k !== 'type' && v && typeof v === 'object') walkAst(v, fn);
}
const jsxName = (n) =>
  n?.type === 'JSXIdentifier'
    ? n.name
    : n?.type === 'JSXNamespacedName'
      ? `${n.namespace.name}:${n.name.name}`
      : n?.type === 'JSXMemberExpression'
        ? `${jsxName(n.object)}.${n.property.name}`
        : '';
/** Имя свойства: `a.b` → b, `a["b"]` и a[`b`] → b; вычисляемое — null */
const memberName = (m) => {
  if (!m.computed) return m.property?.name ?? null;
  if (m.property?.type === 'Literal') return String(m.property.value);
  if (m.property?.type === 'TemplateLiteral' && !m.property.expressions.length) return m.property.quasis[0]?.value?.cooked ?? null;
  return null;
};
const keyName = (p) =>
  p.type !== 'Property'
    ? null
    : p.key?.type === 'Identifier' && !p.computed
      ? p.key.name
      : p.key?.type === 'Literal'
        ? String(p.key.value)
        : null;
const SINK_SET = new Set(['innerHTML', 'outerHTML']);
const SINK_CALL = new Set(['insertAdjacentHTML', 'setHTMLUnsafe', 'parseHTMLUnsafe', 'createContextualFragment']);
const TIMER = new Set(['setTimeout', 'setInterval']);
const isString = (n) => (n?.type === 'Literal' && typeof n.value === 'string') || n?.type === 'TemplateLiteral';
/** Атрибут-обработчик: у элементов HTML — on* любым регистром (`onClick` Astro отдаёт как onclick), у компонентов — on[a-z]+ */
const isHandler = (name, native) => (native ? /^on[a-z]+$/i : /^on[a-z]+$/).test(name);

/**
 * [no-sink] по AST (ESTree): присваивание innerHTML/outerHTML, вызовы HTML-парсеров, eval, Function, таймер строкой
 * @param {any} ast
 * @param {string} src — текст, к которому относятся offsets (UTF-16)
 * @param {number} shift — сдвиг offsets (обёртка фронтматтера)
 */
function sinksAst(ast, src, shift = 0) {
  const errors = [];
  const at = (n, what) => errors.push({ i: n.start - shift, e: `[no-sink] ${lineOf(src, n.start - shift)}: ${what}` });
  walkAst(ast, (n) => {
    if (n.type === 'AssignmentExpression' && n.left?.type === 'MemberExpression' && SINK_SET.has(memberName(n.left)))
      at(n, `.${memberName(n.left)} ${n.operator}`);
    else if (n.type === 'CallExpression' || n.type === 'NewExpression') {
      const c = n.callee;
      const name = c?.type === 'MemberExpression' ? memberName(c) : c?.type === 'Identifier' ? c.name : null;
      if (!name) return;
      if (n.type === 'NewExpression') {
        if (name === 'Function') at(n, 'new Function(');
      } else if (c.type === 'MemberExpression' && SINK_CALL.has(name)) at(n, `.${name}(`);
      else if (c.type === 'MemberExpression' && /^writeln?$/.test(name) && c.object?.type === 'Identifier' && c.object.name === 'document')
        at(n, `document.${name}(`);
      else if (c.type === 'Identifier' && (name === 'eval' || name === 'Function')) at(n, `${name}(`);
      else if (TIMER.has(name) && isString(n.arguments?.[0])) at(n, `${name}(строка)`);
    }
  });
  return errors.sort((a, b) => a.i - b.i).map((x) => x.e);
}

/** Код .ts/.mjs/.js — как фронтматтер (oxc разбирает TS); строка `---` в коде ломает обёртку — тогда регэкспы */
function parseCode(code) {
  if (/^---\s*$/m.test(code)) return null;
  try {
    const r = parse(`---\n${code}\n---\n`, { position: true });
    if (r.diagnostics?.some((d) => /error/i.test(String(d.severity ?? '')))) return null;
    return r.ast.frontmatter?.program ?? null;
  } catch {
    return null;
  }
}

/** Шаблон .astro: [no-style], [no-hex], [media] у атрибутов, [no-sink] у on…= и в <script> и выражениях — по AST */
export function lintAstroTemplate(template) {
  let ast = null;
  try {
    const r = parse(template, { position: true });
    if (!r.diagnostics?.some((d) => /error/i.test(String(d.severity ?? '')))) ast = r.ast;
  } catch {
    ast = null;
  }
  if (!ast) return [...lintAstroTemplateRe(template), ...lintSinks(template)];
  const found = [];
  const at = (n, e) => found.push({ i: n.start, e: e.replace(/^(\[[\w-]+\]) /, `$1 ${lineOf(template, n.start)}: `) });
  walkAst(ast.body, (n) => {
    if (n.type === 'JSXOpeningElement') {
      const tag = jsxName(n.name);
      const native = /^[a-z]/.test(tag);
      if (tag.toLowerCase() === 'style') at(n, '[no-style] <style>');
      for (const a of n.attributes ?? []) {
        if (a.type === 'JSXSpreadAttribute') {
          for (const p of a.argument?.type === 'ObjectExpression' ? a.argument.properties : []) {
            const k = keyName(p) ?? '';
            if (k.toLowerCase() === 'style') at(a, '[no-style] {...{style}}');
            else if (isHandler(k, native)) at(a, `[no-sink] {...{${k}}}`);
          }
          continue;
        }
        const name = jsxName(a.name);
        if (name.toLowerCase() === 'style') at(a, '[no-style] style=');
        else if (isHandler(name, native)) at(a, `[no-sink] ${name}=`);
        else if (name === 'media' && a.value?.type === 'Literal' && !mediaAllowed(String(a.value.value)))
          at(a, `[media] media="${a.value.value}"`);
      }
    }
  });
  const errors = found.sort((a, b) => a.i - b.i).map((x) => x.e);
  errors.push(...sinksAst(ast.body, template));
  for (const [i, l] of template.split('\n').entries()) if (hexIn(l)) errors.push(`[no-hex] ${i + 1}: ${l.trim().slice(0, 80)}`);
  return errors;
}

/** Запасной разбор шаблона регэкспами (AST не построился) */
function lintAstroTemplateRe(template) {
  const errors = [];
  for (const m of template.matchAll(/<style\b/g)) errors.push(`[no-style] ${lineOf(template, m.index)}: <style>`);
  for (const m of template.matchAll(/<[a-zA-Z][^>]*?\sstyle\s*=/g)) errors.push(`[no-style] ${lineOf(template, m.index)}: style=`);
  for (const m of template.matchAll(/<[a-zA-Z][^>]*?\s(on[a-z]+)\s*=\s*["{]/g))
    errors.push(`[no-sink] ${lineOf(template, m.index)}: ${m[1]}=`);
  for (const m of template.matchAll(/\smedia\s*=\s*"([^"]*)"/g))
    if (!mediaAllowed(m[1])) errors.push(`[media] ${lineOf(template, m.index)}: media="${m[1]}"`);
  for (const [i, l] of template.split('\n').entries()) if (hexIn(l)) errors.push(`[no-hex] ${i + 1}: ${l.trim().slice(0, 80)}`);
  return errors;
}

/** [no-sink] в коде (ts, js, mjs, frontmatter): AST, не разобралось — регэкспы */
export function lintSinks(code) {
  const ast = parseCode(code);
  if (ast) return sinksAst(ast, code, 4);
  const errors = [];
  const re =
    /\.(?:innerHTML|outerHTML)\s*[+]?=|\[\s*["'`](?:innerHTML|outerHTML)["'`]\s*\]\s*[+]?=|\.(?:insertAdjacentHTML|setHTMLUnsafe|parseHTMLUnsafe|createContextualFragment)\s*\(|\bdocument\.write(?:ln)?\s*\(|(?<![\w.])eval\s*\(|\bnew\s+Function\s*\(|\bset(?:Timeout|Interval)\s*\(\s*["'`]/g;
  for (const m of code.matchAll(re)) errors.push(`[no-sink] ${lineOf(code, m.index)}: ${m[0].trim()}`);
  return errors;
}

/** [css-import]: CSS-импорты в .astro и .ts */
export function lintCssImports(file, code) {
  const errors = [];
  for (const m of code.matchAll(/\bimport\s+(?:[\w$]+\s+from\s+)?['"]([^'"]+\.css(?:\?[a-z]+)?)['"]/g)) {
    const spec = m[1];
    const line = lineOf(code, m.index);
    if (spec.endsWith('?url')) {
      if (!URL_CSS.test(spec)) errors.push(`[css-import] ${line}: ?url только у site.css, catalog.css, buy.css — «${spec}»`);
      continue;
    }
    if (!/^src\/(?:pages|layouts|dev)\//.test(file))
      errors.push(`[css-import] ${line}: CSS импортируют только pages/ и layouts/ — «${spec}»`);
    else if (!/\/critical\//.test(spec) && !CORE_FRAME.test(spec))
      errors.push(`[css-import] ${line}: только critical/ и каркас — «${spec}»`);
  }
  return errors;
}

/** [css-owner]: класс → зона по самому длинному префиксу (class = p или p + «-»/«_»…) */
export function classOwner(name, zones) {
  let best = null;
  for (const [zone, z] of Object.entries(zones))
    for (const p of z.css ?? [])
      if ((name === p || name.startsWith(`${p}-`) || name.startsWith(`${p}_`)) && (!best || p.length > best.p.length)) best = { zone, p };
  return best;
}

/** «[rule] N: суть» → «[rule] file:N: суть» (одной строкой) */
const toIssue = (file, e) =>
  e
    .replace(/^(\[[\w-]+\]) (\d+): /, `$1 ${file}:$2: `)
    .replace(/\s+/g, ' ')
    .trim();

export function lintAll() {
  const zones = loadZones();
  const out = [];
  const add = (file, list) => list.forEach((e) => out.push(toIssue(file, e)));
  for (const abs of walk(join(SITE, 'src'))) {
    const file = relative(SITE, abs).replace(/\\/g, '/');
    if (/\.test\.|\/\.generated\//.test(file)) continue;
    const src = readFileSync(abs, 'utf8');
    if (file.endsWith('.astro')) {
      const { front, template, offset } = splitAstro(src);
      const shift = lineOf(src, offset) - 1;
      add(
        file,
        lintAstroTemplate(template).map((e) => e.replace(/ (\d+):/, (_, n) => ` ${Number(n) + shift}:`)),
      );
      // фронтматтер — кодом; <script> и выражения шаблона — в lintAstroTemplate (AST)
      add(
        file,
        lintSinks(front.replace(/^---\n|\n---\n?$/g, '')).map((e) => e.replace(/ (\d+):/, (_, n) => ` ${Number(n) + 1}:`)),
      );
      if (!file.startsWith('src/dev/')) add(file, lintCssImports(file, front)); // витрины зон — только astro dev
    } else if (/\.(?:ts|mjs|js)$/.test(file)) {
      add(file, [...lintSinks(src), ...lintCssImports(file, src)]);
    } else if (file.endsWith('.css')) {
      const { errors, classes } = lintCss(src, { tokens: TOKEN_FILES.has(file) });
      add(file, errors);
      const owner = ownersOf(file, zones)[0];
      if (!owner || file.startsWith('src/dev/')) continue;
      const seen = new Set();
      for (const c of classes) {
        if (FREE_CLASS.test(c.name) || seen.has(c.name) || (owner === 'core' && CORE_THEME.test(c.name))) continue;
        seen.add(c.name);
        const o = classOwner(c.name, zones);
        if (!o) add(file, [`[css-owner] ${c.line}: .${c.name} — без префикса зоны ${owner}`]);
        else if (o.zone !== owner) add(file, [`[css-owner] ${c.line}: .${c.name} — префикс «${o.p}» зоны ${o.zone}, файл зоны ${owner}`]);
      }
    }
  }
  return out;
}

if (import.meta.main) {
  const argv = process.argv.slice(2);
  const ji = argv.indexOf('--json');
  const issues = lintAll();
  const r = applyKnown('lint-styles', issues);
  for (const e of r.errors) console.log(`✗ ${e}`);
  for (const { e, zone } of r.known) console.log(`△ ${e} (известно, ${zone})`);
  for (const k of r.stale) console.log(`△ исправлено — убрать из known.json: ${k}`);
  console.log(`lint-styles: новых ${r.errors.length}, известных ${r.known.length}, исправленных ${r.stale.length}`);
  if (ji >= 0) writeFileSync(argv[ji + 1], JSON.stringify({ errors: issues }, null, 2));
  process.exit(r.errors.length ? 1 : 0);
}
