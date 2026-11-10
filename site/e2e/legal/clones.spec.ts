// Цена в клоне <template> (D89 п. 6, 70 §70.3.6): lint-ads по dist не видит очереди у клона (её ставит JS при наполнении)
// и даёт △ — здесь проверка после рендера: каждая живая [data-price] / [data-count] — с data-queue (у себя или карточки)
// и под видимой Dz этих очередей в своей секции. Страницы — сравнение и избранное с фикстурами cmp-2 и fav-2 (эталоны
// T29, сданный без страницы — ✗). Один проект — chromium-1440.
import { expect, test } from '../fixtures.ts';
import { etalons, requireEtalon } from './legal-ctx.ts';

const CASES = [
  { key: 'T29:sravnenie', fixture: 'cmp-2' },
  { key: 'T29:izbrannoe', fixture: 'fav-2' },
] as const;

/** Нарушения в живом DOM: цена без очереди; нет видимой Dz с её очередями в ближайшей section/dialog (или на странице) */
function audit() {
  const out: string[] = [];
  const shown = (el: Element) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const list = (el: Element | null, a: string) => (el?.getAttribute(a) ?? '').split(/\s+/).filter(Boolean);
  for (const el of document.querySelectorAll('main [data-price], main [data-count]')) {
    if (el.closest('template') || !shown(el)) continue;
    const holder = el.closest('[data-queue]');
    const want = list(holder, 'data-queue');
    const what = `${el.hasAttribute('data-price') ? '[data-price]' : '[data-count]'} «${(el.textContent ?? '').trim().slice(0, 30)}»`;
    if (!want.length) {
      out.push(`${what} без data-queue после наполнения`);
      continue;
    }
    const scope = el.parentElement?.closest('section, dialog') ?? document.body;
    const ok = [...scope.querySelectorAll('[data-disclaimer="zhk"]')].some(
      (dz) => shown(dz) && !dz.closest('template') && want.every((q) => list(dz, 'data-queues').includes(q)),
    );
    if (!ok) out.push(`${what} (${want.join(' ')}): нет видимой Dz с этими очередями`);
  }
  return out;
}

test.describe('[legal-zhk] клоны <template> после наполнения', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'chromium-1440', 'один проект'));

  for (const c of CASES) {
    const etalon = etalons([c.key])[0];
    test.describe(`${c.key} ${etalon?.url ?? ''}`, () => {
      test.use({ fixture: c.fixture });
      test('цены клонов с очередью и Dz', async ({ page }) => {
        test.skip(!etalon, `в templates.json нет ${c.key}`);
        const why = requireEtalon(etalon, etalon!.url, (h) => /<template\b/.test(h), '<template> карточек');
        test.skip(!!why, why ?? '');
        await page.goto(etalon!.url, { waitUntil: 'load' });
        await expect(page.locator('main [data-lot]').first(), `${etalon!.url}: карточки из ${c.fixture}`).toBeVisible();
        expect(await page.evaluate(audit), `${etalon!.url}: клоны`).toEqual([]);
      });
    });
  }
});
