#!/usr/bin/env node
// Реестр хранилищ браузера (70 §70.10.6, 80 §80.12, 152-ФЗ): каждый ключ, который JS dist пишет в localStorage и
// sessionStorage, — в STORAGE из src/lib/storage.ts (convert) с той же областью; cookie из своего JS не ставим (согласие —
// consent.v1). usage:
//   node scripts/qa/storage-check.mjs [--dist dist-audit] [--root <site/>] [--json f] [--quiet]                — статически
//   node scripts/qa/storage-check.mjs --base https://localhost:4412 [--dist …] [--urls /a/,/b/] [--root …]   — + в браузере
// Статически: `setItem('…')`, `localStorage.k = …`, `localStorage['k'] = …` в `_astro/*.js`. Ключ-переменная (обёртка
// lib/storage.ts: `lsSet(k, …)` → `setItem(l, …)`) статически не читается — без --base это ошибка: verify гоняет только
// с --base. В браузере (Chromium): перехват Storage.prototype.setItem, Proxy на localStorage/sessionStorage (запись
// свойством) и document.cookie; страницы — эталоны templates.json из сборки + ♡ ⇄, фильтр выдачи, квиз, ввод в форму,
// согласие в баннере. `document.cookie =` в статике — предупреждение (удаление `_ym*` при отзыве согласия — норма).
// Правила: [storage-registry] ключ вне реестра, не в своей области, ключ-переменная без --base · [storage-cookie] cookie из JS.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadTemplates } from './templates.mjs';
import { Report, SITE_DIR, cliArgs, distMissing, finish, gateOptions, onlyGuard, pathOf, walkDist } from '../seo-assert.mjs';

/** Коды storage-check (--only сверяется с ними: опечатка — exit 2, а не ✓ при 0 проверок) */
export const CODES = ['storage-registry', 'storage-cookie'];

const AREA = { localStorage: 'local', sessionStorage: 'session' };
/**
 * Записи в JS: литеральные ключи [{key, area: local|session|null, file}], ключи-переменные [{expr, file}] и записи cookie
 * @param {string} src
 */
export function scanJs(src, file = '') {
  const sets = [];
  const dynamic = [];
  for (const m of src.matchAll(/(?:(localStorage|sessionStorage)\s*(?:\?\.|\.))?setItem\(\s*(["'`])([^"'`$]+)\2/g))
    sets.push({ key: m[3], area: m[1] ? AREA[m[1]] : null, file });
  // setItem(ключ-переменная, …) — обёртка; литерал и шаблон без ${} — выше
  for (const m of src.matchAll(/\bsetItem\(\s*(?!["'`])([^,)]{1,40})\s*,/g)) dynamic.push({ expr: m[1].trim(), file });
  for (const m of src.matchAll(/\bsetItem\(\s*`([^`]*\$\{[^`]*)`/g)) dynamic.push({ expr: `\`${m[1]}\``, file });
  // запись свойством: localStorage.k = v, localStorage['k'] = v, localStorage[k] = v (не ==, не ===)
  for (const m of src.matchAll(/\b(localStorage|sessionStorage)\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*(["'`])([^"'`$]+)\3\s*\])\s*=(?!=)/g))
    if (!['setItem', 'getItem', 'removeItem', 'clear', 'key', 'length'].includes(m[2] ?? ''))
      sets.push({ key: m[2] ?? m[4], area: AREA[m[1]], file });
  for (const m of src.matchAll(/\b(localStorage|sessionStorage)\s*\[\s*(?!["'`])([^\]]{1,40})\]\s*=(?!=)/g))
    dynamic.push({ expr: `${m[1]}[${m[2].trim()}]`, file });
  const cookies = [...src.matchAll(/document\.cookie\s*=(?!=)/g)].map(() => ({ file }));
  return { sets, dynamic, cookies };
}

/** Сверка записей с реестром */
export function compare(seen, registry, r, where = 'dist') {
  const reg = new Map(registry.map((e) => [e.key, e]));
  const done = new Set();
  for (const s of seen) {
    const id = `${s.key}|${s.area}`;
    if (done.has(id)) continue;
    done.add(id);
    const e = reg.get(s.key);
    if (!e) r.add('storage-registry', s.file || where, `ключ «${s.key}» (${s.area ?? 'область ?'}) не в реестре STORAGE (lib/storage.ts)`);
    else if (s.area && e.area !== s.area)
      r.add('storage-registry', s.file || where, `ключ «${s.key}»: ${s.area}Storage, в реестре — ${e.area}`);
  }
}

/** Реестр convert: STORAGE из src/lib/storage.ts корня; null — зона не сдала */
export async function loadRegistry(root = SITE_DIR) {
  const f = join(root, 'src/lib/storage.ts');
  if (!existsSync(f)) return null;
  const mod = await import(pathToFileURL(f).href);
  return Array.isArray(mod.STORAGE) ? mod.STORAGE : null;
}

/** URL зонда: эталоны templates.json, которые есть в сборке (по одному на шаблон×вариант), затем прочие — до limit */
export function probeUrls(files, entries = loadTemplates(), limit = 40) {
  const pages = new Set(files.filter((f) => f.endsWith('.html')).map(pathOf));
  const etalons = entries.map((e) => e.url).filter((u) => pages.has(u.split('?')[0]));
  return [...new Set([...etalons, ...pages])].slice(0, Math.max(limit, etalons.length));
}

/** Действия зонда на странице: каждое — без ошибки, если элемента нет */
const ACTIONS = [
  ['♡', (p) => p.locator('[data-act="fav"]').first().click({ timeout: 1500 })],
  ['⇄', (p) => p.locator('[data-act="cmp"]').first().click({ timeout: 1500 })],
  ['согласие', (p) => p.locator('cookie-banner button').first().click({ timeout: 1500 })],
  [
    'фильтр',
    (p) =>
      p
        .locator('form[role="search"] input[type="checkbox"], form[role="search"] input[type="radio"]')
        .first()
        .check({ force: true, timeout: 1500 }),
  ],
  ['квиз', (p) => p.locator('quiz-flow button, [data-quiz] button, .quiz button').first().click({ timeout: 1500 })],
  ['форма', (p) => p.locator('form input[name="name"]').first().fill('Тест', { timeout: 1500 })],
  ['телефон', (p) => p.locator('form input[type="tel"]').first().fill('+7 900 000-00-00', { timeout: 1500 })],
];

/** В браузере: перехват записей на страницах и простых действиях пользователя */
export async function probe(base, urls) {
  const require = createRequire(import.meta.url);
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 }, locale: 'ru-RU' });
  await ctx.addInitScript(() => {
    const log = /** @type {any} */ (window.__store = []);
    const real = { local: window.localStorage, session: window.sessionStorage };
    const areaOf = (s) => (s === real.local ? 'local' : 'session');
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      log.push({ key: String(k), area: areaOf(this) });
      return orig.call(this, k, v);
    };
    // запись свойством (localStorage.k = v) мимо setItem — Proxy вместо window.localStorage/sessionStorage
    for (const [name, area] of [
      ['localStorage', 'local'],
      ['sessionStorage', 'session'],
    ]) {
      const target = real[area];
      const proxy = new Proxy(target, {
        set(t, k, v) {
          log.push({ key: String(k), area });
          orig.call(t, String(k), String(v));
          return true;
        },
        get(t, k) {
          const v = Reflect.get(t, k, t);
          return typeof v === 'function' ? v.bind(t) : v;
        },
      });
      Object.defineProperty(window, name, { configurable: true, get: () => proxy });
    }
    const d = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie');
    if (d?.set)
      Object.defineProperty(document, 'cookie', {
        configurable: true,
        get: () => d.get?.call(document),
        set: (v) => {
          if (!/max-age=0|expires=Thu, 01 Jan 1970/i.test(v)) log.push({ key: String(v).split('=')[0].trim(), area: 'cookie' });
          d.set?.call(document, v);
        },
      });
  });
  const seen = [];
  for (const u of urls) {
    const page = await ctx.newPage();
    try {
      await page.goto(new URL(u, base).href, { waitUntil: 'load', timeout: 30_000 });
      for (const [, act] of ACTIONS) await act(page).catch(() => {}); // нет элемента на странице — действие пропущено
      await page.keyboard.press('Tab').catch(() => {});
      await page.waitForTimeout(400);
      for (const s of await page.evaluate(() => /** @type {any} */ (window).__store)) seen.push({ ...s, file: u });
    } finally {
      await page.close();
    }
  }
  await browser.close();
  return seen;
}

/** CLI: без top-level await */
/** Инлайн-скрипты HTML (без src и без JSON: ld+json, importmap, data-json) */
export function inlineScripts(html) {
  const out = [];
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attrs = m[1];
    if (/\bsrc\s*=/.test(attrs) || /type\s*=\s*["']?(?:application\/(?:ld\+)?json|importmap|speculationrules)/i.test(attrs)) continue;
    if (m[2].trim()) out.push(m[2]);
  }
  return out;
}

/**
 * Гейт: ключи хранилищ в JS сборки (бандлы и инлайн-скрипты) против реестра STORAGE; base — живой зонд (Proxy на
 * Storage, сценарии), без него ключ-переменная — ✗ «нужен --base». Витрина зовёт статику, CLI — и зонд
 * @param {{ dist: string, root?: string, base?: string, urls?: string[] }} ctx
 */
export async function run(ctx, only = []) {
  const root = ctx.root ?? SITE_DIR;
  const r = new Report(only);
  const files = walkDist(ctx.dist);
  const seen = [];
  const dynamic = [];
  let cookies = 0;
  // JS сборки: бандлы _astro/*.js и инлайн-<script> страниц (L0, острова без бандла)
  const sources = [
    ...files.filter((x) => /^_astro\/.+\.js$/.test(x)).map((f) => [`/${f}`, readFileSync(join(ctx.dist, f), 'utf8')]),
    ...files
      .filter((x) => x.endsWith('.html'))
      .flatMap((f) => inlineScripts(readFileSync(join(ctx.dist, f), 'utf8')).map((js, i) => [`${pathOf(f)} <script> ${i + 1}`, js])),
  ];
  for (const [file, src] of sources) {
    const s = scanJs(src, file);
    seen.push(...s.sets);
    dynamic.push(...s.dynamic);
    cookies += s.cookies.length;
    for (const c of s.cookies)
      r.warn('storage-cookie', c.file, 'document.cookie = … — проверить: только удаление _ym* при отзыве согласия');
  }
  if (ctx.base) {
    const templates = loadTemplates(JSON.parse(readFileSync(join(root, 'src/data/templates.json'), 'utf8')));
    const live = await probe(ctx.base, ctx.urls ?? probeUrls(files, templates));
    for (const c of live.filter((x) => x.area === 'cookie'))
      r.add('storage-cookie', c.file, `JS ставит cookie «${c.key}» (согласие — consent.v1 в localStorage)`);
    seen.push(...live.filter((x) => x.area !== 'cookie'));
  } else
    for (const [file, list] of Map.groupBy(dynamic, (d) => d.file))
      r.add(
        'storage-registry',
        file,
        `ключ-переменная (${[...new Set(list.map((d) => d.expr))].slice(0, 3).join(', ')}) — статически не читается, нужен --base`,
      );
  const registry = await loadRegistry(root);
  if (!registry)
    r.warn(
      'storage-registry',
      'src/lib/storage.ts',
      `convert ещё не сдала реестр STORAGE; ключей в JS: ${[...new Set(seen.map((s) => s.key))].join(', ') || '—'}`,
    );
  else compare(seen, registry, r);
  return { errors: r.errors, warnings: r.warnings, keys: [...new Set(seen.map((s) => s.key))].length, cookies };
}

async function main() {
  const args = cliArgs(process.argv.slice(2));
  const o = gateOptions(args);
  onlyGuard('storage-check', o.only, CODES);
  if (distMissing('storage-check', o.dist)) return 1;
  const res = await run(
    {
      dist: o.dist,
      root: o.root,
      base: args.base ? String(args.base) : undefined,
      urls: args.urls ? String(args.urls).split(',') : undefined,
    },
    o.only,
  );
  return finish('storage-check', res, args, `ключей ${res.keys}, cookie-записей ${res.cookies}`);
}

if (import.meta.main) main().then((code) => process.exit(code));
