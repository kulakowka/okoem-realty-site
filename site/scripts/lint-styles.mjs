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
//   [css-import] CSS импортируют только pages/ и layouts/ (каркас, critical/ и кит core components/ui/kit/*.css — D115);
//                ?url — только site.css, catalog.css, lot.css (D129), buy.css;
//   [css-owner]  класс в CSS зоны — с её префиксом (zones.json css, самый длинный префикс);
//   [no-sink]    innerHTML/outerHTML (и `el["innerHTML"]`), insertAdjacentHTML, setHTMLUnsafe, parseHTMLUnsafe,
//                createContextualFragment, document.write, eval, Function / new Function, setTimeout и setInterval строкой,
//                on…= (атрибут и `{...{onclick}}`; кроме тестов).
// Разбор — AST @astrojs/compiler-rs (компилятор Astro: шаблон JSX + ESTree фронтматтера, <script> и выражений; .ts/.mjs —
// как фронтматтер): `style=`/`on…=` после `>` в выражении атрибута, `<STYLE>`, spread и строки-ключи не проходят мимо
// (ревью qa r1 P2-27). Не разобралось — запасной разбор регэкспами.
import { parse } from '@astrojs/compiler-rs';
import { transform } from 'lightningcss';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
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
const URL_CSS = /(?:^|\/)(?:styles\/site|catalog\/catalog|lot\/lot|buy\/buy)\.css\?url$/;
/** Партиалы кита core вне site.css (D115: `components/ui/kit/{pager,data-table,slider}.css`) — страница импортирует сама */
const KIT_CSS = /(?:^|\/)components\/ui\/kit\/[\w-]+\.css$/;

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
export function walkAst(node, fn) {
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
export const memberName = (m) => {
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
export function parseCode(code) {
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
      if (!URL_CSS.test(spec)) errors.push(`[css-import] ${line}: ?url только у site.css, catalog.css, lot.css, buy.css — «${spec}»`);
      continue;
    }
    if (!/^src\/(?:pages|layouts|dev)\//.test(file))
      errors.push(`[css-import] ${line}: CSS импортируют только pages/ и layouts/ — «${spec}»`);
    else if (!/\/critical\//.test(spec) && !CORE_FRAME.test(spec) && !KIT_CSS.test(spec))
      errors.push(`[css-import] ${line}: только critical/, каркас и кит core — «${spec}»`);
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

// ═════════ [motion-css]: CSS сборки (40 §40.12 п. 1, §40.11.2; 30 §30.18) ═════════
// Вход — то, что уходит в браузер: `_astro/**/*.css` и инлайн-критические <style> страниц (без повторов). Разбор —
// lightningcss (AST со вложенностью и @media): контекст `prefers-reduced-motion` — по предкам правила, а не по тексту.
// Зона в сообщении — по префиксу класса субъекта селектора (zones.json css); ключ known.json — без хеша файла.

/** Сдвиг, масштаб, поворот (40 §40.1 п. 4): переход или анимация с ними — только в no-preference */
const MOVE = new Set(['transform', 'translate', 'scale', 'rotate']);
/** Малые цвета и SVG (40 §40.11.2): background-color, color, border-*-color, outline-color, text-decoration-*, fill, stroke */
const COLOR_PROP =
  /^(?:background-color|color|border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?-color|outline-color|text-decoration-(?:color|thickness)|fill|stroke)$/;
/** Дискретные: только allow-discrete или 0s */
const DISCRETE = new Set(['display', 'overlay', 'visibility', 'content-visibility']);
/** Анимируемое свойство (40 §40.11.2); block-size — только у ::details-content */
export const animatable = (/** @type {string} */ p, sel = '') =>
  MOVE.has(p) || p === 'opacity' || COLOR_PROP.test(p) || DISCRETE.has(p) || (p === 'block-size' && sel.includes('::details-content'));
/** Слова шорткатов transition/animation, которые не свойство и не имя кадров */
const EASING_KW = ['ease', 'ease-in', 'ease-out', 'ease-in-out', 'linear', 'step-start', 'step-end'];
const GLOBAL_KW = ['initial', 'inherit', 'unset', 'revert', 'revert-layer'];
const TRANSITION_KW = new Set([...EASING_KW, ...GLOBAL_KW, 'allow-discrete', 'normal']);
const ANIMATION_KW = new Set([
  ...EASING_KW,
  ...GLOBAL_KW,
  'infinite',
  'normal',
  'reverse',
  'alternate',
  'alternate-reverse',
  'none',
  'forwards',
  'backwards',
  'both',
  'running',
  'paused',
  'auto',
]);
/** Спиннер (`spin`, у зон — `lead-spin`): поворот вне no-preference и 800ms разрешены (40 §40.12 п. 1) */
const SPIN = /(?:^|-)spin$/;
/** Ширины (30 §30.18: `100vw` в ширинах — overflow) и высоты (vh у hero и шторок → svh/dvh) */
const WIDTH_PROP = /^(?:(?:min-|max-)?(?:width|inline-size)|flex-basis|flex|grid-template-columns)$/;
const HEIGHT_PROP = /^(?:(?:min-|max-)?(?:height|block-size))$/;
/** Hero и шторки по классу субъекта: .hero, .hero__media, .zhk-hero, .sheet__body (не .hero-passed — это <html>) */
const HERO = /(?:^|[-_])hero(?:$|__|-(?!passed))/;
const SHEET = /(?:^|[-_])sheet(?:$|[-_])/;

/** @typedef {{ type: string, value?: any }} Tok — токен непарсенного значения lightningcss */
/** @typedef {{ property: string, value: any }} Decl */

/** Имя свойства декларации lightningcss: разобранное, `unparsed` (с var()) и `custom` (--x и незнакомые) */
const declName = (/** @type {Decl} */ d) =>
  d.property === 'unparsed' ? d.value.propertyId.property : d.property === 'custom' ? d.value.name : d.property;
/** Токены непарсенного значения (или null) */
const tokensOf = (/** @type {Decl} */ d) => (d.property === 'unparsed' || d.property === 'custom' ? d.value.value : null);
/** Деление токенов по запятым верхнего уровня */
const groups = (/** @type {Tok[]} */ toks) => {
  /** @type {Tok[][]} */
  const out = [[]];
  for (const t of toks) {
    if (t.type === 'token' && t.value?.type === 'comma') out.push([]);
    else out.at(-1)?.push(t);
  }
  return out.filter((g) => g.some((t) => !(t.type === 'token' && t.value?.type === 'white-space')));
};
const idents = (/** @type {Tok[]} */ g) =>
  g.filter((t) => t.type === 'token' && t.value?.type === 'ident').map((t) => String(t.value.value));
const hasVar = (/** @type {Tok[]} */ g) => g.some((t) => t.type === 'var' || t.type === 'env');
/** Время в мс из узла {type: milliseconds|seconds, value} */
const msOf = (/** @type {any} */ t) => (t?.type === 'seconds' ? t.value * 1000 : t?.type === 'milliseconds' ? t.value : null);

/** Все вложенные объекты значения (глубокий обход JSON lightningcss) */
function* nodes(/** @type {any} */ v) {
  if (!v || typeof v !== 'object') return;
  yield v;
  for (const x of Array.isArray(v) ? v : Object.values(v)) yield* nodes(x);
}
/** Литералы времени ≠ 0 (мс) и cubic-bezier( в значении декларации */
export function literalsOf(/** @type {any} */ value) {
  /** @type {number[]} */
  const ms = [];
  let bezier = false;
  for (const n of nodes(value)) {
    const t = msOf(n);
    if (t !== null && typeof n.value === 'number' && t !== 0) ms.push(Math.round(t * 1000) / 1000);
    if (n.type === 'cubic-bezier' || (n.type === 'function' && n.value?.name === 'cubic-bezier')) bezier = true;
  }
  return { ms, bezier };
}

/**
 * Свойства переходов декларации: [{ prop, discrete, zero }] (prop «all» — явный all или группа без свойства и без var())
 * @param {Decl} d
 */
export function transitionsOf(d) {
  const name = declName(d);
  const toks = tokensOf(d);
  if (name === 'transition-property')
    return toks
      ? groups(toks).flatMap((g) =>
          idents(g)
            .filter((x) => !GLOBAL_KW.includes(x))
            .map((prop) => ({ prop, discrete: false, zero: false })),
        )
      : (d.value ?? [])
          .map((/** @type {any} */ x) => ({ prop: String(x.property ?? x), discrete: false, zero: false }))
          .filter((/** @type {{ prop: string }} */ t) => t.prop !== 'none');
  if (name !== 'transition') return [];
  if (!toks)
    return (d.value ?? [])
      .map((/** @type {any} */ x) => ({
        prop: String(x.property?.property ?? 'all'),
        discrete: x.behavior === 'allow-discrete',
        zero: msOf(x.duration) === 0,
      }))
      .filter((/** @type {{ prop: string }} */ t) => t.prop !== 'none');
  return groups(toks).flatMap((g) => {
    const words = idents(g);
    const prop = words.find((w) => !TRANSITION_KW.has(w)) ?? (hasVar(g) ? null : 'all');
    if (!prop || prop === 'none') return [];
    // длительность — первое время или var() группы (второе — задержка)
    const dur = g.find((t) => t.type === 'time' || t.type === 'var');
    return [{ prop, discrete: words.includes('allow-discrete'), zero: dur?.type === 'time' && msOf(dur.value) === 0 }];
  });
}

/** Имена ключевых кадров в animation / animation-name */
export function animationNames(/** @type {Decl} */ d) {
  const name = declName(d);
  const toks = tokensOf(d);
  if (name !== 'animation' && name !== 'animation-name') return [];
  if (toks)
    return groups(toks).flatMap((g) =>
      idents(g)
        .filter((w) => !ANIMATION_KW.has(w))
        .slice(0, 1),
    );
  const list = Array.isArray(d.value) ? d.value : [d.value];
  return list
    .map((/** @type {any} */ x) => (name === 'animation' ? x?.name : x))
    .map((/** @type {any} */ n) => (n?.type === 'ident' || n?.type === 'string' ? String(n.value) : null))
    .filter((/** @type {string | null} */ n) => !!n && n !== 'none');
}

/** prefers-reduced-motion в @media: 'np' (все запросы no-preference), 'reduce' (все reduce), иначе null */
export function motionMedia(/** @type {any} */ query) {
  const kinds = (query?.mediaQueries ?? []).map((/** @type {any} */ mq) => {
    const s = JSON.stringify(mq);
    if (mq.qualifier === 'not' || s.includes('"type":"not"')) return null;
    if (s.includes('"name":"prefers-reduced-motion","value":{"type":"ident","value":"no-preference"}')) return 'np';
    if (s.includes('"name":"prefers-reduced-motion","value":{"type":"ident","value":"reduce"}')) return 'reduce';
    return null;
  });
  return kinds.length && kinds.every((/** @type {string | null} */ k) => k === kinds[0]) ? kinds[0] : null;
}

/** Разбор CSS lightningcss → AST (правила); ошибка разбора — исключение */
function parseSheet(/** @type {string} */ css, /** @type {string} */ filename) {
  /** @type {any} */
  let sheet = null;
  transform({ filename, code: Buffer.from(css), errorRecovery: true, visitor: { StyleSheet: (s) => void (sheet = s) } });
  return /** @type {any[]} */ (sheet?.rules ?? []);
}

/** Обход правил с контекстом: селекторы предков, motion-контекст @media */
function walkCss(/** @type {any[]} */ rules, /** @type {string[]} */ lines, ctx, /** @type {(x: any) => void} */ fn) {
  for (const r of rules) {
    const v = r.value;
    if (r.type === 'style') {
      const line = lines[v.loc.line] ?? '';
      const at = v.loc.column - 1;
      const sel = line
        .slice(at, line.indexOf('{', at) < 0 ? undefined : line.indexOf('{', at))
        .replace(/\s+/g, ' ')
        .trim();
      const c = { ...ctx, sel: [...ctx.sel, sel] };
      fn({ kind: 'style', ctx: c, decls: [...(v.declarations?.declarations ?? []), ...(v.declarations?.importantDeclarations ?? [])] });
      walkCss(v.rules ?? [], lines, c, fn);
    } else if (r.type === 'nested-declarations')
      fn({ kind: 'style', ctx, decls: [...(v.declarations?.declarations ?? []), ...(v.declarations?.importantDeclarations ?? [])] });
    else if (r.type === 'media') {
      const m = motionMedia(v.query);
      walkCss(v.rules ?? [], lines, { ...ctx, np: ctx.np || m === 'np', reduce: ctx.reduce || m === 'reduce' }, fn);
    } else if (r.type === 'keyframes') fn({ kind: 'keyframes', ctx, rule: v });
    else if (r.type === 'view-transition') fn({ kind: 'vt', ctx });
    else if (Array.isArray(v?.rules)) walkCss(v.rules, lines, ctx, fn);
  }
}

/** Имя кадров lightningcss → строка */
const kfName = (/** @type {any} */ n) => String(n?.value ?? n);
/** Свойства в ключевых кадрах */
const kfProps = (/** @type {any} */ kf) =>
  new Set(
    kf.keyframes.flatMap((/** @type {any} */ k) =>
      [...(k.declarations?.declarations ?? []), ...(k.declarations?.importantDeclarations ?? [])].map(declName),
    ),
  );

/**
 * Ключевые кадры CSS: имя → свойства (для проверки animation в других файлах сборки)
 * @param {string} css
 */
export function keyframesOf(css) {
  /** @type {Map<string, Set<string>>} */
  const out = new Map();
  walkCss(parseSheet(css, 'kf.css'), css.split('\n'), { sel: [], np: false, reduce: false }, (x) => {
    if (x.kind === 'keyframes') out.set(kfName(x.rule.name), new Set([...(out.get(kfName(x.rule.name)) ?? []), ...kfProps(x.rule)]));
  });
  return out;
}

/** Классы субъекта (последнего составного) селектора */
const subjectClasses = (/** @type {string} */ sel) =>
  [
    ...((sel.split(',').at(-1) ?? '')
      .replace(/\([^()]*\)/g, '')
      .split(/[\s>+~]+/)
      .filter(Boolean)
      .at(-1)
      ?.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g) ?? []),
  ].map((m) => m[1]);

/**
 * Нарушения [motion-css] в одном CSS
 * @param {string} css
 * @param {{ where: string, inline?: boolean, keyframes?: Map<string, Set<string>>, tokens?: Set<string>, zones?: Record<string, { css?: string[] }> }} o
 *   where — подпись файла (`/_astro/site.X.css` или `inline`); inline — инлайн-критический CSS (место VT);
 *   keyframes — кадры всей сборки; tokens — декларации tokens.css «--имя=значение» (литералы разрешены только там)
 * @returns {string[]}
 */
export function motionCss(css, { where, inline = false, keyframes, tokens = new Set(), zones = {} }) {
  /** @type {any[]} */
  let rules;
  try {
    rules = parseSheet(css, where);
  } catch (e) {
    return [`[motion-css] ${where}: lightningcss не разобрал — ${String(/** @type {Error} */ (e).message).split('\n')[0]}`];
  }
  const kf = keyframes ?? keyframesOf(css);
  const out = new Set();
  // зона — по классу субъекта, иначе по ближайшему классу левее (`.offer__img img` — buy), без классов — каркас core
  const zoneOf = (/** @type {string} */ sel) => {
    const all = [...sel.replace(/:(?:is|where|not|has)\([^()]*\)/g, '').matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]).reverse();
    for (const c of [...subjectClasses(sel), ...all]) {
      if (FREE_CLASS.test(c)) continue;
      const o = classOwner(c, zones);
      if (o) return o.zone;
    }
    return 'core';
  };
  walkCss(rules, css.split('\n'), { sel: [], np: false, reduce: false }, (x) => {
    const sel = x.ctx.sel.join(' ');
    const add = (/** @type {string} */ what) => out.add(`[motion-css] ${where} «${sel}»: ${what} (${zoneOf(sel)})`);
    if (x.kind === 'keyframes') {
      const name = kfName(x.rule.name);
      for (const p of kfProps(x.rule)) if (!animatable(p)) out.add(`[motion-css] ${where} @keyframes ${name}: ${p} — вне 40 §40.11.2`);
      return;
    }
    if (x.kind === 'vt') {
      if (!inline) out.add(`[motion-css] ${where} @view-transition: только в инлайн-критическом CSS (40 §40.8.1)`);
      if (!x.ctx.np) out.add(`[motion-css] ${where} @view-transition: вне @media (prefers-reduced-motion: no-preference)`);
      return;
    }
    if (sel.includes('::view-transition') && !inline) add('::view-transition-* — только в инлайн-критическом CSS (40 §40.8.1)');
    const names = x.decls.flatMap(animationNames);
    const spin = names.some((n) => SPIN.test(n));
    const behavior = x.decls.some(
      (/** @type {Decl} */ d) => declName(d) === 'transition-behavior' && JSON.stringify(d.value).includes('allow-discrete'),
    );
    const subj = subjectClasses(sel);
    const heroOrSheet = subj.some((c) => HERO.test(c) || SHEET.test(c));
    const lcp = subj.some((c) => HERO.test(c)) || /\[data-lcp\]|(?:^|[\s>+~])h1(?![\w-])/.test(x.ctx.sel.at(-1) ?? '');
    for (const d of x.decls) {
      const name = declName(d);
      const json = JSON.stringify(d.value);
      if (name === 'will-change') add('will-change (статический — 40 §40.1, 30 §30.18)');
      if (name === 'backdrop-filter') add('backdrop-filter (30 §30.18)');
      if (name === 'filter' && /"(?:type|name)":"blur"/.test(json)) add('filter: blur (30 §30.18)');
      if (name === 'mix-blend-mode' && !/^"?normal"?$/.test(json) && !json.includes('"normal"')) add('mix-blend-mode (30 §30.18)');
      if (WIDTH_PROP.test(name) && /"unit":"vw","value":100\b/.test(json)) add(`100vw в ${name} (30 §30.18: overflow)`);
      if (heroOrSheet && HEIGHT_PROP.test(name) && json.includes('"unit":"vh"')) add(`vh в ${name} у hero/шторки — svh/dvh (30 §30.18)`);
      if (lcp && name === 'content-visibility' && !json.includes('visible')) add('content-visibility у LCP и в 1Э (30 §30.18)');
      if (lcp && /^background(?:-image)?$/.test(name) && json.includes('"type":"url"')) add('CSS-фон у LCP (30 §30.18)');
      for (const t of transitionsOf(d)) {
        if (t.prop === 'all') add('transition: all (40 §40.1)');
        else if (!animatable(t.prop, sel)) add(`transition ${t.prop} — вне 40 §40.11.2`);
        else if (MOVE.has(t.prop) && !x.ctx.np) add(`transition ${t.prop} вне @media (prefers-reduced-motion: no-preference)`);
        else if (DISCRETE.has(t.prop) && !t.discrete && !t.zero && !behavior) add(`transition ${t.prop} без allow-discrete или 0s`);
      }
      for (const n of animationNames(d)) {
        const props = kf.get(n);
        if (!SPIN.test(n) && props && [...props].some((p) => MOVE.has(p)) && !x.ctx.np)
          add(`animation ${n} (сдвиг, масштаб, поворот) вне @media (prefers-reduced-motion: no-preference)`);
      }
      // литералы времени и кривых — только tokens.css; 0s везде, .01ms и 150ms в reduce, 800ms у spin
      const lit = literalsOf(d.value);
      if (name.startsWith('--') && tokens.has(tokenKey(name, lit))) continue;
      const bad = lit.ms.filter((ms) => !((x.ctx.reduce && (ms === 0.01 || ms === 150)) || (spin && ms === 800)));
      if (bad.length) add(`литерал ${bad[0]}ms в ${name} — вне tokens.css (40 §40.2)`);
      if (lit.bezier) add(`литерал cubic-bezier( в ${name} — вне tokens.css (40 §40.2)`);
    }
  });
  return [...out];
}

/** Ключ токена: имя и его литералы (мс, кривая) — `.12s` минификатора и `120ms` tokens.css совпадают */
const tokenKey = (/** @type {string} */ name, /** @type {{ ms: number[], bezier: boolean }} */ lit) =>
  `${name}=${lit.ms.join(',')}${lit.bezier ? '|cubic-bezier' : ''}`;

/** Декларации tokens.css «--имя=литералы» (литералы времени и кривых разрешены только в них) */
export function tokenDecls(/** @type {string} */ css) {
  const out = new Set();
  walkCss(parseSheet(css, 'tokens.css'), css.split('\n'), { sel: [], np: false, reduce: false }, (x) => {
    if (x.kind === 'style') for (const d of x.decls) if (declName(d).startsWith('--')) out.add(tokenKey(declName(d), literalsOf(d.value)));
  });
  return out;
}

/**
 * [motion-css] по сборке: файлы `_astro/**.css` и инлайн <style> страниц (одинаковые блоки — один раз)
 * @param {string} dist
 * @param {{ tokensCss?: string, zones?: Record<string, { css?: string[] }> }} [o]
 */
export function motionCssDist(dist, { tokensCss = readFileSync(join(SITE, 'src/styles/tokens.css'), 'utf8'), zones = loadZones() } = {}) {
  const files = readdirSync(dist, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && /\.(?:css|html)$/.test(e.name))
    .map((e) => join(e.parentPath, e.name));
  /** @type {{ where: string, css: string, inline: boolean }[]} */
  const sheets = [];
  const seen = new Set();
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    if (f.endsWith('.css')) sheets.push({ where: `/${relative(dist, f).replace(/\\/g, '/')}`, css: text, inline: false });
    else
      for (const m of text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g))
        if (!seen.has(m[1])) (seen.add(m[1]), sheets.push({ where: 'inline', css: m[1], inline: true }));
  }
  /** @type {Map<string, Set<string>>} */
  const keyframes = new Map();
  for (const s of sheets) {
    try {
      for (const [k, v] of keyframesOf(s.css)) keyframes.set(k, new Set([...(keyframes.get(k) ?? []), ...v]));
    } catch {
      /* ошибку разбора покажет motionCss */
    }
  }
  const tokens = tokenDecls(tokensCss);
  return [...new Set(sheets.flatMap((s) => motionCss(s.css, { ...s, keyframes, tokens, zones })))];
}

if (import.meta.main) {
  const argv = process.argv.slice(2);
  const ji = argv.indexOf('--json');
  const di = argv.indexOf('--dist');
  if (di >= 0) {
    // [motion-css] по сборке (verify, шаг 4): известные — в гейте verify (known.json «motion»)
    const issues = motionCssDist(resolve(argv[di + 1]));
    for (const e of issues) console.log(`✗ ${e}`);
    console.log(`motion-css: нарушений ${issues.length}`);
    if (ji >= 0) writeFileSync(argv[ji + 1], JSON.stringify({ errors: issues }, null, 2));
    process.exit(issues.length ? 1 : 0);
  }
  const issues = lintAll();
  const r = applyKnown('lint-styles', issues);
  for (const e of r.errors) console.log(`✗ ${e}`);
  for (const { e, zone } of r.known) console.log(`△ ${e} (известно, ${zone})`);
  for (const k of r.stale) console.log(`△ исправлено — убрать из known.json: ${k}`);
  console.log(`lint-styles: новых ${r.errors.length}, известных ${r.known.length}, исправленных ${r.stale.length}`);
  if (ji >= 0) writeFileSync(argv[ji + 1], JSON.stringify({ errors: issues }, null, 2));
  process.exit(r.errors.length ? 1 : 0);
}
