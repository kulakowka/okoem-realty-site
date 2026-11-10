// Цена в клоне <template> (D89 п. 6, 70 §70.3.6): lint-ads по dist не видит очереди у клона (её ставит JS при наполнении)
// и даёт △ — здесь проверка после рендера: каждая живая [data-price] / [data-count] — с data-queue (у себя или карточки)
// и под видимой Dz этих очередей в своей секции. Страницы — сравнение и избранное с фикстурами cmp-2 и fav-2 (эталоны
// T29) и выдача с фильтром по ЖК (T15q: все клоны после фильтра — карточки tpl-lot-tile и сводка tpl-flt-sum, ревью
// r1·10.11 и r2·10.11; список — E2E_CLONES lint-ads, цена в прочем <template> там — ✗ на интеграции); сданный без страницы — ✗.
// Один проект — chromium-1440.
import { expect, test } from '../fixtures.ts';
import { etalons, requireEtalon } from './legal-ctx.ts';

const ALL = 'main [data-price], main [data-count]';
/**
 * Страницы клонов: сравнение и избранное — всё в <main>; выдача T15q — только клоны (не SSR): карточки tpl-lot-tile,
 * сводка tpl-flt-sum (lint-ads E2E_CLONES); ZhkCard и сводки там SSR — их проверяет lint-ads (и заглушки D125 — △ там же)
 */
const CASES = [
  { key: 'T29:sravnenie', fixture: 'cmp-2', clonesOnly: false },
  { key: 'T29:izbrannoe', fixture: 'fav-2', clonesOnly: false },
  { key: 'T15q', fixture: null, clonesOnly: true },
] as const;

/**
 * Узлы SSR: отмечаем, когда разбор кончился (readyState «interactive») — до отложенных и module-скриптов, то есть до
 * первого клона <template>
 */
function markSsr() {
  document.addEventListener('readystatechange', () => {
    if (document.readyState !== 'interactive') return;
    (window as unknown as { __ssr: WeakSet<Element> }).__ssr = new WeakSet(document.querySelectorAll('[data-price], [data-count]'));
  });
}

/** Нарушения в живом DOM: цена без очереди; нет видимой Dz с её очередями в ближайшей section/dialog (или на странице) */
function audit([sel, clonesOnly]: [string, boolean]) {
  const out: string[] = [];
  const ssr = (window as unknown as { __ssr?: WeakSet<Element> }).__ssr;
  const shown = (el: Element) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const list = (el: Element | null, a: string) => (el?.getAttribute(a) ?? '').split(/\s+/).filter(Boolean);
  if (clonesOnly && !ssr) return ['нет отметки SSR (readystatechange не дошёл до init-скрипта)'];
  for (const el of document.querySelectorAll(sel)) {
    if (el.closest('template') || !shown(el) || (clonesOnly && ssr!.has(el))) continue;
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
        // страница сборки — путь без query (T15q — /kvartiry/?zhk=tz&rooms=2: клоны строит фильтр)
        const why = requireEtalon(etalon, etalon!.url.split('?')[0]!, (h) => /<template\b/.test(h), '<template> карточек');
        test.skip(!!why, why ?? '');
        await page.addInitScript(markSsr);
        await page.goto(etalon!.url, { waitUntil: 'load' });
        await expect(
          page.locator('main [data-lot]').first(),
          `${etalon!.url}: карточки${c.fixture ? ` из ${c.fixture}` : ' выдачи'}`,
        ).toBeVisible();
        expect(await page.evaluate(audit, [ALL, c.clonesOnly] as [string, boolean]), `${etalon!.url}: клоны`).toEqual([]);
      });
    });
  }
});
