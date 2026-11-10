// Состояния разделов (20 §20.25 п. 10, 80 §80.12): нет хранилища (`localStorage`/`sessionStorage` бросают — Safari
// private, запрет cookie) → `<html data-store="0">`, счётчики ♡ ⇄ скрыты, страница работает; `soldout` — «Нет в продаже»
// без цены и в конце планировок, `sold` в шахматке — без ссылки; нет акций (часы после конца последней) — «Сейчас акций
// нет» и подписка. Консоль пустая — фикстура noConsole (fixtures.ts). Пустой фильтр и ошибка JSON — catalog.spec, без JS —
// nojs.spec, presale до и после старта — legal/dates (qa-gates).
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { plansOf } from '../src/lib/catalog/indexes.ts';
import type { ProjectId } from '../src/types/catalog.ts';
import { PROJECTS, exists, need, notDelivered, only, requirePage, visit, zoneDelivered } from './helpers.ts';

test.beforeEach(({}, info) => only(info, 'chromium-412', 'chromium-1440', 'webkit-iphone'));

/** Корпуса с проданными лотами (каталог `src/data/catalog/*.json`), больше проданных — раньше: URL шахматки корпуса */
function soldBuildings(): { id: string; n: number; url: string }[] {
  const out: { id: string; n: number; url: string }[] = [];
  for (const { id, slug } of PROJECTS) {
    const cat = JSON.parse(readFileSync(new URL(`../src/data/catalog/${id}.json`, import.meta.url), 'utf8')) as {
      lots: { buildingId: string; status: string }[];
    };
    const by = new Map<string, number>();
    for (const l of cat.lots) if (l.status === 'sold') by.set(l.buildingId, (by.get(l.buildingId) ?? 0) + 1);
    for (const [b, n] of by) out.push({ id: b, n, url: `/zhk/${slug}/shahmatka/${b.replace(/^[a-z]+-/, '')}/` });
  }
  return out.sort((a, b) => b.n - a.n);
}

/** Хранилища бросают при обращении — до первого скрипта страницы (init-скрипт без внешних ссылок) */
function noStorage() {
  for (const k of ['localStorage', 'sessionStorage'])
    Object.defineProperty(window, k, {
      configurable: true,
      get() {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      },
    });
}

/** Видимые счётчики ♡ ⇄ шапки и бара (класс core `.hdr__n--*`, `.bar__n--*`) */
const visibleCounters = (page: Page) =>
  page.evaluate(
    () =>
      [...document.querySelectorAll<HTMLElement>('[class*="__n--fav"], [class*="__n--cmp"]')].filter(
        (el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden',
      ).length,
  );

test.describe('нет хранилища (80 §80.12)', () => {
  test.beforeEach(({ page }) => page.addInitScript(noStorage));

  test('каркас (T29e): страница грузится без ошибок консоли, счётчиков ♡ ⇄ нет', async ({ page }) => {
    await visit(page, 'T29e');
    await expect(page.locator('h1')).toBeVisible();
    expect(await visibleCounters(page), 'счётчики ♡ ⇄ без хранилища').toBe(0);
  });

  test('T08: ♡ → data-store="0", счётчики скрыты, ♡ работает в памяти', async ({ page }) => {
    await visit(page, 'T08:free');
    const fav = await need(page, 'main [data-act="fav"]', 'нет кнопки ♡ на лоте');
    await fav.click();
    await expect(page.locator('html'), 'запись не удалась → data-store="0" (§7.3 Е)').toHaveAttribute('data-store', '0');
    expect(await visibleCounters(page), 'счётчики ♡ ⇄ скрыты').toBe(0);
    // «состояние в памяти» — lib/storage.ts convert (80 §80.12); до сдачи convert ♡ каркаса без памяти
    if (zoneDelivered('convert')) await expect(fav, '♡ нажат — состояние в памяти').toHaveAttribute('aria-pressed', 'true');
  });
});

// soldout из данных (ревью qa r3 P2-9, P2-15): ожидаемые карточки — plansOf() каталога (state = soldout), а не «что нашлось на
// странице»; T06 нет у ЖК с планировками — по сдаче шаблона (pending — skip, сдан — провал), а не молчаливый пропуск
test('soldout: «Нет в продаже» без цены и после всех планировок в продаже (20 §20.10, §7.3 Г PlanCard)', async ({ page }, info) => {
  only(info, 'chromium-1440');
  let soldout = 0;
  for (const { id, slug } of PROJECTS) {
    const plans = plansOf(id as ProjectId);
    if (!plans.length) continue; // T06 только у ЖК с планировками в продаже (routes.ts)
    const url = `/zhk/${slug}/planirovki/`;
    const want = plans.filter((v) => v.state === 'soldout').map((v) => `${url}${v.slug}/`);
    if (!(await exists(page, url))) notDelivered(url, `${url}: T06 нет в сборке, а планировок ${plans.length}`);
    await page.goto(url);
    // карточки планировок — по ссылке на T07 в заголовке; цена — [data-price] (§7.3 Е)
    const cards = await page.locator('main').evaluate((m, base) => {
      const links = [...m.querySelectorAll<HTMLAnchorElement>(`h2 a[href^="${base}"], h3 a[href^="${base}"]`)];
      return links.map((a) => {
        const card = a.closest('article, li') ?? a;
        return { href: a.pathname, sold: /Нет в продаже/.test(card.textContent ?? ''), price: !!card.querySelector('[data-price]') };
      });
    }, url);
    if (!cards.length) notDelivered(url, `${url}: нет карточек планировок`);
    const got = cards.filter((c) => c.sold).map((c) => c.href);
    if (got.sort().join() !== [...want].sort().join())
      notDelivered(url, `${url}: «Нет в продаже» у ${got.join(', ') || 'никого'}, по данным — ${want.join(', ') || 'никого'}`);
    soldout += got.length;
    expect(
      cards.filter((c) => c.sold && c.price).map((c) => c.href),
      `${url}: у «Нет в продаже» нет цены`,
    ).toEqual([]);
    const first = cards.findIndex((c) => c.sold);
    if (first >= 0)
      expect(
        cards
          .slice(first)
          .filter((c) => !c.sold)
          .map((c) => c.href),
        `${url}: soldout в конце списка`,
      ).toEqual([]);
  }
  info.annotations.push({ type: 'note', description: `soldout-карточек: ${soldout}` });
});

// sold в шахматке (20 §20.11): корпус с проданными — из данных, а не «первая шахматка» (ревью qa r3 P2-9: без проданных
// ячеек тест молча выходил)
test('sold: ячейка шахматки без ссылки и цены, статус подписью (20 §20.11)', async ({ page }, info) => {
  only(info, 'chromium-1440');
  const all = soldBuildings();
  if (!all.length) throw new Error('в каталоге нет проданных лотов — проверить sold нечем (данные детерминированы, D7)');
  // шахматка корпуса (T09k) или шахматка ЖК по умолчанию (T09) — та, что есть в сборке; у таунхаусов шахматки нет
  let b: (typeof all)[number] | undefined;
  let url = '';
  for (const x of all) for (const u of [x.url, x.url.replace(/k\d+\/$/, '')]) if (!url && (await exists(page, u))) ((b = x), (url = u));
  if (!b) notDelivered(all[0].url, `${all[0].url}: шахматки корпусов с проданными (${all.map((x) => x.id).join(', ')}) нет в сборке`);
  await visit(page, url);
  const sold = page.locator('main td.c--sold');
  if (!(await sold.count())) notDelivered(url, `${url}: по данным ${b.n} проданных в корпусе ${b.id}, ячеек td.c--sold нет`);
  expect(await sold.locator('a, [data-price]').count(), 'проданная ячейка — без ссылки и цены').toBe(0);
  await expect(sold.first()).toContainText(/продан/i);
});

// 20 §20.9 (T07, soldout): «Нет в продаже» + ◀ [Перезвоните мне] (callback), без <Raschet> и B04 «Отделка» (ревью qa r3 P2-9)
test('T07 soldout: «Нет в продаже», [Перезвоните мне] — callback, нет расчёта и «Отделки» (20 §20.9)', async ({ page }, info) => {
  only(info, 'chromium-1440');
  const p = PROJECTS.map((x) => ({ ...x, plan: plansOf(x.id as ProjectId).find((v) => v.state === 'soldout') })).find((x) => x.plan);
  if (!p?.plan) throw new Error('в каталоге нет soldout-планировок — проверить T07 soldout нечем (D7)');
  const url = `/zhk/${p.slug}/planirovki/${p.plan.slug}/`;
  await visit(page, url);
  const main = page.locator('main');
  if (!(await main.getByText(/Нет\s+в\s+продаже/).count())) notDelivered(url, `${url}: нет «Нет в продаже» у soldout-планировки`);
  const cb = main.locator('[commandfor="lead"][value="callback"]').filter({ hasText: /Перезвоните\s+мне/ });
  await expect(cb.first(), '◀ [Перезвоните мне] — форма callback').toBeVisible();
  expect(await main.locator('[commandfor="lead"][value^="viewing"]').count(), 'у soldout нет «Записаться на показ»').toBe(0);
  expect(await main.locator('#raschet, mortgage-calc, installment-calc, [data-ad="mortgage"]').count(), 'нет <Raschet>').toBe(0);
  expect(
    await main
      .locator('h2')
      .filter({ hasText: /^\s*Отделка/ })
      .count(),
    'нет B04 «Отделка»',
  ).toBe(0);
});

test('нет акций (T19): после конца последней — «Сейчас акций нет» и подписка, карточек нет (20 §20.16)', async ({ page }) => {
  const url = await requirePage(page, 'T19');
  await page.goto(url);
  const ends = await page.evaluate(() => (document.documentElement.dataset.end ?? '').split(' ').filter(Boolean).sort());
  if (!ends.length) notDelivered(url, 'T19: у <html> нет data-end акций (D83)');
  // день после последней даты конца (Москва): L0 ставит ended-{yyyymmdd}, карточки [data-before] скрыты
  await page.clock.setFixedTime(new Date(`${ends.at(-1)}T12:00:00+03:00`).getTime() + 86_400_000);
  await page.reload();
  const main = page.locator('main');
  await expect(main.getByText(/Сейчас\s+акций\s+нет/).first()).toBeVisible();
  await expect(
    main
      .locator('a[href="#zayavka"], [commandfor="lead"]')
      .filter({ hasText: /Подписаться/ })
      .first(),
  ).toBeVisible();
  expect(
    await main.locator('section[data-ad="offer"]').evaluateAll((els) => els.filter((e) => e.getClientRects().length).length),
    'карточки акций скрыты',
  ).toBe(0);
});
