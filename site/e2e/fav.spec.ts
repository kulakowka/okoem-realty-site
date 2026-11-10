// Избранное и сравнение (SPEC §6.7, 20 §20.21, 80 §80.12, 40 §40.7): ♡ ⇄ на карточке → `fav.v1`/`cmp.v1` →
// `/izbrannoe/`, `/sravnenie/`; состояние кнопок переживает reload; фикстура `cmp-2` — два лота на `/sravnenie/`.
import type { Page } from '@playwright/test';
import { expect, FIXTURE_LOTS, test } from './fixtures.ts';
import { need, only, readLocal, requirePage, visit } from './helpers.ts';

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
  test(`${act === 'fav' ? '♡' : '⇄'} на карточке → ${key} → ${page2}`, async ({ page }) => {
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

test('⇄ повторный клик снимает отметку', async ({ page }) => {
  await visit(page, 'T15');
  const { btn } = await firstAct(page, 'cmp');
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => readLocal<Stored>(page, 'cmp.v1')).toMatchObject({ v: 1, items: [] });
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
