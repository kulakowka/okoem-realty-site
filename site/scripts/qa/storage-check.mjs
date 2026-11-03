#!/usr/bin/env node
// Реестр хранилищ браузера (70 §70.10.6, 80 §80.12, 152-ФЗ): каждый ключ setItem в JS dist — в STORAGE из
// src/lib/storage.ts (convert) с той же областью local·session; cookie из своего JS не ставим (согласие — consent.v1). usage:
//   node scripts/qa/storage-check.mjs [--dist dist-audit] [--root <site/>] [--json f] [--quiet]                — статически
//   node scripts/qa/storage-check.mjs --base https://localhost:4412 [--dist …] [--urls /a/,/b/] [--root …]   — + в браузере
// Статически: литеральные ключи `(local|session)Storage.setItem('…')` и `.setItem('…')` в `_astro/*.js`; запись
// `document.cookie =` — предупреждение (удаление `_ym*` при отзыве согласия — норма). В браузере (Chromium): перехват
// Storage.prototype.setItem и document.cookie, страницы + ♡ ⇄ + ввод в форму → ключи и области.
// Правила: [storage-registry] ключ вне реестра или не в своей области · [storage-cookie] cookie из JS сайта.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Report, SITE_DIR, cliArgs, distMissing, finish, gateOptions, pathOf, walkDist } from '../seo-assert.mjs';

/** Литеральные записи в JS: [{key, area: local|session|null, file}] и записи cookie */
export function scanJs(src, file = '') {
  const sets = [];
  for (const m of src.matchAll(/(?:(localStorage|sessionStorage)\s*(?:\?\.|\.))?setItem\(\s*(["'`])([^"'`$]+)\2/g))
    sets.push({ key: m[3], area: m[1] ? (m[1] === 'localStorage' ? 'local' : 'session') : null, file });
  const cookies = [...src.matchAll(/document\.cookie\s*=(?!=)/g)].map(() => ({ file }));
  return { sets, cookies };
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

/** В браузере: перехват записей на страницах и простых действиях пользователя */
export async function probe(base, urls) {
  const require = createRequire(import.meta.url);
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 }, locale: 'ru-RU' });
  await ctx.addInitScript(() => {
    const log = /** @type {any} */ (window.__store = []);
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      log.push({ key: String(k), area: this === window.localStorage ? 'local' : 'session' });
      return orig.call(this, k, v);
    };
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
      for (const sel of ['[data-act="fav"]', '[data-act="cmp"]'])
        await page
          .locator(sel)
          .first()
          .click({ timeout: 1500 })
          .catch(() => {});
      const f = page.locator('form').first();
      await f
        .locator('input[name="name"]')
        .first()
        .fill('Тест', { timeout: 1500 })
        .catch(() => {});
      await f
        .locator('input[type="tel"]')
        .first()
        .fill('+7 900 000-00-00', { timeout: 1500 })
        .catch(() => {});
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

if (import.meta.main) {
  const args = cliArgs(process.argv.slice(2));
  const o = gateOptions(args);
  if (distMissing('storage-check', o.dist)) process.exit(1);
  const root = args.root ? resolve(String(args.root)) : SITE_DIR;
  const r = new Report(o.only);
  const files = walkDist(o.dist);
  const seen = [];
  let cookies = 0;
  for (const f of files.filter((x) => /^_astro\/.+\.js$/.test(x))) {
    const s = scanJs(readFileSync(join(o.dist, f), 'utf8'), `/${f}`);
    seen.push(...s.sets);
    cookies += s.cookies.length;
    for (const c of s.cookies)
      r.warn('storage-cookie', c.file, 'document.cookie = … — проверить: только удаление _ym* при отзыве согласия');
  }
  if (args.base) {
    const urls = args.urls
      ? String(args.urls).split(',')
      : files
          .filter((f) => f.endsWith('.html'))
          .map(pathOf)
          .slice(0, 40);
    const live = await probe(String(args.base), urls);
    for (const c of live.filter((x) => x.area === 'cookie'))
      r.add('storage-cookie', c.file, `JS ставит cookie «${c.key}» (согласие — consent.v1 в localStorage)`);
    seen.push(...live.filter((x) => x.area !== 'cookie'));
  }
  const registry = await loadRegistry(root);
  if (!registry)
    r.warn(
      'storage-registry',
      'src/lib/storage.ts',
      `convert ещё не сдала реестр STORAGE; ключей в JS: ${[...new Set(seen.map((s) => s.key))].join(', ') || '—'}`,
    );
  else compare(seen, registry, r);
  const keys = [...new Set(seen.map((s) => s.key))];
  process.exit(
    finish('storage-check', { errors: r.errors, warnings: r.warnings }, args, `ключей ${keys.length}, cookie-записей ${cookies}`),
  );
}
