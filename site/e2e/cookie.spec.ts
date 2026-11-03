// axe в состоянии «cookie» (SPEC §6.2): строка согласия есть только в сборке с PUBLIC_YM_ID (`dist-ym`), поэтому спек
// идёт шагом 8 verify (`consent`, QA_YM=1) рядом с e2e/legal/consent.spec.ts; в обычном прогоне — пропуск по сборке.
// 390 и 1440: строка видна, её фокус и кнопки — 0 нарушений; эталоны — сданные (pending — предупреждением, D112).
import { axe, verdict } from './axe.ts';
import { expect, test } from './fixtures.ts';
import { TEMPLATES, only, requirePage } from './helpers.ts';

const YM = process.env.QA_YM === '1';
/** Эталоны каркаса core (есть в каждой сборке) и главная */
const KEYS = ['T29e', 'T27:karta-sayta', 'T01'];

test.beforeEach(async ({ page }, info) => {
  only(info, 'chromium-412', 'chromium-1440');
  test.skip(!YM, 'cookie — только по сборке dist-ym (verify шаг 8, QA_YM=1)');
  if (info.project.name === 'chromium-412') await page.setViewportSize({ width: 390, height: 844 });
});

for (const key of KEYS)
  test(`axe состояние «cookie» (${key})`, async ({ page }, info) => {
    const e = TEMPLATES.find((x) => x.key === key)!;
    await requirePage(page, e.url);
    await page.goto(e.url);
    const bar = page.locator('.cookie');
    await expect(bar, 'строка согласия при первом визите (D42)').toBeVisible({ timeout: 10_000 });
    verdict(info, e, await axe(page, '.cookie'));
  });
