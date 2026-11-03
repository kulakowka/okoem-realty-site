// [installment] (70 §70.5, D11, D50, D104): блок рассрочки — лицо, взнос, график, срок, разница с ценой, пример, дата;
// одна .ad-head и одна .ad-body; эскроу; без order, grid-area, *-reverse. Один проект — chromium-1440, ширины 360 и 1440.
import { expect, test } from '@playwright/test';
import { pagesWith } from './legal-ctx.ts';

const pages = pagesWith((h) => /data-ad="installment"/.test(h));

test.describe('[installment] рассрочка застройщика', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'chromium-1440', 'ширины перебираются в одном проекте'));
  test.skip(!pages.length, 'в сборке нет страниц с [data-ad="installment"] (T07, T08, T18 ещё не сданы)');

  for (const url of pages)
    test(`${url}`, async ({ page }) => {
      for (const w of [360, 1440]) {
        await page.setViewportSize({ width: w, height: 900 });
        await page.goto(url, { waitUntil: 'load' });
        const at = `${url} @${w}`;
        for (const sec of await page.locator('[data-ad="installment"]').all()) {
          const parts = await sec.evaluate((el) => ({
            head: [...el.querySelectorAll('.ad-head')].filter((x) => !x.closest('template')).map((x) => x.textContent ?? ''),
            body: [...el.querySelectorAll('.ad-body')].filter((x) => !x.closest('template')).map((x) => x.textContent ?? ''),
            all: el.textContent ?? '',
            banned: [el, ...el.querySelectorAll('*')].some((x) => {
              const s = getComputedStyle(x);
              return s.order !== '0' || /reverse/.test(s.flexDirection) || s.gridRowStart !== 'auto';
            }),
          }));
          const flat = (s: string) => s.replace(/\s+/g, ' ');
          expect.soft(parts.head.length, `${at}: .ad-head`).toBe(1);
          expect.soft(parts.body.length, `${at}: .ad-body`).toBe(1);
          expect
            .soft(flat(parts.head[0] ?? ''), `${at}: лицо — застройщик, не банк`)
            .toMatch(/Рассрочку предоставляет .+ — застройщик, а не банк\./u);
          expect.soft(flat(parts.head[0] ?? ''), `${at}: одна цена (D11)`).toMatch(/Цена в рассрочку — как при 100 % оплате/u);
          expect.soft(flat(parts.body[0] ?? ''), `${at}: разница с ценой`).toMatch(/Разница с ценой при 100 % оплате — 0 ₽/u);
          expect.soft(flat(parts.body[0] ?? ''), `${at}: эскроу`).toMatch(/эскроу-сч[её]т/u);
          expect.soft(flat(parts.body[0] ?? ''), `${at}: не оферта и дата`).toMatch(/не является офертой\. Условия на \d/u);
          expect
            .soft(flat(parts.all), `${at}: пример со взносом и последним платежом`)
            .toMatch(/Пример: .+Первый взнос — \d.+последний — не позднее/u);
          expect.soft(parts.banned, `${at}: order, явная строка grid, *-reverse`).toBe(false);
        }
      }
    });
});
