// Состояния разделов (20 §20.25 п. 10, 80 §80.12): нет хранилища (`localStorage`/`sessionStorage` бросают — Safari
// private, запрет cookie) → `<html data-store="0">`, счётчики ♡ ⇄ скрыты, страница работает; `soldout` — «Нет в продаже»
// без цены и в конце планировок, `sold` в шахматке — без ссылки; нет акций (часы после конца последней) — «Сейчас акций
// нет» и подписка. Консоль пустая — фикстура noConsole (fixtures.ts). Пустой фильтр и ошибка JSON — catalog.spec, без JS —
// nojs.spec, presale до и после старта — legal/dates (qa-gates).
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { PROJECTS, exists, need, notDelivered, only, requirePage, visit, zoneDelivered } from './helpers.ts';

test.beforeEach(({}, info) => only(info, 'chromium-412', 'chromium-1440', 'webkit-iphone'));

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

test('soldout: «Нет в продаже» без цены и после всех планировок в продаже (20 §20.10, §7.3 Г PlanCard)', async ({ page }, info) => {
  only(info, 'chromium-1440');
  let soldout = 0;
  for (const { slug } of PROJECTS) {
    const url = `/zhk/${slug}/planirovki/`;
    if (!(await exists(page, url))) continue; // у ЖК без планировок в продаже T06 может не быть (routes.ts)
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
    const first = cards.findIndex((c) => c.sold);
    if (first < 0) continue;
    soldout += cards.filter((c) => c.sold).length;
    expect(
      cards.filter((c) => c.sold && c.price).map((c) => c.href),
      `${url}: у «Нет в продаже» нет цены`,
    ).toEqual([]);
    expect(
      cards
        .slice(first)
        .filter((c) => !c.sold)
        .map((c) => c.href),
      `${url}: soldout в конце списка`,
    ).toEqual([]);
  }
  info.annotations.push({ type: 'note', description: `soldout-карточек: ${soldout}` });
  // sold в шахматке (20 §20.11): ячейка без ссылки и цены, статус подписью
  await visit(page, 'T09');
  const sold = page.locator('main td.c--sold');
  if (!(await sold.count())) return;
  expect(await sold.locator('a, [data-price]').count(), 'проданная ячейка — без ссылки и цены').toBe(0);
  await expect(sold.first()).toContainText(/продан/i);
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
