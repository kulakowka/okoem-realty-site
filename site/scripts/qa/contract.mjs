#!/usr/bin/env node
// Гейт [contract] (SPEC §6.3, §7.3, D73, D124): канон contracts.ts по src (шаг 2) и по dist (шаг 4).
//   · src: атрибуты data-*, цели commandfor, якоря <a href="#…">, острова (тег = файл, папка, define);
//   · dist: data-* и их значения (Е), острова в HTML и data-load (Ж), цели commandfor и popovertarget есть на странице
//     (или <template id="tpl-{id}">), closedby диалогов (Д), классы <html> (Е), варианты пропсов в классах компонентов
//     (Г: zhk-card--, lot-card--, plan-card--, hm--, badge--, disclaimer--, zhk--{id}), пути /plans/, /og/, /video/,
//     спрайт иконок (З), #cell-preview — <section popover="manual">; у любого <dialog> и #cell-preview — aria-labelledby
//     на узел внутри (§6.2); src: в components/*/islands/ — только <тег>.ts островов (D121), без импорта layout/frame/* (D126).
//   · dist --leads (verify — когда convert сдан): у `[commandfor="lead"][value=X]` на странице есть форма X.
//   node scripts/qa/contract.mjs [--dist dir] [--leads] [--json file]   код 1 — есть нарушения, строки «✗ …»
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ANCHORS, CLOSEDBY, DATA_ATTRS, DIALOG_IDS, HTML_CLASSES, ISLANDS, ZHK_IDS } from '../../src/types/contracts.ts';
import { findAll, parseHtml } from './html-tree.mjs';

const SITE = fileURLToPath(new URL('../..', import.meta.url));
/** Стандартные атрибуты вне канона: data-nosnippet — директива поисковиков (слой бара и cookie, 60 §60.5) */
const EXTERNAL = new Set(['nosnippet']);
/** Локальные якоря страниц (§7.3 Д): #spisok (T09), #q{n} (/faq/), #k{n}, #k{n}-e{m}, #t{n} (T10; блок ТХ — D141 п. 4) */
const LOCAL_ANCHOR = /^(?:spisok|q\d+|k\d+|k\d+-e\d+|t\d+)$/;
/** Состояние в hash (SPEC §4.1 «Без своего URL»): калькулятор `#prog=family&children=2`, генплан — не якорь §7.3 Д */
const HASH_STATE = /^[a-z]+=[^&]*(?:&[a-z]+=[^&]*)*$/;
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
/** Значения class / class:list — пробелами той же длины (строки не сдвигаются): класс кита `data-table` (D115) — не атрибут */
export const stripClassValues = (/** @type {string} */ src) =>
  src.replace(/\bclass(?::list)?=(?:"[^"]*"|'[^']*'|\{[^}]*\})/g, (m) => m.replace(/[^\n]/g, ' '));

export function checkFile(file, src) {
  const out = [];
  const code = stripClassValues(stripComments(src));
  const at = (i) => `${file}:${code.slice(0, i).split('\n').length}`;
  for (const m of code.matchAll(/(?<![\w.-])data-([a-z][a-z0-9-]*)(?=[\s=>"'`}/\]]|$)/g))
    if (!DATA.has(m[1])) out.push(`[contract] ${at(m.index)}: data-${m[1]} вне §7.3 Е`);
  for (const m of code.matchAll(/\.dataset\.([a-zA-Z]+)/g))
    if (!DATA.has(kebab(m[1]))) out.push(`[contract] ${at(m.index)}: dataset.${m[1]} (data-${kebab(m[1])}) вне §7.3 Е`);
  for (const m of code.matchAll(/\scommandfor="([^"{]+)"/g))
    if (!DIALOG_IDS.includes(m[1])) out.push(`[contract] ${at(m.index)}: commandfor="${m[1]}" — не диалог §7.3 Д`);
  for (const m of code.matchAll(/<a\b[^>]*?\shref="#([^"{]+)"/g))
    if (!KNOWN_ANCHORS.has(m[1]) && !LOCAL_ANCHOR.test(m[1]) && !HASH_STATE.test(m[1]))
      out.push(`[contract] ${at(m.index)}: якорь #${m[1]} вне §7.3 Д`);
  // D121: в islands/ — только острова канона `<тег>.ts` (ревью qa r3 P2-4: `fmt-inst.d.ts`, `helper_x.ts`, `Engine.ts` проходили
  // молча, а glob L1 `./**/islands/*.ts` брал их в карту и в чанки)
  const inIslands = /^src\/components\/[^/]+\/islands\/(.+)$/.exec(file);
  const island = /^src\/components\/([^/]+)\/islands\/([a-z][a-z0-9-]*)\.ts$/.exec(file);
  if (inIslands && !island)
    out.push(`[contract] ${file}: в islands/ — только <тег>.ts островов §7.3 Ж (D121), «${inIslands[1]}» — лишний файл`);
  if (island) {
    const [, dir, tag] = island;
    const spec = ISLANDS[tag];
    if (!spec) out.push(`[contract] ${file}: остров <${tag}> вне §7.3 Ж (новый остров — только через ядро)`);
    else if (spec.dir !== dir) out.push(`[contract] ${file}: остров <${tag}> — папка ${spec.dir}, не ${dir}`);
    const defined = [...code.matchAll(/customElements\.define\(\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
    if (!defined.includes(tag)) out.push(`[contract] ${file}: нет customElements.define('${tag}')`);
  }
  // D126: острова не импортируют layout/frame/* — общий модуль с каркасом Rollup выносит в отдельный чанк L2 (hero-video
  // и `frame/goal` откалывали чанк 2 752 > 2 662 Б); цели и параметры — событиями `goal`/`param`
  if (inIslands)
    for (const m of code.matchAll(/\b(?:import|export)\b[^'"`;]*?(?:from\s*)?\(?\s*['"`]([^'"`]*\blayout\/frame\/[^'"`]*)['"`]/g))
      out.push(`[contract] ${at(m.index)}: остров импортирует «${m[1]}» — каркас L2 только событиями goal/param (D126)`);
  return out;
}

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.name.startsWith('.') ? [] : e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );

/** Все нарушения по src (без тестов и витрин src/dev/) + острова канона без файла */
export function contractIssues(root = SITE) {
  const all = walk(join(root, 'src')).map((f) => relative(root, f).replace(/\\/g, '/'));
  // islands/ — любой файл (и тест, и .d.ts): там только острова (D121)
  const files = all.filter(
    (f) =>
      /^src\/components\/[^/]+\/islands\//.test(f) ||
      (/\.(?:astro|ts|mjs)$/.test(f) && !/\.test\.|^src\/dev\/|\/\.generated\//.test(f) && f !== 'src/types/contracts.ts'),
  );
  const out = files.flatMap((f) => checkFile(f, readFileSync(join(root, f), 'utf8')));
  const have = new Set(files);
  for (const [tag, spec] of Object.entries(ISLANDS))
    if (!have.has(`src/components/${spec.dir}/islands/${tag}.ts`))
      out.push(`[contract] нет src/components/${spec.dir}/islands/${tag}.ts (§7.3 Ж, заглушка зоны ${spec.zone})`);
  return out;
}

// ── dist ──
/** Значения атрибутов §7.3 Е и типов contracts.ts */
const VALUES = {
  ad: ['mortgage', 'installment', 'offer'],
  'queue-status': ['concept', 'presale', 'sale', 'built'],
  disclaimer: ['zhk', 'mortgage', 'installment', 'offer', 'price', 'render', 'demo'],
  intent: ['book', 'ask', 'notify'],
  act: ['fav', 'cmp', 'share', 'copy', 'print'],
  reveal: ['up', 'up-1', 'up-2', 'up-3', 'frame', 'draw'],
  load: ['idle', 'visible', 'intent', 'query'],
  kind: ['guide'], // D105, 50 §50.13, 70 §70.9: article[data-kind="guide"] (в §7.3 Е `article` — элемент)
  state: ['ready'],
  store: ['0'],
};
/** Атрибуты только на <html> (§7.3 Г, Е) */
const HTML_ONLY = new Set(['pd-ver', 'ad-ver', 'store']);
/** Формы без проверки --leads: callback — запасная форма openLead(), viewing — правило 80 §80.1 (e2e) */
const LEAD_FREE = new Set(['callback', 'viewing']);
/**
 * D128, D138: `data-media` острова — строкой канона `ISLANDS[tag].media` (contracts-v1.1): нет в каноне — нет и атрибута,
 * есть — тот же запрос (`chess-grid` — `(pointer: coarse)`, `hero-video` — `(min-width: 64em)`). Канон без единого
 * `media` (до тега `contracts-v1.1`) — не сверяем
 * @param {string} tag
 * @param {string | undefined} value
 * @param {Record<string, { media?: string }>} [islands]
 */
export function mediaIssue(tag, value, islands = ISLANDS) {
  if (!Object.values(islands).some((s) => 'media' in s)) return null;
  const want = islands[tag]?.media;
  if (value === want) return null;
  return `data-media="${value ?? ''}" — у <${tag}> ${want ? `«${want}»` : 'без data-media'} (§7.3 Ж, D128)`;
}
/** Атрибуты на своём элементе (§7.3 Е): data-kind — у <article> гайда (D105) */
const ON_TAG = { kind: 'article' };
/** Варианты пропсов в классах компонентов (§7.3 Г): префикс → допустимые модификаторы */
const VARIANTS = {
  'zhk-card': ['feature', 'grid', 'list', 'compact', 'menu'],
  'lot-card': ['row', 'tile', 'compact'],
  'plan-card': ['tile', 'row'],
  hm: ['line', 'scale', 'block'],
  badge: ['ok', 'warn', 'brand', 'promo', 'outline', 'ai', 's'],
  // variant (DisclaimerVariant §7.3, `line` — D139 п. 8) и `lines` — Dz строками по ЖК (contracts-v1.1, D138)
  disclaimer: [...VALUES.disclaimer, 'full', 'short', 'bar', 'footer', 'form', 'pdf', 'og', 'line', 'lines'],
  zhk: [...ZHK_IDS],
};
/** Файлы §7.3 З и §4.1 «Файлы и эндпоинты» */
const PATHS = [
  [
    /^\/plans\//,
    /^\/plans\/(?:[a-z]{2}-[\w-]+?(?:-m)?\.(?:svg|png)|genplan-[a-z]{2}(?:-[kt]\d+)?\.svg|lokaciya-(?:[a-z]{2}|portfolio)\.svg)$/,
  ],
  [/^\/og\//, /^\/og\/(?:zhk-[a-z-]+|razdel-[a-z-]+|default)\.jpg$/],
  [/^\/video\//, /^\/video\/v1\.[0-9a-f]{8}\.(?:av1|h264)-1080\.mp4$/],
];
const HTML_CLASS = new Set([...HTML_CLASSES]);
const isHtmlClass = (/** @type {string} */ c) => HTML_CLASS.has(c) || /^(?:started|ended)-\d{8}$/.test(c);

/**
 * Нарушения канона в одной странице сборки
 * @param {string} url
 * @param {string} html
 * @param {{ leads?: boolean }} [o] — leads: формы convert сданы — у каждой `[commandfor="lead"][value=X]` на странице
 *   есть форма X (`template#tpl-lead-X` или `lead-form.lead--X`), иначе `openLead()` молча откроет callback (ревью core r2);
 *   `viewing` без формы — правило 80 §80.1 (ссылка /zapis-na-prosmotr/, e2e dialogs.spec), здесь не дублируется
 * @returns {string[]}
 */
export function checkHtml(url, html, { leads = false } = {}) {
  const out = [];
  const root = parseHtml(html);
  const all = findAll(root, () => true);
  const ids = new Set(all.map((n) => n.attrs.id).filter(Boolean));
  const leadForms = new Set(
    all
      .filter((n) => n.tag === 'lead-form')
      .flatMap((n) => (n.attrs.class ?? '').split(/\s+/))
      .filter((c) => c.startsWith('lead--'))
      .map((c) => c.slice(6)),
  );
  const leadSeen = new Set();
  const at = (/** @type {import('./html-tree.mjs').Node} */ n) => `${url} <${n.tag}${n.attrs.id ? `#${n.attrs.id}` : ''}>`;
  for (const n of all) {
    for (const [name, value] of Object.entries(n.attrs)) {
      if (!name.startsWith('data-')) continue;
      const a = name.slice(5);
      if (!DATA.has(a)) out.push(`[contract] ${at(n)}: data-${a} вне §7.3 Е`);
      else if (VALUES[a] && !value.split(/\s+/).every((v) => VALUES[a].includes(v)))
        out.push(`[contract] ${at(n)}: data-${a}="${value}" — не из ${VALUES[a].join('·')}`);
      if (HTML_ONLY.has(a) && n.tag !== 'html') out.push(`[contract] ${at(n)}: data-${a} — только на <html>`);
      const tag = ON_TAG[/** @type {keyof typeof ON_TAG} */ (a)];
      if (tag && n.tag !== tag) out.push(`[contract] ${at(n)}: data-${a} — только на <${tag}> (§7.3 Е)`);
    }
    const lv = n.attrs.commandfor === 'lead' ? n.attrs.value : undefined;
    if (leads && lv && !LEAD_FREE.has(lv) && !leadSeen.has(lv)) {
      leadSeen.add(lv);
      if (!ids.has(`tpl-lead-${lv}`) && !leadForms.has(lv))
        out.push(
          `[contract] ${at(n)}: [commandfor="lead"][value="${lv}"] — на странице нет формы ${lv} (template#tpl-lead-${lv} или lead-form.lead--${lv})`,
        );
    }
    if (n.tag.includes('-')) {
      const spec = ISLANDS[n.tag];
      if (!spec) out.push(`[contract] ${at(n)}: custom element <${n.tag}> вне островов §7.3 Ж`);
      else if (!n.inTemplate) {
        if (!spec.load.some((l) => l === n.attrs['data-load']))
          out.push(`[contract] ${at(n)}: data-load="${n.attrs['data-load'] ?? ''}" — у <${n.tag}> ${spec.load.join('·')}`);
        const media = mediaIssue(n.tag, n.attrs['data-media']);
        if (media) out.push(`[contract] ${at(n)}: ${media}`);
      }
    } else if ('data-load' in n.attrs) out.push(`[contract] ${at(n)}: data-load не на острове`);
    for (const attr of ['commandfor', 'popovertarget']) {
      const id = n.attrs[attr];
      if (id && !ids.has(id) && !ids.has(`tpl-${id}`))
        out.push(`[contract] ${at(n)}: ${attr}="${id}" — нет #${id} и <template id="tpl-${id}">`);
    }
    if (n.tag === 'dialog' && DIALOG_IDS.includes(n.attrs.id)) {
      const want = CLOSEDBY[n.attrs.id] ?? 'any';
      if (n.attrs.closedby !== want) out.push(`[contract] ${at(n)}: closedby="${n.attrs.closedby ?? ''}" ≠ ${want} (§7.3 Д)`);
    }
    if (n.attrs.id === 'cell-preview' && !(n.tag === 'section' && n.attrs.popover === 'manual'))
      out.push(`[contract] ${at(n)}: #cell-preview — <section popover="manual"> (§7.3 Д)`);
    // §6.2 «диалоги — aria-labelledby» (ревью qa r2 P2-7): axe aria-dialog-name пропускает и aria-label — имя только
    // по видимому заголовку внутри панели; цель ссылки — узел с этим id внутри самого диалога. Любой <dialog>, не только
    // §7.3 Д: локальный лайтбокс T13 `dialog.gal__dlg` тоже (ревью qa r3 P2-14)
    if (n.tag === 'dialog' || n.attrs.id === 'cell-preview') {
      const refs = (n.attrs['aria-labelledby'] ?? '').split(/\s+/).filter(Boolean);
      if (!refs.length) out.push(`[contract] ${at(n)}: нет aria-labelledby (§6.2: имя диалога — его заголовок)`);
      const inside = new Set(findAll(n, (x) => x !== n && !!x.attrs.id).map((x) => x.attrs.id));
      for (const id of refs.filter((x) => !inside.has(x)))
        out.push(`[contract] ${at(n)}: aria-labelledby="${id}" — ${ids.has(id) ? `#${id} вне диалога` : `нет узла #${id}`}`);
    }
    if (n.tag === 'html')
      for (const c of (n.attrs.class ?? '').split(/\s+/).filter(Boolean))
        if (!isHtmlClass(c)) out.push(`[contract] ${url} <html>: класс ${c} вне §7.3 Е`);
    for (const c of (n.attrs.class ?? '').split(/\s+/)) {
      const m = /^([a-z]+(?:-[a-z]+)?)--([\w-]+)$/.exec(c);
      if (m && VARIANTS[m[1]] && !VARIANTS[m[1]].includes(m[2]))
        out.push(`[contract] ${at(n)}: .${c} — вариант вне ${VARIANTS[m[1]].join('·')}`);
    }
    for (const attr of ['src', 'href', 'srcset', 'poster', 'content']) {
      const v = n.attrs[attr];
      if (!v) continue;
      for (const raw of attr === 'srcset' ? v.split(',').map((x) => x.trim().split(/\s+/)[0]) : [v]) {
        const path = raw.replace(/^https?:\/\/[^/]+/, '').split(/[?#]/)[0];
        for (const [scope, re] of PATHS) if (scope.test(path) && !re.test(path)) out.push(`[contract] ${at(n)}: ${path} — путь вне §7.3 З`);
      }
    }
    if (n.tag === 'use') {
      const href = n.attrs.href ?? '';
      // спрайт иконок или символ плана `#plan` файла /plans/ (карточки 1Э — D98, ревью catalog r1; путь — §7.3 З «Планы»).
      // ВРЕМЕННО (ревью qa r1 P2-7): символа `#plan` в каноне §7.3 З/Д ещё нет — просьба о строке contracts-v1.N у core
      // (.builds/inbox/core.md «от qa-gates … п. 8», «от qa: символ плана в §7.3 З»); после строки в §7.3 — снять пометку,
      // если core откажет — убрать ветку /plans/ и вернуть карточкам `<img>`
      if (
        !/^(?:\/_astro\/icons\.[\w-]+\.svg)?#(?:i|brand)-[a-z0-9-]+$/.test(href) &&
        !/^\/plans\/[a-z]{2}-[a-z0-9-]+\.svg#plan$/.test(href)
      )
        out.push(
          `[contract] ${at(n)}: <use href="${href}"> — не спрайт иконок и не символ плана /plans/…#plan (временно, до строки core в §7.3 З)`,
        );
    }
  }
  if (!all.some((n) => n.tag === 'main' && n.attrs.id === 'main'))
    out.push(`[contract] ${url}: нет <main id="main"> (цель skip-link, §7.3 Д)`);
  return out;
}

/**
 * Все нарушения сборки: HTML-страницы и имена файлов /plans/, /og/, /video/
 * @param {string} dist
 * @param {{ leads?: boolean }} [o] — см. checkHtml
 */
export function distIssues(dist, o = {}) {
  const files = readdirSync(dist, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile())
    .map((e) => `/${relative(dist, join(e.parentPath, e.name)).replace(/\\/g, '/')}`);
  const out = [];
  for (const f of files) {
    for (const [scope, re] of PATHS) if (scope.test(f) && !re.test(f)) out.push(`[contract] файл ${f} — имя вне §7.3 З`);
    if (f.endsWith('.html')) out.push(...checkHtml(f.replace(/(^|\/)index\.html$/, '$1'), readFileSync(join(dist, f), 'utf8'), o));
  }
  return out;
}

if (import.meta.main) {
  const argv = process.argv.slice(2);
  const di = argv.indexOf('--dist');
  const dist = di >= 0 ? resolve(SITE, argv[di + 1]) : null;
  if (dist && !existsSync(join(dist, 'index.html'))) throw new Error(`contract: нет ${dist}/index.html`);
  const issues = dist ? distIssues(dist, { leads: argv.includes('--leads') }) : contractIssues();
  for (const e of issues) console.log(`✗ ${e}`);
  console.log(issues.length ? `[contract] нарушений: ${issues.length}` : `[contract] ✓ канон §7.3 соблюдён (${dist ? 'dist' : 'src'})`);
  const ji = argv.indexOf('--json');
  if (ji >= 0) writeFileSync(argv[ji + 1], JSON.stringify({ errors: issues }, null, 2));
  process.exit(issues.length ? 1 : 0);
}
