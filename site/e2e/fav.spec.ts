// Избранное и сравнение (SPEC §6.7, 20 §20.21, 80 §80.12, 40 §40.7): ♡ ⇄ на карточке → `fav.v1`/`cmp.v1` →
// `/izbrannoe/`, `/sravnenie/`; состояние кнопок переживает reload; фикстура `cmp-2` — два лота на `/sravnenie/`.
import type { Page } from '@playwright/test';
import { expect, FIXTURE_LOTS, test } from './fixtures.ts';
import { awaitZone, need, only, readLocal, requirePage, visit } from './helpers.ts';

test.beforeEach(({}, info) => only(info, 'chromium-412', 'chromium-1440', 'webkit-iphone'));

interface Stored {
  v: number;
  items: { id: string; t: number; p?: number; l?: string }[];
}

/** Первая видимая кнопка ♡ или ⇄ карточки и её лот */
async function firstAct(page: Page, act: 'fav' | 'cmp') {
  const btn = await need(page, `main [data-act="${act}"]`);
  const id = (await btn.getAttribute('data-lot')) ?? (await btn.locator('xpath=ancestor::*[@data-lot][1]').getAttribute('data-lot'));
  expect(id, `у [data-act="${act}"] есть data-lot (свой или карточки)`).toBeTruthy();
  return { btn, id: id! };
}

for (const [act, key, page2] of [
  ['fav', 'fav.v1', '/izbrannoe/'],
  ['cmp', 'cmp.v1', '/sravnenie/'],
] as const)
  test(`${act === 'fav' ? '♡' : '⇄'} на карточке → ${key} → ${page2}`, async ({ page }, info) => {
    // < 37.5em карточка `row` — только ♡ (30 §30.9.2); ⇄ — с 600 и в избранном (интеграция r1); тест «только ♡» — ниже
    if (act === 'cmp') only(info, 'chromium-1440');
    await visit(page, 'T15');
    const { btn, id } = await firstAct(page, act);
    await expect(btn).toHaveAttribute('aria-pressed', 'false');
    await btn.click();
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    // формат 80 §80.12: fav.v1 — {id, t, p, l} (цена и подпись при добавлении), cmp.v1 — {id, t}; новые — первыми
    const item =
      act === 'fav'
        ? { id, t: expect.any(Number), p: expect.any(Number), l: expect.stringMatching(/^Кв\. \d+, корп\. /) }
        : { id, t: expect.any(Number) };
    await expect
      .poll(() => readLocal<Stored>(page, key), { message: `${key} = {v:1, items:[${act === 'fav' ? '{id, t, p, l}' : '{id, t}'}]}` })
      .toMatchObject({ v: 1, items: [item] });

    // reload: кнопка нажата из хранилища (без «pop» — 40 §40.7)
    await page.reload();
    const again = page.locator(`main [data-act="${act}"][data-lot="${id}"], main [data-lot="${id}"] [data-act="${act}"]`).first();
    await expect(again).toHaveAttribute('aria-pressed', 'true');
    await expect(again).not.toHaveClass(/\bis-pop\b/);

    await requirePage(page, page2);
    await page.goto(page2);
    await expect(page.locator(`main [data-lot="${id}"]`).first()).toBeVisible({ timeout: 10_000 });
  });

test('⇄ повторный клик снимает отметку', async ({ page }, info) => {
  only(info, 'chromium-1440'); // ⇄ на карточке — с 600 (30 §30.9.2)
  await visit(page, 'T15');
  const { btn } = await firstAct(page, 'cmp');
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => readLocal<Stored>(page, 'cmp.v1')).toMatchObject({ v: 1, items: [] });
});

test('< 600: карточка выдачи — только ♡, ⇄ нет (30 §30.9.2, `row`)', async ({ page }, info) => {
  only(info, 'chromium-412', 'webkit-iphone');
  await visit(page, 'T15');
  await need(page, 'main [data-act="fav"]');
  await expect(page.locator('main .lot-card [data-act="cmp"]').filter({ visible: true }), '⇄ на карточке < 600').toHaveCount(0);
});

test.describe('фикстура cmp-2', () => {
  test.use({ fixture: 'cmp-2' });
  test('/sravnenie/: два лота из cmp.v1', async ({ page }) => {
    await visit(page, 'T29:sravnenie');
    for (const id of FIXTURE_LOTS) await expect(page.locator(`main [data-lot="${id}"]`).first()).toBeAttached({ timeout: 10_000 });
    await expect(page.locator('main h1')).toBeVisible();
  });
});

test.describe('фикстура fav-2', () => {
  test.use({ fixture: 'fav-2' });
  test('/izbrannoe/: два лота из fav.v1, счётчик вкладки', async ({ page }) => {
    await visit(page, 'T29:izbrannoe');
    for (const id of FIXTURE_LOTS) await expect(page.locator(`main [data-lot="${id}"]`).first()).toBeAttached({ timeout: 10_000 });
    await expect(
      page
        .getByRole('main')
        .getByText(/Квартиры\s*2/)
        .first(),
    ).toBeVisible();
  });
});

// ревью core r2 spec P1-2 (просьба core): снимок ♡ с лота — цена лота и планировка из крошек (слаг T07), а не файл генплана
// корпуса (`fp = "genplan-tz-k1"` вёл строку T29 проданного лота на 404 вместо T07, 80 §80.12)
test('♡ на лоте T08: fav.v1 — цена лота, планировка {zhk}-{plan} из крошек (не генплан)', async ({ page }) => {
  await visit(page, 'T08:free');
  const { btn, id } = await firstAct(page, 'fav');
  // планировка — последняя ссылка `/planirovki/{slug}/` крошек (T07), а не «Планировки» подменю ЖК (T06; интеграция r1)
  const plan = await page
    .locator('nav.crumbs a[href*="/planirovki/"]')
    .last()
    .getAttribute('href')
    .catch(() => null);
  const price = await page
    .locator('main [data-price]')
    .filter({ hasText: /\d{3}\s*\d{3}/ })
    .first()
    .textContent();
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  type Snap = { v?: number; items?: { id: string; t?: number; p?: number; l?: string; fp?: string }[] };
  await expect.poll(() => readLocal<Snap>(page, 'fav.v1')).toBeTruthy();
  const snap = (await readLocal<Snap>(page, 'fav.v1'))!;
  // формат {v:1, items} пишет lib/storage.ts convert (80 §80.12; в actions.ts каркаса — метка заглушки convert): до сдачи convert ♡
  // каркаса пишет список id — skip по сдаче convert, после — провал
  if (!Array.isArray(snap.items)) awaitZone('convert', `fav.v1 = ${JSON.stringify(snap).slice(0, 60)} — не {v:1, items} (80 §80.12)`);
  const item = snap.items[0];
  expect(item.id).toBe(id);
  expect(item.p, `p — цена лота «${price?.trim()}»`).toBe(Number((price ?? '').replace(/\D/g, '')));
  // 80 §80.12: t — время добавления, l — подпись для проданного «Кв. N, корп. K · {ЖК}» (просьба core r2)
  expect(item.t, 't — время добавления (мс)').toBeGreaterThan(Date.UTC(2020, 0, 1));
  expect(item.l, 'l — «Кв. N, корп. K · ЖК …»').toMatch(/^(?:Кв\.|Таунхаус)\s+\S+,\s+корп\.\s+\S+\s+·\s+\S/);
  if (item.fp !== undefined) {
    // fp — вне формата 80 §80.12 ({id, t, p, l}), но раз пишется — планировка лота
    expect(item.fp, 'fp — не файл генплана или локации').not.toMatch(/^(?:genplan|lokaciya)-/);
    if (plan)
      expect(item.fp, `fp = {zhk}-{слаг T07 из крошек ${plan}}`).toBe(`${id.split('-')[0]}-${plan.split('/').filter(Boolean).at(-1)}`);
  }
});
