// [installment] (70 §70.5, D11, D50, D104): блок рассрочки — лицо, взнос, график, срок, разница с ценой, пример, дата;
// одна .ad-head и одна .ad-body; эскроу; без order, grid-area, *-reverse. Эталоны (T07 sale, T08 tz-k4, T18 rassrochka) —
// без лимита: сданный без блока — ✗, pending — skip; прочие страницы с блоком — до 6; блок в заглушке чужой зоны (D125) —
// skip до интеграции. Один проект — chromium-1440, 360 и 1440.
import { expect, test } from '../fixtures.ts';
import { etalons, isAd, pagesFor, requireEtalon, stubAt } from './legal-ctx.ts';

const HAS = (h: string) => /data-ad="installment"/.test(h);
const pages = pagesFor(HAS, etalons(['T07:sale', 'T08:free', 'T18:rassrochka']));

test.describe('[installment] рассрочка застройщика', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'chromium-1440', 'ширины перебираются в одном проекте'));

  for (const { url, etalon } of pages)
    test(`${etalon ? `${etalon.key} ` : ''}${url}`, async ({ page }) => {
      // блок в заглушке <Raschet> buy (D125) — skip до интеграции: зона-сдатчик его не исправит
      const why = requireEtalon(etalon, url, HAS, '[data-ad="installment"]') ?? stubAt(url, isAd('installment'));
      test.skip(!!why, why ?? '');
      for (const w of [360, 1440]) {
        await page.setViewportSize({ width: w, height: 900 });
        await page.goto(url, { waitUntil: 'load' });
        const at = `${url} @${w}`;
        const secs = await page.locator('[data-ad="installment"]').all();
        expect(secs.length, `${at}: блок рассрочки`).toBeGreaterThan(0);
        for (const sec of secs) {
          const parts = await sec.evaluate((el) => ({
            head: [...el.querySelectorAll('.ad-head')].filter((x) => !x.closest('template')).map((x) => x.textContent ?? ''),
            body: [...el.querySelectorAll('.ad-body')].filter((x) => !x.closest('template')).map((x) => x.textContent ?? ''),
            all: el.textContent ?? '',
            banned: [el, ...el.querySelectorAll('*')].some((x) => {
              const s = getComputedStyle(x);
              return s.order !== '0' || /reverse/.test(s.flexDirection) || s.gridRowStart !== 'auto';
            }),
          }));
          // как normalize lint-ads: U+2011 — дефис, U+2060/U+00AD — прочь, пробелы типографа — пробел
          const flat = (s: string) =>
            s
              .replace(/\u2011/g, '-')
              .replace(/[\u2060\u00ad]/g, '')
              .replace(/[\s\u00a0\u202f]+/g, ' ');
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
