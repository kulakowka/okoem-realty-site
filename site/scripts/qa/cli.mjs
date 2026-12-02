// Общее для браузерных гейтов qa (first-screen, transfer, inp, crumbs, cells, hyphen, glyphs, photocontrast, ad-area):
// разбор аргументов, цели проверки (ключи templates.json, URL, файл со списком), Chrome stable через Playwright, контексты.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { FIXTURES, isFixture } from '../../e2e/fixture-data.ts';
import { delivered, loadTemplates, selectTemplates, templateOf } from './templates.mjs';

export { delivered };

const require = createRequire(import.meta.url);

/**
 * Аргументы командной строки: opt('--x', def) забирает пару, flag('--y') — флаг; rest — что осталось
 * @param {string[]} argv
 */
export function args(argv = process.argv.slice(2)) {
  const a = [...argv];
  return {
    opt(/** @type {string} */ name, /** @type {string | undefined} */ def = undefined) {
      const i = a.indexOf(name);
      return i < 0 ? def : a.splice(i, 2)[1];
    },
    flag(/** @type {string} */ name) {
      const i = a.indexOf(name);
      return i >= 0 && !!a.splice(i, 1);
    },
    get rest() {
      return a;
    },
  };
}

/** @typedef {{ key: string, url: string, t: string | null, variant?: string, lcp?: string, pending?: boolean, states?: string[], fixture?: string }} Target */

/**
 * Цели: ключи эталонов (`T08`, `T27:kontakty`, `all`), URL (`/zhk/`) или файл со списком URL; пусто — все эталоны.
 * URL без эталона получает `t` по routes.ts (`match(url).t`).
 * @param {string[]} list
 * @param {ReturnType<typeof loadTemplates>} [entries]
 * @returns {Target[]}
 */
export function targets(list, entries = delivered(loadTemplates())) {
  const file = list.length === 1 && existsSync(list[0]) && statSync(list[0]).isFile();
  const items = file ? readFileSync(list[0], 'utf8').trim().split('\n').filter(Boolean) : list;
  if (!items.length) return entries;
  return items.flatMap((a) => {
    if (!a.startsWith('/')) return selectTemplates(entries, [a]);
    const e = entries.find((x) => x.url === a);
    return [e ?? { key: a, url: a, t: templateOf(a) }];
  });
}

/** Окна первого экрана 03 §4 (11 вьюпортов, SPEC §6.7) */
export const VIEWPORTS_1E = /** @type {const} */ ([
  [320, 568],
  [360, 640],
  [375, 553],
  [390, 664],
  [402, 874],
  [412, 823],
  [430, 932],
  [1280, 720],
  [1366, 657],
  [1440, 900],
  [1920, 1080],
]);

/** Мобайл — ширина < 64em (шапка 56, бар), как в CSS проекта */
export const isMobile = (/** @type {number} */ w) => w < 1024;

/** Движки браузерных гейтов: Chrome stable (как LH) и WebKit Playwright — телефон как iPhone 15 Pro (ревью r1 mobile P2-11) */
export const ENGINES = /** @type {const} */ (['chromium', 'webkit']);
/** Устройство телефона в WebKit: UA и DPR iPhone 15 Pro (проект webkit-iphone в playwright.config.ts) */
export const WEBKIT_PHONE = 'iPhone 15 Pro';

/**
 * Движок из `--engine` (по умолчанию chromium); неизвестный — ошибка
 * @param {string | undefined} v
 * @returns {'chromium' | 'webkit'}
 */
export function engineOf(v) {
  const e = v ?? 'chromium';
  if (!(/** @type {readonly string[]} */ (ENGINES).includes(e))) throw new Error(`--engine ${e}: ожидается ${ENGINES.join(' | ')}`);
  return /** @type {'chromium' | 'webkit'} */ (e);
}

/**
 * Браузер гейта: Chrome stable (как LH и qa/*) или WebKit Playwright (`npx playwright install webkit`, шаг env)
 * @param {'chromium' | 'webkit'} [engine]
 */
export async function launch(engine = 'chromium') {
  const { chromium, webkit } = require('playwright');
  if (engine === 'webkit') return webkit.launch({ headless: true });
  return chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-certificate-errors'] });
}

/**
 * Контекст окна: < 768 — телефон (isMobile, touch); DPR 1, если не задан; ru-RU, Москва. WebKit-телефон — UA и DPR
 * iPhone 15 Pro (у ревьюера WebKit 320 и 390 — 3x: ширины из aspect-ratio и метрики шрифта, P1-3, P1-4)
 * @param {import('playwright').Browser} browser
 * @param {number} w
 * @param {number} h
 * @param {Partial<import('playwright').BrowserContextOptions>} [extra]
 */
export function context(browser, w, h, extra = {}) {
  const phone = w < 768;
  const iphone = phone && browser.browserType?.().name() === 'webkit' ? require('playwright').devices[WEBKIT_PHONE] : null;
  return browser.newContext({
    viewport: { width: w, height: h },
    deviceScaleFactor: iphone?.deviceScaleFactor ?? 1,
    ...(iphone ? { userAgent: iphone.userAgent } : {}),
    isMobile: phone,
    hasTouch: phone,
    locale: 'ru-RU',
    timezoneId: 'Europe/Moscow',
    ignoreHTTPSErrors: true,
    ...extra,
  });
}

/**
 * localStorage фикстуры эталона (§6.1: T29 «с фикстурой 2 лотов», 60 §60.15.3 `fixture`); без фикстуры — пусто
 * @param {{ fixture?: string }} it
 * @returns {Record<string, unknown>}
 */
export const fixtureOf = (it) => (it.fixture && isFixture(it.fixture) ? FIXTURES[it.fixture].local : {});

/**
 * Хранилище эталона до первого скрипта страницы (ревью qa r2 P1-2): чистое + фикстура. Один раз на вкладку (метка в
 * sessionStorage): контекст бывает общим на ширину — фикстура не протекает в следующий эталон, а переходы внутри
 * сценария не сбрасывают ввод
 * @param {import('playwright').Page} page
 * @param {{ fixture?: string }} it
 */
export async function seed(page, it) {
  await page.addInitScript((local) => {
    try {
      if (sessionStorage.getItem('qa:seed')) return;
      sessionStorage.setItem('qa:seed', '1');
      localStorage.clear();
      for (const [k, v] of Object.entries(local)) localStorage.setItem(k, JSON.stringify(v));
    } catch {
      /* хранилище недоступно (opaque origin) */
    }
  }, fixtureOf(it));
}

/** Итог гейта для verify: {errors, warnings, ...} в файл --json */
export function writeReport(/** @type {string | undefined} */ file, /** @type {object} */ data) {
  if (file) writeFileSync(file, JSON.stringify(data, null, 2));
}

/** Строка вывода в формате verify.runScript: «✗ …» — ошибка, «△ …» — предупреждение */
export const line = (/** @type {'ok' | 'warn' | 'fail'} */ s, /** @type {string} */ text) =>
  console.log(`${{ ok: '✓', warn: '△', fail: '✗' }[s]} ${text}`);

/** Первая строка сообщения исключения Playwright (без лога вызова) */
const firstLine = (/** @type {unknown} */ e) =>
  String(e instanceof Error ? e.message : e)
    .split('\n')[0]
    .trim();

/**
 * Обход страниц: окна × цели, новая вкладка на каждую страницу (с хранилищем эталона — seed); fn(page, target, [w, h]) → строки ошибок.
 * Страница с ответом ≥ 400 — ошибка (pending — пропуск). Итог — {checked, errors, warnings}: ошибки pending — предупреждения.
 * Исключение на странице (таймаут `page.goto` 30 с, `Target closed`, сбой fn) — повтор на новой вкладке; второй сбой —
 * строка `[page] … сбой` и следующая страница, а не падение гейта без отчёта (интеграция r2: glyphs упал на T07 через сон
 * машины, остальные эталоны не проверены)
 * @param {import('playwright').Browser} browser
 * @param {readonly (readonly [number, number])[]} sizes
 * @param {Target[]} items
 * @param {(page: import('playwright').Page, it: Target, size: readonly [number, number]) => Promise<string[]>} fn
 * @param {Partial<import('playwright').BrowserContextOptions>} [extra]
 * @param {{ tries?: number }} [opts]
 */
export async function eachPage(browser, sizes, items, fn, extra = {}, { tries = 2 } = {}) {
  const errors = [];
  const warnings = [];
  let checked = 0;
  for (const size of sizes) {
    const ctx = await context(browser, size[0], size[1], extra);
    for (const it of items) {
      const tag = `${size[0]}x${size[1]} ${it.key}${it.key === it.url ? '' : ` ${it.url}`}`;
      const sink = it.pending ? warnings : errors;
      let fault = '';
      for (let n = 1; n <= tries; n++) {
        /** @type {import('playwright').Page | null} */
        let page = null;
        try {
          page = await ctx.newPage();
          await seed(page, it); // фикстура эталона (T29 — cmp-2, fav-2): иначе гейт меряет пустую страницу
          const res = await page.goto(it.url.startsWith('http') ? it.url : `${extra.baseURL ?? ''}${it.url}`, { waitUntil: 'load' });
          fault = '';
          if (!res || res.status() >= 400) {
            if (!it.pending) errors.push(`[page] ${tag}: ${res?.status()}`);
            break;
          }
          const errs = (await fn(page, it, size)).map((e) => `${e} · ${tag}${it.pending ? ' (pending, диагностика)' : ''}`);
          sink.push(...errs);
          checked++;
          line(
            errs.length ? (it.pending ? 'warn' : 'fail') : 'ok',
            `${tag}${
              errs.length
                ? ` — ${errs.length}: ${errs
                    .slice(0, 3)
                    .map((e) => e.split(' · ')[0])
                    .join('; ')}`
                : ''
            }`,
          );
          break;
        } catch (e) {
          fault = firstLine(e);
          if (n < tries) line('warn', `${tag} — сбой, повтор: ${fault}`);
        } finally {
          await page?.close().catch(() => {});
        }
      }
      if (fault) {
        const e = `[page] ${tag}: сбой × ${tries} — ${fault}${it.pending ? ' (pending, диагностика)' : ''}`;
        sink.push(e);
        line(it.pending ? 'warn' : 'fail', e);
      }
    }
    await ctx.close().catch(() => {});
  }
  return { checked, errors, warnings };
}
