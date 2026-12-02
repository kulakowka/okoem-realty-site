// Предохранитель дат (D83, 70 §70.6.4, 60 §60.8 п. 6): `Date` = старт продаж vl-1 + 1 с, эпоха + 20 дней и конец самой
// ранней акции + 1 с на T01, T03 `vl`, T07 `presale`, T19, T20 (и прочих страницах с data-before/data-after/data-end) —
// прошедших дат «в будущем» нет: [data-before="d"] при d ≤ сегодня (МСК) скрыт, [data-after="d"] — показан (узел с
// атрибутом hidden — состояние владельца, не предохранитель: не считается); истёкшие [data-end] скрыты (кроме T20),
// html несёт started-/ended-; CLS ≤ 0,01. До даты — наоборот. Эталоны T01, T03 vl,
// T07 presale, T19, T20 — все, через requireEtalon (сданный без страницы или без дат — ✗, pending — skip); прочие
// страницы с датами — до 6, одним тестом на момент (заголовки не зависят от сборки). Один проект — chromium-1440.
// Стадия (ревью core r1 spec, D138): в момент «старт + 1 с» строка «Старт продаж · {dayMonth(d)}» прошедшего старта
// (d из salesStarts()) — только внутри [data-before] с датой ≤ сегодня (подвал, #menu, карта сайта, мега-меню в <template>),
// а html[data-start] ⊇ salesStarts() на каждой проверяемой странице и на T02, T29 карты сайта.
import { expect, test } from '../fixtures.ts';
import type { Page } from '@playwright/test';
import { getCatalog } from '../../src/lib/catalog/load.ts';
import { publishedOffers, zhkView } from '../../src/lib/catalog/indexes.ts';
import { dayMonth } from '../../src/lib/format.ts';
import { epochOf } from '../../scripts/seo-assert.mjs';
import { etalons, htmlOf, onlyIn, pagesFor, requireEtalon } from './legal-ctx.ts';

const EPOCH = epochOf(); // одна эпоха гейтов: LEGEND_EPOCH → seo/epoch.lock → 2026-11-01
const cat = getCatalog();
const salesStart = cat.phases.find((p) => p.saleState === 'presale')?.salesStart ?? null;
/** Витрина ЖК; у ЖК без витрины (только concept) — null */
function viewOf(id: (typeof cat.projects)[number]['id']) {
  try {
    return zhkView(id, cat);
  } catch {
    return null;
  }
}
/** Старты ЖК в presale — как salesStarts() (components/zhk/data.ts): дата стадии ЖК, а не каждой очереди */
const STARTS = [
  ...new Set(
    cat.projects.flatMap((p) => {
      const z = viewOf(p.id);
      return z?.saleState === 'presale' && z.salesStart ? [z.salesStart] : [];
    }),
  ),
].sort();
/** Строка стадии ЖК до старта (zhkStage() data) */
const stageText = (d: string) => `Старт продаж · ${dayMonth(d)}`.replace(/\s+/g, ' ');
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
const MOMENTS: { name: string; at: string; stage?: boolean }[] = [
  { name: `эпоха ${EPOCH}`, at: `${EPOCH}T12:00:00+03:00` },
  ...(salesStart ? [{ name: `старт продаж ${salesStart} + 1 с`, at: `${salesStart}T00:00:01+03:00`, stage: true }] : []),
  { name: `эпоха + 20 дней (${addDays(EPOCH, 20)})`, at: `${addDays(EPOCH, 20)}T12:00:00+03:00` },
  ...(firstEnd ? [{ name: `конец акции ${firstEnd} + 1 с`, at: `${addDays(firstEnd, 1)}T00:00:00+03:00` }] : []),
];
const stageArgs = (today: string) => {
  const past = STARTS.filter((d) => d <= today);
  return { today, starts: STARTS, texts: [...new Set(past.map(stageText))] };
};
const DATED = (h: string) => /data-(?:before|after|end)="/.test(h);
const pages = pagesFor(DATED, etalons(['T01', 'T03:vl', 'T07:presale', 'T19', 'T20']), 6);

/**
 * Состояние предохранителя на странице для «сегодня» (МСК). Узел со своим атрибутом `hidden` не считается (интеграция
 * r2): предохранитель прячет версии только CSS `display: none` по классам html (postbuild, L0), атрибут `hidden` — состояние
 * владельца (`div.lead__ctx[data-after][hidden]` convert — источник подписи, видна только в контексте формы). Его дата
 * всё равно проверена: она в html[data-start|data-end] (budget [fuse]), а классы started-/ended- — ниже
 */
function fuse(today: string) {
  const shown = (el: Element) => getComputedStyle(el).display !== 'none';
  const list = (el: Element, a: string) => (el.getAttribute(a) ?? '').split(/\s+/).filter(Boolean);
  const bad: string[] = [];
  const cls = document.documentElement.classList;
  for (const el of document.querySelectorAll('[data-before]:not([hidden])')) {
    if (el.closest('template')) continue;
    const d = list(el, 'data-before')[0]!;
    if (d <= today && shown(el)) bad.push(`[data-before="${d}"] виден после даты: «${(el.textContent ?? '').trim().slice(0, 50)}»`);
    if (d > today && !shown(el)) bad.push(`[data-before="${d}"] скрыт до даты`);
  }
  for (const el of document.querySelectorAll('[data-after]:not([hidden])')) {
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

/**
 * Стадия прошедшего старта: «Старт продаж · {d}» (d ≤ сегодня) — только внутри [data-before] с датой ≤ сегодня; ищется
 * и в <template> (мега-меню D130 клонируется при открытии). Элемент — самый глубокий, чей текст содержит строку (дата
 * может стоять в своём <span>). html[data-start] ⊇ starts (D138)
 */
function stageLeft(a: { today: string; starts: string[]; texts: string[] }) {
  const norm = (s: string | null) => (s ?? '').replace(/\s+/g, ' ').trim();
  const bad: string[] = [];
  const roots: ParentNode[] = [document.body];
  for (let i = 0; i < roots.length; i++) for (const t of roots[i]!.querySelectorAll('template')) roots.push(t.content);
  roots.forEach((root, i) => {
    for (const el of root.querySelectorAll('*')) {
      if (/^(?:SCRIPT|STYLE|TEMPLATE)$/.test(el.tagName)) continue;
      const own = norm(el.textContent);
      for (const text of a.texts) {
        if (!own.includes(text) || [...el.children].some((c) => norm(c.textContent).includes(text))) continue;
        const hold = el.closest('[data-before]');
        const d = (hold?.getAttribute('data-before') ?? '').split(/\s+/)[0] ?? '';
        if (!hold || !d || d > a.today) {
          const cls = typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/).join('.')}` : '';
          bad.push(`«${text}» без [data-before] ≤ ${a.today}${i ? ' (в <template>)' : ''}: ${el.tagName.toLowerCase()}${cls}`);
        }
      }
    }
  });
  const start = (document.documentElement.dataset.start ?? '').split(/\s+/).filter(Boolean);
  for (const d of a.starts) if (!start.includes(d)) bad.push(`html[data-start] без ${d} (salesStarts(), D138)`);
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
async function checkFuse(page: Page, url: string, at: string, stage = false) {
  await page.goto(url, { waitUntil: 'load' });
  const today = new Date(Date.parse(at) + 3 * 3600e3).toISOString().slice(0, 10);
  const ended = url.startsWith('/akcii/') && url !== '/akcii/';
  expect.soft(await page.evaluate(fuse, today), `${url} @ ${today}`).toEqual([]);
  if (stage) expect.soft(await page.evaluate(stageLeft, stageArgs(today)), `${url}: стадия @ ${today}`).toEqual([]);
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
  test.beforeEach(({}, info) => onlyIn(info, 'chromium-1440'));
  for (const { url, etalon } of pages.filter((x) => x.etalon))
    for (const m of MOMENTS)
      test(`${etalon!.key} · ${m.name}`, async ({ page }) => {
        const why = requireEtalon(etalon, url, DATED, 'дат data-before/data-after/data-end');
        test.skip(!!why, why ?? '');
        await prepare(page, m.at);
        await checkFuse(page, url, m.at, m.stage);
      });
  const others = pages.filter((x) => !x.etalon).map((x) => x.url);
  for (const m of MOMENTS)
    test(`прочие страницы с датами (до 6) · ${m.name}`, async ({ page }) => {
      test.skip(!others.length, 'в сборке нет других страниц с data-before/data-after/data-end');
      test.slow(); // до 6 страниц в одном тесте
      await prepare(page, m.at);
      for (const url of others) await checkFuse(page, url, m.at, m.stage);
    });
  // строки стадии без атрибутов дат (ревью core r1 spec): T02 — карточки и «Сравнение», T29 карта сайта — .site-map__note
  const stagePages = ['/zhk/', '/karta-sayta/'].filter((u) => !pages.some((x) => x.url === u) && htmlOf(u));
  const startMoment = MOMENTS.find((m) => m.stage);
  test(`стадия «Старт продаж» — T02, карта сайта · ${startMoment?.name ?? 'нет presale'}`, async ({ page }) => {
    test.skip(!startMoment || !STARTS.length, 'нет ЖК в presale — стадии «Старт продаж» нет');
    test.skip(!stagePages.length, 'в сборке нет /zhk/ и /karta-sayta/');
    await prepare(page, startMoment!.at);
    for (const url of stagePages) await checkFuse(page, url, startMoment!.at, true);
  });
});
