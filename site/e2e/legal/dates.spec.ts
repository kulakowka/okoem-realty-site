// Предохранитель дат (D83, 70 §70.6.4, 60 §60.8 п. 6): `Date` = старт продаж vl-1 + 1 с, эпоха + 20 дней и конец самой
// ранней акции + 1 с на T01, T03 `vl`, T07 `presale`, T19, T20 (и прочих страницах с data-before/data-after/data-end) —
// прошедших дат «в будущем» нет: [data-before="d"] при d ≤ сегодня (МСК) скрыт, [data-after="d"] — показан; истёкшие
// [data-end] скрыты (кроме T20), html несёт started-/ended-; CLS ≤ 0,01. До даты — наоборот. Эталоны T01, T03 vl,
// T07 presale, T19, T20 — все, через requireEtalon (сданный без страницы или без дат — ✗, pending — skip); прочие
// страницы с датами — до 6, одним тестом на момент (заголовки не зависят от сборки). Один проект — chromium-1440.
import { expect, test } from '../fixtures.ts';
import type { Page } from '@playwright/test';
import { getCatalog } from '../../src/lib/catalog/load.ts';
import { publishedOffers } from '../../src/lib/catalog/indexes.ts';
import { epochOf } from '../../scripts/seo-assert.mjs';
import { etalons, pagesFor, requireEtalon } from './legal-ctx.ts';

const EPOCH = epochOf(); // одна эпоха гейтов: LEGEND_EPOCH → seo/epoch.lock → 2026-11-01
const cat = getCatalog();
const salesStart = cat.phases.find((p) => p.saleState === 'presale')?.salesStart ?? null;
/** Дата МСК + n дней: календарь, без toISOString() (полночь МСК — это вчера по UTC) */
function addDays(iso: string, n: number) {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y!, m! - 1, d! + n));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}
/** Самый ранний конец активной акции — после него проверяются ended-* и скрытые [data-end] */
const firstEnd = publishedOffers(cat)
  .map((o) => String(o.end).slice(0, 10))
  .filter((d) => d >= EPOCH)
  .sort()[0];
/** Моменты проверки: эпоха (всё «до»), старт продаж + 1 с, эпоха + 20 дней, конец акции + 1 с (23:59:59 МСК + 1 с) */
const MOMENTS = [
  { name: `эпоха ${EPOCH}`, at: `${EPOCH}T12:00:00+03:00` },
  ...(salesStart ? [{ name: `старт продаж ${salesStart} + 1 с`, at: `${salesStart}T00:00:01+03:00` }] : []),
  { name: `эпоха + 20 дней (${addDays(EPOCH, 20)})`, at: `${addDays(EPOCH, 20)}T12:00:00+03:00` },
  ...(firstEnd ? [{ name: `конец акции ${firstEnd} + 1 с`, at: `${addDays(firstEnd, 1)}T00:00:00+03:00` }] : []),
];
const DATED = (h: string) => /data-(?:before|after|end)="/.test(h);
const pages = pagesFor(DATED, etalons(['T01', 'T03:vl', 'T07:presale', 'T19', 'T20']), 6);

/** Состояние предохранителя на странице для «сегодня» (МСК) */
function fuse(today: string) {
  const shown = (el: Element) => getComputedStyle(el).display !== 'none';
  const list = (el: Element, a: string) => (el.getAttribute(a) ?? '').split(/\s+/).filter(Boolean);
  const bad: string[] = [];
  const cls = document.documentElement.classList;
  for (const el of document.querySelectorAll('[data-before]')) {
    if (el.closest('template')) continue;
    const d = list(el, 'data-before')[0]!;
    if (d <= today && shown(el)) bad.push(`[data-before="${d}"] виден после даты: «${(el.textContent ?? '').trim().slice(0, 50)}»`);
    if (d > today && !shown(el)) bad.push(`[data-before="${d}"] скрыт до даты`);
  }
  for (const el of document.querySelectorAll('[data-after]')) {
    if (el.closest('template')) continue;
    const d = list(el, 'data-after')[0]!;
    if (d <= today && !shown(el)) bad.push(`[data-after="${d}"] скрыт после даты`);
    if (d > today && shown(el)) bad.push(`[data-after="${d}"] виден до даты: «${(el.textContent ?? '').trim().slice(0, 50)}»`);
  }
  for (const d of (document.documentElement.dataset.start ?? '').split(' ').filter(Boolean))
    if (d <= today && !cls.contains(`started-${d.replace(/-/g, '')}`)) bad.push(`нет html.started-${d}`);
  for (const d of (document.documentElement.dataset.end ?? '').split(' ').filter(Boolean))
    if (d < today && !cls.contains(`ended-${d.replace(/-/g, '')}`)) bad.push(`нет html.ended-${d}`);
  return bad;
}

/** Часы и счётчик CLS страницы — до первой загрузки (init-скрипт работает на каждой навигации) */
async function prepare(page: Page, at: string) {
  await page.clock.setFixedTime(new Date(at));
  await page.addInitScript(() => {
    (window as unknown as { __cls: number }).__cls = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[])
        if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
}
/** Предохранитель на странице url в момент at: даты, истёкшие [data-end], CLS после прокрутки; URL — в тексте ошибки */
async function checkFuse(page: Page, url: string, at: string) {
  await page.goto(url, { waitUntil: 'load' });
  const today = new Date(Date.parse(at) + 3 * 3600e3).toISOString().slice(0, 10);
  const ended = url.startsWith('/akcii/') && url !== '/akcii/';
  expect.soft(await page.evaluate(fuse, today), `${url} @ ${today}`).toEqual([]);
  if (!ended)
    for (const el of await page.locator('[data-end]').all()) {
      const ends = ((await el.getAttribute('data-end')) ?? '').split(/\s+/).filter(Boolean);
      if (ends.length && ends.every((d) => d < today))
        expect.soft(await el.isVisible(), `${url}: [data-end="${ends.join(' ')}"] истекла, но видна`).toBe(false);
    }
  await page.mouse.wheel(0, 20000);
  // CLS — после прокрутки: ждём, пока отрисуется (два кадра), а не фиксированную паузу
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect.soft(await page.evaluate(() => (window as unknown as { __cls: number }).__cls), `${url}: CLS`).toBeLessThanOrEqual(0.01);
}

// Заголовки тестов не зависят от сборки (ревью qa r2): эталон — «{ключ} · {момент}», прочие страницы — один тест на
// момент; URL — в тексте ошибки. Иначе запись known.json на сборке другой зоны становится сиротой (orphanKnown)
test.describe('[fuse] даты в будущем не прошли', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'chromium-1440', 'один проект'));
  for (const { url, etalon } of pages.filter((x) => x.etalon))
    for (const m of MOMENTS)
      test(`${etalon!.key} · ${m.name}`, async ({ page }) => {
        const why = requireEtalon(etalon, url, DATED, 'дат data-before/data-after/data-end');
        test.skip(!!why, why ?? '');
        await prepare(page, m.at);
        await checkFuse(page, url, m.at);
      });
  const others = pages.filter((x) => !x.etalon).map((x) => x.url);
  for (const m of MOMENTS)
    test(`прочие страницы с датами (до 6) · ${m.name}`, async ({ page }) => {
      test.skip(!others.length, 'в сборке нет других страниц с data-before/data-after/data-end');
      test.slow(); // до 6 страниц в одном тесте
      await prepare(page, m.at);
      for (const url of others) await checkFuse(page, url, m.at);
    });
});
