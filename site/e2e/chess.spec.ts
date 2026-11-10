// Шахматка T09 (SPEC §6.7, D91 п. 6–7, 20 §20.11, 30 §30.14.4, 40 §40.7.2): превью ячейки `#cell-preview` — только
// касание ((pointer: coarse): chromium-412, webkit-iphone) — немодальное, фокус на заголовок, Esc — на ячейку, повторный
// тап по той же ячейке — лот, по другой — новое содержимое превью; мышь и клавиатура (chromium-1440) — сразу на лот; фильтр `lot-filter[mode="chess"]` —
// `c--match`/`c--miss`; статус не только цветом — подпись и рисунок у каждого статуса; дубль-список `#spisok` — каждая
// свободная ячейка (§6.2). Без JS — e2e/nojs.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { LOT_LINK, isOpen, need, needAttached, only, requirePage, run, visit } from './helpers.ts';
import { scenario, warmUp } from './scenarios.ts';

const FREE = 'main td.c--free a';
const TOUCH = ['chromium-412', 'webkit-iphone'];

/** Остров шахматки определён (intent): иначе L1 отдаёт ранний клик по a[href] браузеру (просьба lot к core) */
const warm = (page: Page) => warmUp(page, scenario('chess-cell'));
const lotUrl = (href: string) => new RegExp(`${new URL(href, 'https://x').pathname.replace(/[/.]/g, '\\$&')}$`);

test.describe('касание — превью', () => {
  test.beforeEach(({}, info) => only(info, ...TOUCH));

  test('тап → превью: popover manual, фокус на заголовок, № и цена, «Открыть квартиру»; Esc — фокус на ячейку', async ({ page }) => {
    await visit(page, 'T09');
    await warm(page);
    const cell = await need(page, FREE);
    await cell.tap();
    await expect.poll(() => isOpen(page, 'cell-preview')).toBe(true);
    const pv = page.locator('#cell-preview');
    await expect(pv).toHaveAttribute('popover', 'manual');
    await expect
      .poll(() =>
        page.evaluate(() => !!document.activeElement?.closest('#cell-preview') && /^h[2-4]$/.test(document.activeElement.localName)),
      )
      .toBe(true);
    await expect(pv.getByText(/№\s*\d+/).first()).toBeVisible();
    await expect(pv.locator('[data-price]').first()).toBeVisible();
    await expect(pv.getByRole('link', { name: /Открыть квартиру/ })).toHaveAttribute('href', /\/(kvartira|taunhaus)\//);
    await page.keyboard.press('Escape');
    await expect.poll(() => isOpen(page, 'cell-preview')).toBe(false);
    await expect.poll(() => cell.evaluate((c) => c === document.activeElement), { message: 'фокус вернулся на ячейку' }).toBe(true);
  });

  test('превью немодальное: страница прокручивается, ✕ закрывает', async ({ page }) => {
    await visit(page, 'T09');
    await run(page, 'chess-cell');
    const y = await page.evaluate(() => scrollY);
    await page.evaluate(() => scrollBy(0, 300));
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(y);
    expect(await isOpen(page, 'cell-preview'), 'превью остаётся открытым при прокрутке').toBe(true);
    await page.locator('#cell-preview button[aria-label*="Закрыть"], #cell-preview button[popovertarget="cell-preview"]').first().tap();
    await expect.poll(() => isOpen(page, 'cell-preview')).toBe(false);
  });

  test('тап по другой ячейке — превью той же панелью с новым № (20 §20.11)', async ({ page }) => {
    await visit(page, 'T09');
    await warm(page);
    const cells = page.locator(FREE).filter({ visible: true });
    if ((await cells.count()) < 2) await need(page, `${FREE} >> nth=1`, 'меньше двух свободных ячеек');
    const num = () =>
      page
        .locator('#cell-preview')
        .getByText(/№\s*\d+/)
        .first()
        .textContent();
    await cells.nth(0).tap();
    await expect.poll(() => isOpen(page, 'cell-preview')).toBe(true);
    const first = await num();
    const second = cells.nth(1);
    await second.scrollIntoViewIfNeeded();
    await second.tap();
    await expect.poll(() => isOpen(page, 'cell-preview'), { message: 'превью не закрылось и не ушло на лот' }).toBe(true);
    await expect.poll(num, { message: 'новый № в превью' }).not.toBe(first);
    await expect(page, 'вторая ячейка с первого тапа — превью, а не лот').toHaveURL(/\/shahmatka\//);
  });

  test('повторный тап по той же ячейке → страница лота', async ({ page }) => {
    await visit(page, 'T09');
    await warm(page);
    const cell = await need(page, FREE);
    const href = (await cell.getAttribute('href'))!;
    await requirePage(page, href);
    await cell.tap();
    await expect.poll(() => isOpen(page, 'cell-preview')).toBe(true);
    await cell.tap();
    await expect(page).toHaveURL(lotUrl(href));
  });
});

test.describe('мышь и клавиатура — сразу на лот', () => {
  test.beforeEach(({}, info) => only(info, 'chromium-1440'));

  for (const how of ['Enter', 'клик'] as const)
    test(`${how} на ячейке → страница лота, без превью`, async ({ page }) => {
      await visit(page, 'T09');
      await warm(page);
      const cell = await need(page, FREE);
      const href = (await cell.getAttribute('href'))!;
      await requirePage(page, href);
      if (how === 'Enter') {
        await cell.focus();
        await page.keyboard.press('Enter');
      } else await cell.click();
      await expect(page).toHaveURL(lotUrl(href));
    });
});

test.describe('фильтр и дубль-список', () => {
  test.beforeEach(({}, info) => only(info, 'chromium-412', 'chromium-1440', 'webkit-iphone'));

  test('фильтр шахматки «2-комн.»: совпавшие и прочие ячейки, статус не только цветом', async ({ page }) => {
    await visit(page, 'T09');
    await run(page, 'chess-filter');
    expect(await page.locator('main td.c--match').count()).toBeGreaterThan(0);
    expect(await page.locator('main td.c--miss').count()).toBeGreaterThan(0);
    // §6.2: статус лота — не только цветом, ячейки без opacity
    const bad = await page
      .locator('main td[class*="c--"]')
      .evaluateAll((tds) => tds.filter((td) => Number(getComputedStyle(td).opacity) < 1).map((td) => td.className));
    expect(bad, 'ячейки без opacity (§6.2)').toEqual([]);
  });

  test('дубль-список #spisok: каждая свободная ячейка — ссылкой в списке (§6.2, 20 §20.11 п. 5)', async ({ page }) => {
    await visit(page, 'T09');
    const list = await needAttached(page, '#spisok', 'нет дубль-списка'); // может быть свёрнут
    const inList = new Set(await list.locator(LOT_LINK).evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).pathname)));
    expect(inList.size, 'ссылки на лоты в #spisok').toBeGreaterThan(0);
    // «Свободные квартиры корпуса» — список свободных: у каждой ячейки c--free есть HTML-двойник (как у генплана)
    const cells = await page.locator(FREE).evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).pathname));
    expect(cells.length, 'свободные ячейки').toBeGreaterThan(0);
    expect(
      cells.filter((h) => !inList.has(h)),
      'свободные ячейки без строки в #spisok',
    ).toEqual([]);
  });

  test('статус ячейки — не только цветом: подпись статуса у каждой и свой рисунок у каждого статуса (§6.2, 30 §30.3.3)', async ({
    page,
  }) => {
    await visit(page, 'T09');
    await need(page, 'main td[class*="c--"]', 'нет ячеек шахматки');
    const cells = await page.locator('main td[class*="c--"]').evaluateAll((tds) =>
      tds.flatMap((td) => {
        const st = /\bc--(free|reserved|sold|closed)\b/.exec(td.className)?.[1];
        if (!st) return [];
        // подпись: текст ячейки (с .vh), aria-label или title ячейки и ссылки
        const a = td.querySelector('a');
        const label = [
          td.textContent,
          td.getAttribute('aria-label'),
          td.getAttribute('title'),
          a?.getAttribute('aria-label'),
          a?.getAttribute('title'),
        ]
          .filter(Boolean)
          .join(' ')
          .replace(/\s+/g, ' ');
        // рисунок без цвета: видимый текст, стиль рамки, псевдоэлементы с картинкой или рамкой (штриховка, замок, крест)
        const pseudo = (el: Element | null, p: string) => {
          if (!el) return '';
          const cs = getComputedStyle(el, p);
          if (cs.content === 'none' || cs.content === 'normal') return '';
          return `${p}${cs.backgroundImage !== 'none' ? '+img' : ''}${cs.borderTopStyle !== 'none' ? '+border' : ''}`;
        };
        const vis = [...td.querySelectorAll('*'), td].some(
          (el) => !el.closest('.vh') && [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim()),
        );
        const cs = getComputedStyle(td);
        const sig = [
          cs.borderTopStyle,
          cs.backgroundImage !== 'none' ? 'img' : '',
          vis ? 'text' : '',
          pseudo(td, '::before'),
          pseudo(td, '::after'),
          pseudo(a, '::before'),
          pseudo(a, '::after'),
        ].join('|');
        return [{ st, label, sig, html: td.outerHTML.slice(0, 80) }];
      }),
    );
    const WORD: Record<string, RegExp> = { free: /свободн/i, reserved: /брон/i, sold: /продан/i, closed: /не в продаже|закрыт/i };
    expect(
      cells.filter((c) => !WORD[c.st].test(c.label)).map((c) => `${c.st}: ${c.html}`),
      'ячейки без подписи статуса (текст, .vh, aria-label)',
    ).toEqual([]);
    // у разных статусов не совпадает ни один рисунок: различие не держится на одном цвете
    const by = new Map<string, Set<string>>();
    for (const c of cells) by.set(c.st, (by.get(c.st) ?? new Set()).add(c.sig));
    const clash: string[] = [];
    const sts = [...by.keys()];
    for (const [i, a] of sts.entries())
      for (const b of sts.slice(i + 1)) for (const sig of by.get(a)!) if (by.get(b)!.has(sig)) clash.push(`${a} = ${b}: ${sig}`);
    expect(clash, 'статусы различаются только цветом').toEqual([]);
  });
});
