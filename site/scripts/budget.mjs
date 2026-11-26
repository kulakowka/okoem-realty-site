#!/usr/bin/env node
// Статические бюджеты страниц dist (SPEC §6.1, D76, D46, D77, 60 §60.14; порт budget.mjs «Сажени» 🔧). usage:
//   node scripts/budget.mjs [--dist dist-audit] [--json file] [--no-templates]
// Ошибка CI: инлайн-CSS, CSS и [css-set], [css-share] (доли site.css D129; склейка > 95 % — предупреждение), шрифты, [preload], [charset-1024], [boot-inline], [frame], [island], [client-deps],
// [svg-inline], [chrome-dom], [depth], [fuse], [templates], [layer-order]. HTML и DOM — предупреждение на бюджете, ошибка при ≥ 15 %
// сверху (D76); DOM здесь — статично по HTML (без <template>), после load — qa/transfer.mjs. [img] — гейт verify `img`
// (import-media --budget). Острова §7.3 Ж — граф чанка со статическими import и import() (режим острова — каждый
// динамический чанк со своими зависимостями), без чанков каркаса L2; [templates] — с QA_DELIVERED (verify --zone).
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';
import { match } from '../src/lib/routes.ts';
import { JS_LAYERS } from '../src/types/contracts.ts';
import { closest, domCount, domDepth, findAll, parseHtml } from './qa/html-tree.mjs';
import { checkTemplates, delivered, loadTemplates } from './qa/templates.mjs';
import { loadZones, ownersOf } from './zone-guard.mjs';

const SITE = fileURLToPath(new URL('..', import.meta.url));
const KB = 1024;
/** Доли L2 по D107 (сумма = JS_LAYERS.l2) */
export const L2_SHARES = { core: 2.6, forms: 0.8 };
export const br = (buf) => brotliCompressSync(buf, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;

/** HTML (КБ br) и DOM по шаблонам — SPEC §6.1, 60 §60.14 */
export const PAGE_BUDGET = {
  T01: [30, 1400],
  T03: [30, 1400],
  T04: [32, 1400],
  T15: [32, 1400],
  T05: [36, 1400],
  T05t: [36, 1400],
  T16: [36, 1400],
  T09: [40, 1500],
  T09k: [40, 1500],
  T07: [28, 1200], // D130: те же <Raschet>, формы и B14, что у T08
  T08: [28, 1400],
  T08t: [28, 1400],
  T18: [25, 1000],
};
export const DEFAULT_BUDGET = [25, 1000];
export const OVER = 1.15; // ошибка при превышении бюджета HTML и DOM на ≥ 15 % (D76)
/** HTML статьи и новости с `#raschet` (Г1, D85 п. 6) — как у T08 (D130) */
export const RASCHET_HTML = { T22: 28, T23a: 28 };
/** CSS (D76, D129): четыре файла; на странице ≤ 25, на T06–T10 (+ lot.css) ≤ 28 */
export const CSS_BUDGET = { site: 12, catalog: 8, lot: 3, buy: 5, total: 25, totalLot: 28, inline: 9 };
/** D129: доли `site.css` — маржинальный br склейки (без импорта зоны минус с ним), КБ; склейка > 95 % квоты — предупреждение */
export const SITE_SHARES = { core: 5.6, complex: 3.1, convert: 2.25, content: 1.05 };
export const SITE_FULL = 0.95;
export const FONTS_TOTAL = 70;
export const DEPTH_MAX = 32;
export const CHROME_MAX = 450;
/** Шаблоны с catalog.css (60 §60.7); T29 — разрешён, не обязателен (избранное и сравнение — да, «Спасибо» — нет) */
const CATALOG = new Set(['T04', 'T05', 'T05t', 'T06', 'T07', 'T08', 'T08t', 'T09', 'T09k', 'T10', 'T15', 'T16', 'T25', 'T26']);
const BUY = new Set(['T17', 'T18', 'T19', 'T20']);
/** D129: разрешены, не обязательны — catalog.css (LotCard) на T29, T18, T20; lot.css — только T06–T10; buy.css — блоки
 * B07, B15, EscrowSteps на T01, T03, T14. T23a — по смыслу D129 («ради LotCard»): статья держит «Подходящие квартиры»
 * (3 `LotCard compact`, 20 §20.17 и таблица компонентов); буквы ещё нет — просьба content к core, интеграция r1 */
const CATALOG_OK = new Set(['T29', 'T18', 'T20', 'T23a']);
const LOT = new Set(['T06', 'T07', 'T08', 'T08t', 'T09', 'T09k', 'T10']);
const BUY_OK = new Set(['T01', 'T03', 'T14']);
/** Корни инлайн-плана по шаблону (`[svg-inline]`, 60 §60.14) */
const PLAN_ROOTS = { T07: 1, T08: 2, T08t: 2, T10: 1, T12: 1 };
const ICON_SYMBOLS = 5; // ☎ ♡ ≡ ✕ ▶ (D77); символы бренда (`brand-*`) — не иконки
/** Ширины проверки preload на вьюпорт, px */
const VIEWPORTS = [320, 360, 412, 768, 1024, 1280, 1440, 1600];
/** Сборочные библиотеки в клиентском JS (`[client-deps]`, 60 §60.8.3) */
const CLIENT_DEPS = { zod: /\bZodError\b|\$ZodType\b/, typograf: /\bTypograf\b/, resvg: /resvg/i, fontkit: /\bfontkit\b/ };

const walkFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkFiles(join(dir, e.name)) : [join(dir, e.name)]));

/** Файл dist → URL: a/index.html → /a/, 404.html → /404.html */
export const urlOf = (dist, file) =>
  `/${relative(dist, file)
    .replace(/\\/g, '/')
    .replace(/(^|\/)index\.html$/, '$1')}`;

/**
 * Медиазапросы ширины в em/px: подходит ли под ширину окна (неизвестное — подходит). Формы: (min-width: X),
 * (max-width: X), (width >= X), (X <= width), диапазон (A <= width < B) — пресеты lib/images.ts
 */
export function mediaMatches(media, width) {
  if (!media) return true;
  const px = (/** @type {string} */ v, /** @type {string} */ u) => Number(v) * (u === 'em' ? 16 : 1);
  const cmp = (/** @type {number} */ a, /** @type {string} */ op, /** @type {number} */ b) =>
    op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : a >= b;
  const flip = { '<': '>', '<=': '>=', '>': '<', '>=': '<=' };
  const NUM = '([\\d.]+)(em|px)';
  return media.split(',').some((q) =>
    [...q.matchAll(/\(([^()]*\bwidth\b[^()]*)\)/g)].every(([, inner]) => {
      const s = inner.replace(/\s+/g, ' ').trim();
      let m = /^(min|max)-width: ?([\d.]+)(em|px)$/.exec(s);
      if (m) return m[1] === 'min' ? width >= px(m[2], m[3]) : width <= px(m[2], m[3]);
      m = new RegExp(`^${NUM} ?(<=|<|>=|>) ?width ?(<=|<|>=|>) ?${NUM}$`).exec(s);
      if (m) return cmp(px(m[1], m[2]), m[3], width) && cmp(width, m[4], px(m[5], m[6]));
      m = new RegExp(`^width ?(<=|<|>=|>) ?${NUM}$`).exec(s);
      if (m) return cmp(width, m[1], px(m[2], m[3]));
      m = new RegExp(`^${NUM} ?(<=|<|>=|>) ?width$`).exec(s);
      if (m) return cmp(width, flip[/** @type {keyof typeof flip} */ (m[3])], px(m[1], m[2]));
      return true;
    }),
  );
}

/** Статические импорты чанка: `import … from "./x.js"`, `export … from`, `import "./x.js"` (любые кавычки) */
export const staticImports = (/** @type {string} */ src) =>
  [...src.matchAll(/\b(?:import|export)\s*(?:[\w$*{}\s,]+?\s*from\s*)?["'`]\.\/([^"'`]+\.js)["'`]/g)].map((m) => m[1]);
/** Динамические `import("./x.js")` — кавычки, апострофы и бэктики (Rolldown пишет `import(\`./x.js\`)`) */
export const dynamicImports = (/** @type {string} */ src) =>
  [...src.matchAll(/\bimport\(\s*["'`]\.\/([^"'`]+\.js)["'`]\s*\)/g)].map((m) => m[1]);

/**
 * Граф чанка `_astro`: static — сам чанк и его статические импорты (грузятся вместе); modes — каждый import() оболочки
 * со всем, что достижимо от него (статика и вложенные import() — верхняя оценка режима: движок, chess, payload, вид
 * избранного), без уже загруженного. br — байт brotli q11.
 * exclude — файлы, что уже на странице (граф L2 frame): прирост острова их не считает.
 * @param {string} astroDir
 * @param {string} entry
 * @param {Map<string, number>} [sizes] — кеш br по имени
 * @param {ReadonlySet<string>} [exclude]
 */
export function chunkGraph(astroDir, entry, sizes = new Map(), exclude = new Set()) {
  const src = new Map();
  const read = (/** @type {string} */ n) => (src.has(n) ? src.get(n) : (src.set(n, readFileSync(join(astroDir, n), 'utf8')), src.get(n)));
  const size = (/** @type {string} */ n) =>
    sizes.has(n) ? sizes.get(n) : (sizes.set(n, br(readFileSync(join(astroDir, n)))), sizes.get(n));
  /** статическое замыкание от корня */
  const closure = (/** @type {string} */ root, /** @type {Set<string>} */ seen = new Set()) => {
    const go = (/** @type {string} */ n) => {
      if (seen.has(n) || exclude.has(n)) return;
      seen.add(n);
      for (const d of staticImports(read(n))) go(d);
    };
    go(root);
    return seen;
  };
  const stat = closure(entry);
  const sum = (/** @type {Iterable<string>} */ files) => [...files].reduce((a, n) => a + size(n), 0);
  /** всё, что достижимо от корня по import и import() (вложенный import() — продолжение режима: верхняя оценка) */
  const reach = (/** @type {string} */ root) => {
    const seen = new Set();
    const go = (/** @type {string} */ n) => {
      if (seen.has(n) || exclude.has(n) || stat.has(n)) return;
      seen.add(n);
      for (const d of [...staticImports(read(n)), ...dynamicImports(read(n))]) go(d);
    };
    go(root);
    return [...seen];
  };
  /** @type {Record<string, { files: string[], br: number }>} */
  const modes = {};
  for (const d of new Set([...stat].flatMap((n) => dynamicImports(read(n))))) {
    if (stat.has(d) || exclude.has(d)) continue;
    const files = reach(d);
    modes[d.split('.')[0]] = { files, br: sum(files) };
  }
  const all = new Set([...stat, ...Object.values(modes).flatMap((m) => m.files)]);
  /** br каждого файла графа — для уникального объединения режимов (граф движка без повторов общих чанков) */
  const fileBr = Object.fromEntries([...all].map((n) => [n, size(n)]));
  return { files: [...all], br: sum(all), static: { files: [...stat], br: sum(stat) }, modes, fileBr };
}

/**
 * Бюджеты острова §7.3 Ж по графу: оболочка (статика) + самый тяжёлый режим ≤ br острова; lot-filter — оболочка ≤ 3,
 * граф движка ≤ 18, режим `chess` (mode="chess", T09) — оболочка + chess ≤ 4,5; острова ступенями (D127) — оболочка
 * и каждый режим порознь
 * @param {string} tag
 * @param {Omit<ReturnType<typeof chunkGraph>, 'fileBr'> & { fileBr?: Record<string, number> }} g — fileBr нет у ручного графа
 * @param {number} budget КБ
 * @returns {string[]}
 */
export function islandIssues(tag, g, budget) {
  const kb = (/** @type {number} */ b) => (b / KB).toFixed(2);
  const errors = [];
  const shell = g.static.br;
  const modes = Object.entries(g.modes);
  const desc = (/** @type {[string, { br: number }][]} */ list) => list.map(([k, m]) => `${k} ${kb(m.br)}`).join(' + ');
  const staged = STAGED[/** @type {keyof typeof STAGED} */ (tag)];
  if (staged) {
    if (shell > staged.shell * KB) errors.push(`[island] ${tag}: оболочка ${kb(shell)} КБ > ${staged.shell}`);
    for (const [k, m] of modes)
      if (m.br > staged.mode * KB) errors.push(`[island] ${tag}: режим ${k} ${kb(m.br)} КБ > ${staged.mode} (D127)`);
    return errors;
  }
  // движок lot-filter — все его не-chess режимы вместе (грузятся одним намерением)
  if (tag === 'lot-filter') {
    const chess = g.modes.chess;
    const engine = modes.filter(([k]) => k !== 'chess');
    // уникальный граф: общие чанки режимов — один раз (сумма режимов с повторами давала 46–51 КБ вместо 16,9; ревью
    // catalog r3 perf); без fileBr (ручной граф тестов) — сумма режимов
    const fb = g.fileBr;
    const eng = fb
      ? [...new Set(engine.flatMap(([k]) => g.modes[k].files))].reduce((a, f) => a + (fb[f] ?? 0), 0)
      : engine.reduce((a, [, m]) => a + m.br, 0);
    if (shell > LOT_FILTER.shell * KB) errors.push(`[island] lot-filter: оболочка ${kb(shell)} КБ > ${LOT_FILTER.shell}`);
    if (eng > LOT_FILTER.engine * KB)
      errors.push(`[island] lot-filter: граф движка ${kb(eng)} КБ > ${LOT_FILTER.engine} (${desc(engine)})`);
    if (chess && shell + chess.br > LOT_FILTER.chess * KB)
      errors.push(
        `[island] lot-filter mode="chess": ${kb(shell + chess.br)} КБ > ${LOT_FILTER.chess} (оболочка ${kb(shell)} + chess ${kb(chess.br)})`,
      );
    return errors;
  }
  const worst = modes.reduce((a, b) => (b[1].br > (a?.[1].br ?? -1) ? b : a), /** @type {[string, { br: number }] | null} */ (null));
  if (shell + (worst?.[1].br ?? 0) > budget * KB)
    errors.push(
      `[island] ${tag}: ${kb(shell + (worst?.[1].br ?? 0))} КБ > ${budget} (оболочка ${kb(shell)}${worst ? ` + import() ${worst[0]} ${kb(worst[1].br)}; режимы: ${modes.map(([k, m]) => `${k} ${kb(m.br)}`).join(' | ')}` : ''})`,
    );
  return errors;
}
/** §7.3 Ж, D127: lot-filter — оболочка ≤ 3, граф движка (все режимы, кроме chess) ≤ 18 — потолок кода; шаг намерения
 * ≤ 8 и `query` T15q ≤ 16 меряет transfer; chess ≤ 4,5 */
export const LOT_FILTER = { shell: 3, engine: 18, chess: 4.5 };
/** D127: острова ступенями — оболочка (открытие) и каждый режим import() порознь, КБ br */
export const STAGED = { 'fav-list': { shell: 3, mode: 10 }, 'quiz-flow': { shell: 6, mode: 6 } };

/** Канонический порядок каскадных слоёв — оператор `@layer a, b, …;` первой строки `src/styles/reset.css` (core) */
export const LAYER_ORDER = (/^@layer\s+([^;{]+);/m.exec(readFileSync(join(SITE, 'src/styles/reset.css'), 'utf8'))?.[1] ?? '')
  .split(',')
  .map((x) => x.trim())
  .filter(Boolean);

/**
 * `[layer-order]` (просьба complex): порядок слоёв задаёт первое появление имени в CSS страницы по порядку документа
 * (инлайн `<style>`, затем `<link>`). Минификатор вправе убрать оператор порядка, если блоки и так идут по порядку,
 * поэтому сверяется фактический порядок: имена верхнего уровня — подпоследовательность `LAYER_ORDER`, чужих имён нет.
 * @param {string[]} texts CSS по порядку документа
 * @returns {string[]} ошибки
 */
export function layerOrder(texts, canon = LAYER_ORDER) {
  const seen = [];
  for (const css of texts)
    for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/@layer\s+([\w-]+(?:\.[\w-]+)*(?:\s*,\s*[\w-]+(?:\.[\w-]+)*)*)\s*[;{]/g))
      for (const name of m[1].split(',').map((x) => x.trim().split('.')[0])) if (!seen.includes(name)) seen.push(name);
  const errors = seen.filter((n) => !canon.includes(n)).map((n) => `[layer-order] слой «${n}» вне ${canon.join(', ')}`);
  const known = seen.filter((n) => canon.includes(n));
  for (let i = 1; i < known.length; i++)
    if (canon.indexOf(known[i]) < canon.indexOf(known[i - 1])) {
      errors.push(`[layer-order] ${known.join(' → ')} ≠ ${canon.join(' → ')}`);
      break;
    }
  return errors;
}

/** Проверка одной страницы: { url, t, html, dom, … , errors[], warnings[] } */
export function checkPage({ url, html, t, css, fonts, fontBudget, cssText = new Map() }) {
  const errors = [];
  const warnings = [];
  const root = parseHtml(html);
  const htmlBr = br(Buffer.from(html));
  const dom = domCount(root);
  const depth = domDepth(root);
  const raschet = findAll(root, (n) => n.attrs.id === 'raschet' || (n.tag === 'section' && n.attrs['data-ad'] === 'mortgage')).length > 0;
  const [hb0, db] = PAGE_BUDGET[t] ?? DEFAULT_BUDGET;
  const hb = raschet && RASCHET_HTML[t] ? Math.max(hb0, RASCHET_HTML[t]) : hb0;
  const limit = (name, value, budget, unit) => {
    if (value > budget * OVER) errors.push(`[${name}] ${value}${unit} > ${budget}${unit} + 15 %`);
    else if (value > budget) warnings.push(`[${name}] ${value}${unit} > ${budget}${unit}`);
  };
  limit('html', +(htmlBr / KB).toFixed(1), hb, ' КБ');
  limit('dom', dom, db, '');
  if (depth > DEPTH_MAX) errors.push(`[depth] ${depth} > ${DEPTH_MAX}`);

  // [charset-1024]
  const cs = html.search(/<meta\s+charset/i);
  if (cs < 0 || Buffer.byteLength(html.slice(0, cs)) > 1024) errors.push('[charset-1024] <meta charset> не в первых 1024 байтах');

  // инлайн-CSS и три файла (D76) + [css-set]
  const styles = findAll(root, (n) => n.tag === 'style' && !n.inTemplate);
  const inlineBr = br(Buffer.from(styles.map((s) => s.text).join('')));
  if (inlineBr > CSS_BUDGET.inline * KB) errors.push(`[css-inline] ${(inlineBr / KB).toFixed(1)} КБ > ${CSS_BUDGET.inline}`);
  const links = findAll(root, (n) => n.tag === 'link' && n.attrs.rel === 'stylesheet' && !n.inTemplate).map((n) => n.attrs.href);
  const set = new Set();
  let cssTotal = 0;
  for (const href of links) {
    const name = /\/_astro\/(site|catalog|lot|buy)\.[\w-]+\.css$/.exec(href)?.[1];
    if (!name) {
      errors.push(`[css-set] посторонний CSS ${href}`);
      continue;
    }
    set.add(name);
    const size = css.get(href) ?? 0;
    cssTotal += size;
    if (size > CSS_BUDGET[name] * KB) errors.push(`[css] ${name}.css ${(size / KB).toFixed(1)} КБ > ${CSS_BUDGET[name]}`);
  }
  const total = LOT.has(t) ? CSS_BUDGET.totalLot : CSS_BUDGET.total;
  if (cssTotal > total * KB) errors.push(`[css] на странице ${(cssTotal / KB).toFixed(1)} КБ > ${total}`);
  errors.push(...layerOrder([...styles.map((st) => st.text), ...links.map((h) => cssText.get(h) ?? '')]));
  const need = { site: true, catalog: CATALOG.has(t), lot: false, buy: BUY.has(t) || raschet };
  // разрешены, не обязательны (D129): lot.css владелец подключает на своих шаблонах сам
  const ok = { site: true, catalog: CATALOG.has(t) || CATALOG_OK.has(t), lot: LOT.has(t), buy: need.buy || BUY_OK.has(t) };
  for (const k of /** @type {const} */ (['site', 'catalog', 'lot', 'buy'])) {
    if (need[k] && !set.has(k)) errors.push(`[css-set] нет ${k}.css`);
    if (!ok[k] && set.has(k)) errors.push(`[css-set] лишний ${k}.css`);
  }

  // шрифты: файлы @font-face инлайн-CSS ≤ 70 КБ, пороги файлов — tokens.json (D40)
  const faces = [...new Set(styles.flatMap((s) => [...s.text.matchAll(/url\(["']?(\/fonts\/[^"')]+\.woff2)/g)].map((m) => m[1])))];
  const fontSum = faces.reduce((s, f) => s + (fonts.get(f) ?? 0), 0);
  if (fontSum > FONTS_TOTAL * KB) errors.push(`[fonts] ${(fontSum / KB).toFixed(1)} КБ > ${FONTS_TOTAL}`);
  for (const f of faces) {
    const key = /onest/.test(f) ? 'onest' : /ss4-.*-cyr/.test(f) ? 'ss4Cyr' : /ss4-.*-lat/.test(f) ? 'ss4Lat' : null;
    const size = fonts.get(f);
    if (size === undefined) errors.push(`[fonts] нет файла ${f}`);
    else if (key && size > fontBudget[key] * KB) errors.push(`[fonts] ${basename(f)} ${(size / KB).toFixed(1)} КБ > ${fontBudget[key]}`);
  }

  // [preload]: ≤ 2 шрифтовых + 1 LCP на вьюпорт (D40)
  const pre = findAll(root, (n) => n.tag === 'link' && n.attrs.rel === 'preload' && !n.inTemplate);
  for (const w of VIEWPORTS) {
    const f = pre.filter((n) => n.attrs.as === 'font' && mediaMatches(n.attrs.media, w)).length;
    const i = pre.filter((n) => n.attrs.as === 'image' && mediaMatches(n.attrs.media, w)).length;
    if (f > 2 || i > 1) errors.push(`[preload] ${w}px: шрифтов ${f}, картинок ${i}`);
  }

  // слои JS: L0 — первый инлайн-скрипт <head>, L1 — инлайн module в конце <body> (D46, 60 §60.8.1)
  const scripts = findAll(root, (n) => n.tag === 'script' && !n.inTemplate);
  const head = findAll(root, (n) => n.tag === 'head')[0];
  const inline = (n) => !n.attrs.src && !['speculationrules', 'application/ld+json'].includes(n.attrs.type);
  const l0 = scripts.find((n) => inline(n) && closest(n, (p) => p === head));
  const l1 = scripts.filter((n) => inline(n) && n.attrs.type === 'module' && !closest(n, (p) => p === head)).at(-1);
  if (!l0) errors.push('[frame] нет L0 в <head>');
  else if (br(Buffer.from(l0.text)) > JS_LAYERS.l0 * KB) errors.push(`[frame] L0 ${br(Buffer.from(l0.text))} Б > ${JS_LAYERS.l0 * KB}`);
  if (findAll(head ?? root, (n) => n.tag === 'script' && inline(n)).length > 1)
    errors.push('[frame] в <head> больше одного скрипта (только L0)');
  if (scripts.some((n) => /Base\.astro_astro_type_script/.test(n.attrs.src ?? ''))) errors.push('[boot-inline] L1 подключён файлом');
  else if (!l1) errors.push('[boot-inline] нет инлайн-L1 в конце <body>');
  else if (br(Buffer.from(l1.text)) > JS_LAYERS.l1 * KB) errors.push(`[frame] L1 ${br(Buffer.from(l1.text))} Б > ${JS_LAYERS.l1 * KB}`);

  // [svg-inline]: иконка с одним <use>, спрайт ≤ 5 символов-иконок (brand-* — не иконки), корни plan-* по шаблону (D77),
  // шкала HorizonMeter scale svg.hm__bar (D114)
  // корень плана — план целиком: уровни ТХ и пентхауса и сторона «Зеркально» — один план (`plan-{id}-{lvl}[m]-t`,
  // D77 — бюджет узлов и br на уровень; просьба lot)
  const plans = new Set();
  for (const svg of findAll(root, (n) => n.tag === 'svg' && !n.inTemplate && !closest(n.parent, (p) => p.tag === 'svg'))) {
    const kids = svg.children.filter((c) => c.tag !== 'title');
    const symbols = kids.filter((c) => c.tag === 'symbol');
    const cls = (svg.attrs.class ?? '').split(/\s+/);
    if (cls.includes('hm__bar')) continue;
    if (cls.some((c) => c === 'plan' || c.startsWith('plan-')))
      plans.add(/^plan-(.+)-\d+m?-t$/.exec(svg.attrs['aria-labelledby'] ?? '')?.[1] ?? svg);
    else if (kids.length === 1 && kids[0].tag === 'use') continue;
    else if (symbols.length && symbols.length === kids.length) {
      const icons = symbols.filter((s) => !(s.attrs.id ?? '').startsWith('brand-'));
      if (icons.length > ICON_SYMBOLS) errors.push(`[svg-inline] спрайт: ${icons.length} символов > ${ICON_SYMBOLS}`);
    } else errors.push(`[svg-inline] <svg class="${svg.attrs.class ?? ''}"> — не иконка, не спрайт, не план`);
  }
  if (plans.size > (PLAN_ROOTS[t] ?? 0)) errors.push(`[svg-inline] корней plan-*: ${plans.size} > ${PLAN_ROOTS[t] ?? 0}`);

  // [chrome-dom]: каркас = потомки <body> вне <main>, без <template> и <script> (60 §60.14)
  const body = findAll(root, (n) => n.tag === 'body')[0];
  let chrome = 0;
  for (const c of body?.children ?? []) {
    if (['main', 'template', 'script'].includes(c.tag)) continue;
    chrome += 1 + domCount(c);
  }
  if (chrome > CHROME_MAX) errors.push(`[chrome-dom] ${chrome} > ${CHROME_MAX}`);

  // [fuse]: каждое data-before/data-after — среди дат <html data-start/data-end> (D83, 60 §60.8.2)
  const htmlEl = findAll(root, (n) => n.tag === 'html')[0];
  const dates = new Set(`${htmlEl?.attrs['data-start'] ?? ''} ${htmlEl?.attrs['data-end'] ?? ''}`.split(' ').filter(Boolean));
  for (const n of findAll(root, (x) => x.attrs['data-before'] !== undefined || x.attrs['data-after'] !== undefined))
    for (const d of [n.attrs['data-before'], n.attrs['data-after']].filter(Boolean))
      if (!dates.has(d)) errors.push(`[fuse] data-before/after=${d} нет в <html data-start/data-end>`);

  return { url, t, html: htmlBr, dom, depth, chrome, css: cssTotal, inlineCss: inlineBr, fonts: fontSum, errors, warnings };
}

/** Файлы V1 (§6.1, D95): кодек → предел, МБ (encode-video media проверяет при кодировании, гейт — по сборке) */
export const VIDEO_BUDGET = { 'h264-1080': 1.5, 'av1-1080': 0.9 };

/**
 * [video] dist/video/*.mp4 по пределам §6.1; имя вне §7.3 З — [contract]
 * @param {string} videoDir
 * @returns {string[]}
 */
export function checkVideo(videoDir) {
  if (!existsSync(videoDir)) return [];
  const errors = [];
  for (const f of readdirSync(videoDir).filter((x) => x.endsWith('.mp4'))) {
    const codec = /\.((?:h264|av1)-1080)\.mp4$/.exec(f)?.[1];
    const limit = codec ? VIDEO_BUDGET[/** @type {keyof typeof VIDEO_BUDGET} */ (codec)] : undefined;
    const mb = statSync(join(videoDir, f)).size / (KB * KB);
    if (limit === undefined) errors.push(`[video] /video/${f}: кодек вне ${Object.keys(VIDEO_BUDGET).join(' · ')}`);
    else if (mb > limit) errors.push(`[video] /video/${f}: ${mb.toFixed(2)} МБ > ${limit} (§6.1)`);
  }
  return errors;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
/**
 * Доли сгенерированного кода по исходникам (sourcemap v3): знаки строки от сегмента до следующего — источнику сегмента;
 * без источника — «?». Для [frame] по долям D107 (L2 = core ≤ 2,6 + forms/frame.ts ≤ 0,8; ревью core r1 perf)
 * @param {string} code
 * @param {{ sources: string[], mappings: string }} map
 * @returns {Map<string, number>} источник → знаков
 */
export function sourceShares(code, map) {
  const out = new Map();
  const lines = code.split('\n');
  const add = (/** @type {string} */ k, /** @type {number} */ n) => n > 0 && out.set(k, (out.get(k) ?? 0) + n);
  let src = 0;
  map.mappings.split(';').forEach((row, li) => {
    const len = lines[li]?.length ?? 0;
    let col = 0;
    /** @type {{ col: number, src: number | null }[]} */
    const segs = [];
    for (const seg of row ? row.split(',') : []) {
      const v = [];
      let shift = 0;
      let acc = 0;
      for (const ch of seg) {
        const d = B64.indexOf(ch);
        acc += (d & 31) << shift;
        if (d & 32) shift += 5;
        else {
          v.push(acc & 1 ? -(acc >>> 1) : acc >>> 1);
          acc = 0;
          shift = 0;
        }
      }
      col += v[0];
      if (v.length >= 4) src += v[1];
      segs.push({ col, src: v.length >= 4 ? src : null });
    }
    add('?', segs.length ? segs[0].col : len);
    segs.forEach((g, i) => add(g.src === null ? '?' : map.sources[g.src], (segs[i + 1]?.col ?? len) - g.col));
  });
  return out;
}

/**
 * [frame] по долям D107: оценка br каждой доли — br чанков пропорционально её знакам; без sourcemap — null
 * @param {string} astroDir
 * @param {string[]} files — чанки графа L2
 * @param {number} brTotal
 */
export function frameShares(astroDir, files, brTotal) {
  let forms = 0;
  let all = 0;
  for (const f of files) {
    const mf = join(astroDir, `${f}.map`);
    if (!existsSync(mf)) return null;
    for (const [src, n] of sourceShares(readFileSync(join(astroDir, f), 'utf8'), JSON.parse(readFileSync(mf, 'utf8')))) {
      all += n;
      if (/(?:^|\/)components\/forms\//.test(src)) forms += n;
    }
  }
  if (!all) return null;
  return { forms: (brTotal * forms) / all, core: (brTotal * (all - forms)) / all };
}

/** Предупреждение: доли L2 по D107 не меряны (нет *.js.map) — verify в полном прогоне делает его ошибкой */
export const FRAME_NO_MAP = "[frame] доли L2 по D107 не меряны: нет sourcemap (build.sourcemap 'hidden' в audit)";

/** Проверки по всему _astro: [frame] L2 и cookie, [island] острова с import(), [client-deps] */
export function checkAssets(astroDir, islands) {
  const errors = [];
  const warnings = [];
  const files = existsSync(astroDir) ? readdirSync(astroDir) : [];
  const sizes = new Map();
  const js = files.filter((f) => f.endsWith('.js'));
  const entryOf = (/** @type {string} */ prefix) => js.find((f) => f.startsWith(`${prefix}.`));
  /** слой каркаса: статический граф целиком (грузится сам, D46) */
  const layer = (prefix, budget, label) => {
    const entry = entryOf(prefix);
    if (!entry) return null;
    const g = chunkGraph(astroDir, entry, sizes);
    if (g.static.br > budget * KB) errors.push(`[frame] ${label} ${(g.static.br / KB).toFixed(2)} КБ > ${budget}`);
    return { entry, br: g.static.br, files: g.static.files };
  };
  const layers = {
    frame: layer('frame', JS_LAYERS.l2, 'L2 frame'),
    cookie: layer('cookie-banner', JS_LAYERS.cookie, 'cookie-banner'),
    motion: layer('motion', JS_LAYERS.motion, 'motion'),
  };
  // доли L2 (D107): core ≤ 2,6, формы convert ≤ 0,8 — по sourcemap сборки (build.sourcemap 'hidden' в audit); без карт —
  // предупреждение (молча гейт был пустым — ревью core r2 perf; verify в полном прогоне делает его ошибкой)
  const shares = layers.frame ? frameShares(astroDir, layers.frame.files, layers.frame.br) : null;
  if (layers.frame && !shares) warnings.push(FRAME_NO_MAP);
  if (shares) {
    if (shares.core > L2_SHARES.core * KB) errors.push(`[frame] L2 core ≈ ${(shares.core / KB).toFixed(2)} КБ > ${L2_SHARES.core} (D107)`);
    if (shares.forms > L2_SHARES.forms * KB)
      errors.push(`[frame] L2 forms/frame.ts ≈ ${(shares.forms / KB).toFixed(2)} КБ > ${L2_SHARES.forms} (D107)`);
  }
  // чанки L2 уже на странице — прирост острова их не считает
  const frameFiles = new Set(layers.frame?.files ?? []);
  for (const [tag, spec] of Object.entries(islands)) {
    if (tag === 'cookie-banner') continue;
    const entry = entryOf(tag);
    if (!entry) continue;
    const g = chunkGraph(astroDir, entry, sizes, frameFiles);
    errors.push(...islandIssues(tag, g, spec.br));
    layers[tag] = {
      entry,
      br: g.static.br + Math.max(0, ...Object.values(g.modes).map((m) => m.br)),
      shell: g.static.br,
      modes: Object.fromEntries(Object.entries(g.modes).map(([k, m]) => [k, m.br])),
      files: g.files,
    };
  }
  for (const f of js) {
    const src = readFileSync(join(astroDir, f), 'utf8');
    for (const [dep, re] of Object.entries(CLIENT_DEPS)) if (re.test(src)) errors.push(`[client-deps] ${dep} в _astro/${f}`);
    // пустой чанк — след лишнего файла в islands/ (`fmt-inst.d.ts`, ревью buy r2 perf): запись в карте L1 без кода
    if (
      !src
        .replace(/\/\/# sourceMappingURL=\S+/g, '')
        .replace(/\bexport\s*\{\s*\};?/g, '')
        .trim()
    )
      warnings.push(`[island] пустой чанк _astro/${f} (лишний файл в islands/? — D121)`);
  }
  return { errors, warnings, layers: Object.fromEntries(Object.entries(layers).filter(([, v]) => v)) };
}

/**
 * Доли `site.css` (D129): склейка исходника `src/styles/site.css` (lightningcss bundle + minify, br q11 — в пределах
 * байтов от `site.*.css` сборки) и маржинальный br каждого верхнего `@import` — склейка без него; владелец — zones.json
 * @returns {Promise<{ total: number, shares: Record<string, number>, errors: string[], warnings: string[] }>}
 */
export async function siteShares(entry = join(SITE, 'src/styles/site.css')) {
  const { bundleAsync } = await import('lightningcss');
  const src = readFileSync(entry, 'utf8');
  const imports = [...src.matchAll(/@import\s+['"]([^'"]+)['"]\s*;/g)].map((m) => m[1]);
  const size = async (/** @type {string | null} */ drop) => {
    const r = await bundleAsync({
      filename: entry,
      minify: true,
      resolver: {
        read: (f) =>
          f === entry && drop
            ? src.replace(new RegExp(`@import\\s+['"]${drop.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}['"]\\s*;`), '')
            : readFileSync(f, 'utf8'),
        resolve: (spec, from) => resolve(dirname(from), spec),
      },
    });
    return br(Buffer.from(r.code));
  };
  const zones = loadZones();
  const total = await size(null);
  /** @type {Record<string, number>} */
  const shares = {};
  for (const imp of imports) {
    const owner = ownersOf(relative(SITE, resolve(dirname(entry), imp)).replace(/\\/g, '/'), zones)[0] ?? '?';
    shares[owner] = (shares[owner] ?? 0) + (total - (await size(imp)));
  }
  const errors = [];
  const warnings = [];
  const f = (/** @type {number} */ b) => (b / KB).toFixed(2);
  for (const [z, b] of Object.entries(shares)) {
    const lim = SITE_SHARES[/** @type {keyof typeof SITE_SHARES} */ (z)];
    if (lim === undefined) errors.push(`[css-share] site.css: доля зоны ${z} ${f(b)} КБ — без квоты D129`);
    else if (b > lim * KB) errors.push(`[css-share] site.css: доля ${z} ${f(b)} КБ > ${lim} (D129)`);
  }
  if (total > SITE_FULL * CSS_BUDGET.site * KB)
    warnings.push(`[css-share] site.css ${f(total)} КБ > ${SITE_FULL * 100} % квоты ${CSS_BUDGET.site} (D129)`);
  return { total, shares, errors, warnings };
}

export async function runBudget(dist, { templates = true } = {}) {
  const astroDir = join(dist, '_astro');
  const { ISLANDS } = await import('../src/types/contracts.ts');
  const tokens = JSON.parse(readFileSync(join(SITE, 'src/data/tokens.json'), 'utf8'));
  const css = new Map();
  const cssText = new Map();
  const fonts = new Map();
  for (const f of walkFiles(dist)) {
    const u = urlOf(dist, f);
    if (f.endsWith('.css')) (css.set(u, br(readFileSync(f))), cssText.set(u, readFileSync(f, 'utf8')));
    if (f.endsWith('.woff2')) fonts.set(u, statSync(f).size);
  }
  const pages = walkFiles(dist)
    .filter((f) => f.endsWith('.html'))
    .sort()
    .map((f) => {
      const url = urlOf(dist, f);
      const t = match(url)?.route.t ?? '—';
      const r = checkPage({ url, html: readFileSync(f, 'utf8'), t, css, cssText, fonts, fontBudget: tokens.fonts.budget });
      if (t === '—') r.errors.push(`[route] ${url} не матчится на ROUTES`);
      return r;
    });
  const assets = checkAssets(astroDir, ISLANDS);
  // QA_DELIVERED (verify --zone): свои эталоны зоны сданы — их нет в dist = ошибка (D112)
  const tpl = templates ? checkTemplates(delivered(loadTemplates()), dist) : { errors: [], warnings: [] };
  const top = (k) =>
    [...pages]
      .sort((a, b) => b[k] - a[k])
      .slice(0, 10)
      .map((p) => ({ url: p.url, t: p.t, [k]: p[k] }));
  const site = await siteShares();
  const errors = [
    ...pages.flatMap((p) => p.errors.map((e) => `${e} · ${p.url}`)),
    ...assets.errors,
    ...checkVideo(join(dist, 'video')),
    ...tpl.errors,
    ...site.errors,
  ];
  const warnings = [
    ...pages.flatMap((p) => p.warnings.map((e) => `${e} · ${p.url}`)),
    ...assets.warnings,
    ...tpl.warnings,
    ...site.warnings,
  ];
  const siteCss = { total: site.total, shares: site.shares };
  return {
    dist,
    pages: pages.length,
    errors,
    warnings,
    layers: assets.layers,
    siteCss,
    top: { html: top('html'), dom: top('dom') },
    list: pages,
  };
}

if (import.meta.main) {
  const argv = process.argv.slice(2);
  const opt = (n, d) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : d);
  const dist = resolve(SITE, opt('--dist', process.env.DIST ?? 'dist'));
  const json = opt('--json');
  if (!existsSync(join(dist, 'index.html'))) {
    console.error(`budget: нет ${dist}/index.html — сначала сборка`);
    process.exit(2);
  }
  const r = await runBudget(dist, { templates: !argv.includes('--no-templates') });
  for (const p of r.list) {
    const mark = p.errors.length ? '✗' : p.warnings.length ? '△' : '✓';
    console.log(
      `${mark} ${p.url.padEnd(48)} ${p.t.padEnd(5)} HTML ${(p.html / KB).toFixed(1).padStart(5)} КБ · DOM ${String(p.dom).padStart(5)} · глуб. ${p.depth} · каркас ${p.chrome} · CSS ${(p.css / KB).toFixed(1)} + инлайн ${(p.inlineCss / KB).toFixed(1)} КБ`,
    );
    for (const e of [...p.errors, ...p.warnings]) console.log(`    ${e}`);
  }
  for (const [k, v] of Object.entries(r.layers))
    console.log(
      `  JS ${k}: ${(v.br / KB).toFixed(2)} КБ br${
        v.modes && Object.keys(v.modes).length
          ? ` (оболочка ${(v.shell / KB).toFixed(2)} + ${Object.entries(v.modes)
              .map(([m, b]) => `${m} ${(b / KB).toFixed(2)}`)
              .join(' | ')})`
          : ''
      } — ${v.files.join(', ')}`,
    );
  console.log(
    `  site.css (склейка src): ${(r.siteCss.total / KB).toFixed(2)} КБ br, доли ${Object.entries(r.siteCss.shares)
      .map(([z, b]) => `${z} ${(b / KB).toFixed(2)}`)
      .join(' · ')} (D129)`,
  );
  for (const e of r.errors.filter((x) => !x.includes(' · /'))) console.log(`✗ ${e}`);
  for (const w of r.warnings.filter((x) => !x.includes(' · /'))) console.log(`△ ${w}`);
  console.log(`\n${r.pages} страниц · ошибок ${r.errors.length} · предупреждений ${r.warnings.length}`);
  if (json) writeFileSync(json, JSON.stringify(r, null, 2));
  process.exit(r.errors.length ? 1 : 0);
}
