// Подбор квартиры (SPEC §6.7, D91, 20 §20.8): фильтр → URL → reload; заход с `?`; любое закрытие шторки = «Показать»;
// ошибка JSON (route.abort) — строка статуса, SSR остаётся, «Повторить»; «Ещё 24» → лот → назад (позиция и число карточек).
// ≥ 64em: кнопка группы полосы — поповер `#filters` в окне без прыжка страницы, Esc — фокус на кнопку (ревью catalog r1).
// Смена пресета посадочной с переносом прочих фильтров; пустой фильтр — ослабления и сброс (20 §20.25 п. 8).
import { expect, test } from './fixtures.ts';
import type { Page } from '@playwright/test';
import { CATALOG_JSON, isOpen, listingReady, need, only, requirePage, run, settle, visit } from './helpers.ts';

test.beforeEach(({}, info) => only(info, 'chromium-412', 'chromium-1440', 'webkit-iphone'));

const ROOMS_2 = /[?&]rooms=2(?:&|$)/;
/** Строка «Найдено {n} …» над выдачей (20 §20.8.1) */
const found = (page: Page) => page.locator('main h2', { hasText: 'Найдено' }).first();
/** «Показать {n}» шторки — команда закрытия без aria-label (✕ — с подписью «Закрыть»; D91 п. 2) */
const SHOW = '#filters button[command="close"]:not([aria-label]), #filters button[type="submit"]:not(.vh)';
/** Карточки выдачи — по ссылке-растяжке заголовка (слот `href` lotSlots(), §7.3 Е) */
const cards = (page: Page) => page.locator('lot-filter a[data-slot="href"]');

test('фильтр → URL → reload: состояние из query', async ({ page }) => {
  await visit(page, 'T15');
  await run(page, 'show-n'); // шторка → «2-комн.» → «Показать»
  await expect(page).toHaveURL(ROOMS_2);
  await expect.poll(() => isOpen(page, 'filters')).toBe(false);
  const text = (await found(page).textContent())?.replace(/\s+/g, ' ').trim();
  expect(text).toMatch(/Найдено \d/);
  await page.reload();
  await listingReady(page);
  await expect(page).toHaveURL(ROOMS_2);
  await expect(found(page)).toHaveText(text!, { useInnerText: true });
  await run(page, 'filter-open');
  await expect(page.locator('#filters [name^="rooms"][value="2"]')).toBeChecked();
});

test('заход с ? (T15q): выдача по query, html.q снят', async ({ page }) => {
  await visit(page, 'T15q');
  await listingReady(page);
  await expect(page.locator('html')).not.toHaveClass(/(?:^|\s)q(?:\s|$)/);
  const hrefs = await cards(page).evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).pathname));
  expect(hrefs.length, 'карточки выдачи').toBeGreaterThan(0);
  for (const h of hrefs) expect(h, 'zhk=tz').toMatch(/^\/zhk\/tihiy-zaton\//);
});

for (const how of ['Esc', '✕', 'назад'] as const)
  test(`закрытие шторки (${how}) = «Показать» (D91 п. 2)`, async ({ page }) => {
    await visit(page, 'T15');
    await run(page, 'chip-2k');
    if (how === 'Esc') await page.keyboard.press('Escape');
    else if (how === '✕') await (await need(page, '#filters button[command="close"][aria-label]')).click();
    else await page.goBack();
    await expect.poll(() => isOpen(page, 'filters')).toBe(false);
    await expect(page).toHaveURL(ROOMS_2);
    await expect(page).toHaveURL(/\/kvartiry\//);
  });

test.describe('ошибка JSON', () => {
  test.use({ allowErrors: [CATALOG_JSON] });
  test('route.abort: строка статуса и «Повторить», SSR-выдача остаётся (D91 п. 3)', async ({ page }) => {
    await page.route(CATALOG_JSON, (r) => r.abort('failed'));
    await visit(page, 'T15');
    const ssr = await cards(page).count();
    expect(ssr, 'SSR-карточки').toBeGreaterThan(0);
    await run(page, 'filter-open'); // первый ввод будит движок → JSON
    // строка статуса — над выдачей и копией в открытой шторке (20 §20.8.4): видимая, а не строгий единственный узел
    const status = (text: string | RegExp) => page.locator('main').getByText(text).filter({ visible: true }).first();
    const warn = status('Не получилось обновить список');
    await expect(warn).toBeVisible({ timeout: 12_000 });
    await expect(status(/Показаны квартиры на/)).toBeVisible();
    if (await isOpen(page, 'filters')) await page.keyboard.press('Escape');
    await expect(warn, 'над выдачей после закрытия шторки').toBeVisible();
    expect(await cards(page).count()).toBe(ssr);
    await page.unroute(CATALOG_JSON);
    await page.getByRole('button', { name: 'Повторить' }).first().click();
    await expect(warn).toBeHidden({ timeout: 12_000 });
    await listingReady(page);
  });
});

test('смена пресета посадочной (T16 «2-комн.» → «3-комн.»): уход со страницы, прочие фильтры — с собой (20 §20.8.3)', async ({ page }) => {
  const from = await requirePage(page, 'T16');
  await visit(page, 'T16');
  await run(page, 'filter-open');
  const chip = (name: string, value?: string, checked?: boolean) =>
    `#filters label:has([name^="${name}"]${value ? `[value="${value}"]` : ''}${checked === undefined ? '' : checked ? ':checked' : ':not(:checked)'})`;
  await expect(page.locator(chip('rooms', '2', true)), 'пресет показан выбранным').toBeAttached({ timeout: 10_000 });
  // фильтр не из пресета (ЖК): он и должен переехать на новую страницу
  const zhk = await need(page, chip('zhk', undefined, false), 'нет чипов ЖК в шторке');
  const zk = (await zhk.locator('[name^="zhk"]').getAttribute('value'))!;
  await zhk.click();
  await (await need(page, chip('rooms', '2', true))).click();
  await (await need(page, chip('rooms', '3', false), 'нет чипа «3-комн.»')).click();
  // «Показать {n}» (как сценарий show-n, но без его предусловий: шторка уже открыта)
  await (await need(page, SHOW)).click();
  await expect(page, 'ушли с посадочной «2-комн.»').not.toHaveURL(new RegExp(`${from.replace(/[/.]/g, '\\$&')}(?:\\?|$)`), {
    timeout: 10_000,
  });
  await expect(page).toHaveURL(new RegExp(`[?&]zhk=${zk}(?:&|$)`));
  await listingReady(page);
  await run(page, 'filter-open');
  await expect(page.locator(chip('zhk', zk, true)), 'перенесён фильтр ЖК').toBeAttached();
  await expect(page.locator(chip('rooms', '3', true)), 'новый пресет выбран').toBeAttached();
  await expect(page.locator(chip('rooms', '2', true)), 'старый пресет снят').toHaveCount(0);
});

test('пустой фильтр: «Таких квартир сейчас нет», ≤ 3 ослабления со счётчиком, [Сбросить фильтры], [Перезвоните мне], квиз (20 §20.8.4)', async ({
  page,
}) => {
  await requirePage(page, 'T15');
  await page.goto('/kvartiry/?price=-1'); // до 1 млн ₽ — квартир нет ни в одном ЖК
  await listingReady(page);
  const empty = page.locator('main').getByRole('heading', { name: 'Таких квартир сейчас нет' });
  await expect(empty).toBeVisible();
  const tips = page.locator('main li > button', { hasText: /^Убрать/ }).filter({ visible: true });
  const n = await tips.count();
  expect(n, 'ослаблений 1–3').toBeGreaterThan(0);
  expect(n).toBeLessThanOrEqual(3);
  for (const t of await tips.allTextContents()) expect(t.replace(/\s+/g, ' ').trim(), 'ослабление со счётчиком').toMatch(/→ \d+$/);
  expect(await cards(page).filter({ visible: true }).count(), 'карточек нет').toBe(0);
  // + [Перезвоните мне] (callback) и QuizCard → #quiz на T15 (ревью qa r3 P2-9)
  const main = page.locator('main');
  await expect(
    main
      .locator('[commandfor="lead"][value="callback"]')
      .filter({ hasText: /Перезвоните\s+мне/ })
      .filter({ visible: true })
      .first(),
    '[Перезвоните мне] — форма callback',
  ).toBeVisible();
  await expect(main.locator('[commandfor="quiz"]').filter({ visible: true }).first(), 'QuizCard → #quiz (T15)').toBeVisible();
  await page.locator('main').getByRole('button', { name: 'Сбросить фильтры' }).click();
  await expect(empty).toBeHidden();
  await expect.poll(() => cards(page).filter({ visible: true }).count()).toBeGreaterThan(0);
  await expect(page).not.toHaveURL(/[?&]price=/);
});

test('«Ещё 24» → лот → назад: число карточек и позиция', async ({ page }) => {
  await visit(page, 'T15');
  const before = await cards(page).count();
  await (await need(page, 'main button:has-text("Показать ещё")')).click();
  await expect.poll(() => cards(page).count()).toBeGreaterThan(before);
  const after = await cards(page).count();
  const link = cards(page).nth(Math.min(before + 2, after - 1));
  const href = (await link.getAttribute('href'))!;
  await requirePage(page, href);
  await link.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => scrollY);
  await link.click();
  await expect(page).toHaveURL(new RegExp(`${href.replace(/[/.]/g, '\\$&')}$`));
  await page.goBack();
  await expect(page).toHaveURL(/\/kvartiry\/$/);
  await expect.poll(() => cards(page).count(), { message: 'восстановлено «Показано k из n» (history.state)' }).toBe(after);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(y - 200);
  expect(await page.evaluate(() => scrollY)).toBeLessThan(y + 200);
});

test('≥ 64em: кнопка группы полосы — поповер в окне, страница не прыгает, Esc — фокус на кнопку', async ({ page }, info) => {
  // ревью catalog r1 design (повтор 10.11): клик при scrollY 0 уводил страницу на 876–934 px, поповер — над окном
  only(info, 'chromium-1440');
  await visit(page, 'T15');
  const btn = await need(page, 'main [commandfor="filters"][value]:not([value=""])', 'нет кнопки группы полосы фильтров');
  await page.evaluate(() => scrollTo(0, 0));
  await btn.click();
  await expect.poll(() => isOpen(page, 'filters')).toBe(true);
  await settle(page);
  const st = await page.evaluate(() => {
    const r = document.getElementById('filters')!.getBoundingClientRect();
    return { y: scrollY, top: Math.round(r.top), bottom: Math.round(r.bottom), h: innerHeight };
  });
  expect(st.y, 'страница не прокрутилась при открытии').toBeLessThanOrEqual(2);
  expect(st.top >= 0 && st.top < st.h && st.bottom > 0, `поповер в окне: top ${st.top}, bottom ${st.bottom}, окно ${st.h}`).toBe(true);
  await page.keyboard.press('Escape');
  await expect.poll(() => isOpen(page, 'filters')).toBe(false);
  await expect.poll(() => btn.evaluate((b) => b === document.activeElement), { message: 'Esc — фокус на кнопку группы' }).toBe(true);
});

// просьба catalog r3 (25.11, ревью design P1-3; WCAG 2.4.3, 2.4.11): поповер группы ≥ 64em с клавиатуры — Tab с последнего
// поля закрывает (= применён) и ведёт на следующую кнопку полосы, Shift+Tab с первого поля / <legend> — на кнопку группы
test('≥ 64em: поповер группы с клавиатуры — Tab с последнего поля → следующая кнопка, Shift+Tab → кнопка группы', async ({
  page,
}, info) => {
  only(info, 'chromium-1440');
  await visit(page, 'T15');
  const price = await need(page, 'main [commandfor="filters"][value="price"]', 'нет кнопки группы «Цена» в полосе');
  const next = page.locator('main [commandfor="filters"][value="area"]');
  const activeIs = (l: typeof price) => l.evaluate((b) => b === document.activeElement);
  await price.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => isOpen(page, 'filters')).toBe(true);
  // поля группы вставляет оболочка после открытия: Tab до выхода из поповера (≤ 8 полей)
  for (let i = 0; i < 8 && (await isOpen(page, 'filters')); i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(100);
  }
  await expect.poll(() => isOpen(page, 'filters'), { message: 'Tab с последнего поля — поповер закрыт' }).toBe(false);
  await expect.poll(() => activeIs(next), { message: 'фокус — на следующей кнопке полосы («Площадь»)' }).toBe(true);
  await price.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => isOpen(page, 'filters')).toBe(true);
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('#filters')), { message: 'фокус в поповере' }).toBe(true);
  await page.keyboard.press('Shift+Tab');
  await expect.poll(() => activeIs(price), { message: 'Shift+Tab с первого поля — на кнопку группы «Цена»' }).toBe(true);
  // просьба catalog 26.11 (`73f31f5`): фокус с клавиатуры дальше, на соседнюю кнопку полосы, закрывает (= применяет) поповер
  await expect.poll(() => isOpen(page, 'filters'), { message: 'на кнопке «Цена» поповер ещё открыт' }).toBe(true);
  await page.keyboard.press('Shift+Tab');
  const rooms = page.locator('main [commandfor="filters"][value="rooms"]');
  await expect.poll(() => activeIs(rooms), { message: 'Shift+Tab с «Цены» — на «Комнаты»' }).toBe(true);
  await expect.poll(() => isOpen(page, 'filters'), { message: 'фокус на соседней кнопке — поповер закрыт' }).toBe(false);
});

// просьба catalog r2 design (P1-1): 320–599, посадочная «с террасой» — бейджи карточки не наезжают на заголовок
test('320–599: бейджи карточки не пересекают заголовок (s-terrasoy)', async ({ page }, info) => {
  only(info, 'chromium-360', 'chromium-412');
  for (const url of ['/kvartiry/s-terrasoy/', '/zhk/tihiy-zaton/kvartiry/s-terrasoy/']) {
    await requirePage(page, url);
    await page.goto(url); // SSR-выдача — 24 карточки сразу (20 §20.8.4), JSON не нужен
    const hits = await page.locator('main .lot-card').evaluateAll((list) =>
      list.flatMap((card) => {
        const h = card.querySelector('.lot-card__h')?.getBoundingClientRect();
        if (!h || !h.width) return [];
        const over = [...card.querySelectorAll('.lot-card__badges > *')]
          .map((b) => b.getBoundingClientRect())
          .filter((b) => b.width && b.left < h.right && h.left < b.right && b.top < h.bottom && h.top < b.bottom);
        return over.length ? [card.querySelector('a[data-slot="href"]')?.getAttribute('href') ?? '?'] : [];
      }),
    );
    expect(hits, `${url}: бейдж поверх заголовка`).toEqual([]);
  }
});

// просьба catalog r2 design (P1-2): ≥ 64em выбор ЖК в поповере «Проект» не двигает полосу и чипы — второй клик по старым
// координатам попадает во 2-й ЖК (?zhk=oy,tz)
test('≥ 64em: выбор ЖК в поповере не сдвигает полосу и чипы', async ({ page }, info) => {
  only(info, 'chromium-1440');
  await visit(page, 'T15');
  const btn = await need(page, 'main [commandfor="filters"][value="zhk"]', 'нет кнопки группы «Проект» в полосе');
  const box0 = await btn.boundingBox();
  await btn.click();
  await expect.poll(() => isOpen(page, 'filters')).toBe(true);
  await settle(page);
  // форму шторки остров вставляет после открытия; чип — подпись с visually-hidden input: кликаем и меряем подпись
  // поповер группы «Проект» — только её чипы (D91 п. 4)
  const CHIP = '#filters label:has(input[type="checkbox"])';
  await page
    .locator(CHIP)
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 })
    .catch(() => {});
  const opts = page.locator(CHIP).filter({ visible: true });
  if ((await opts.count()) < 2) await need(page, `${CHIP} >> nth=1`, 'меньше двух ЖК в поповере');
  const second = await opts.nth(1).boundingBox();
  await opts.nth(0).click();
  await settle(page);
  expect(await btn.boundingBox(), 'кнопка группы на месте').toEqual(box0);
  expect(await opts.nth(1).boundingBox(), 'чип 2-го ЖК на месте').toEqual(second);
  await page.mouse.click(second!.x + second!.width / 2, second!.y + second!.height / 2);
  await expect(page).toHaveURL(/[?&]zhk=(?:oy,tz|[a-z]{2},[a-z]{2})(?:&|$)/, { timeout: 10_000 });
});
