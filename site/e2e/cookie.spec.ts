// axe в состоянии «cookie» (SPEC §6.2): строка согласия есть только в сборке с PUBLIC_YM_ID (`dist-ym`), поэтому спек
// идёт шагом 8 verify (`consent`, QA_YM=1) рядом с e2e/legal/consent.spec.ts; в обычном прогоне — пропуск по сборке.
// 390 и 1440: строка видна, её фокус и кнопки — 0 нарушений; эталоны — сданные (pending — предупреждением, D112).
// Фокус не под cookie (§6.2, 2.4.11; ревью qa r2 P1-18): 360 и 412 — Tab по шапке и выборка по main, пока строка видна;
// и центр не под слоем, и низ кольца не ниже верха строки (просьба core r2 design).
import type { Page } from '@playwright/test';
import { axe, verdict } from './axe.ts';
import { expect, test } from './fixtures.ts';
import { focusPick, focusProbe, sampleMain } from './focus.ts';
import { TEMPLATES, only, qaSkip, requirePage } from './helpers.ts';

const YM = process.env.QA_YM === '1';
/** Эталоны каркаса core (есть в каждой сборке) и главная */
const KEYS = ['T29e', 'T27:karta-sayta', 'T01'];

test.beforeEach(() => {
  if (!YM) qaSkip('ym', 'cookie — только по сборке dist-ym (verify шаг 8, QA_YM=1)');
});

/** Эталон и строка согласия на нём */
async function withCookie(page: Page, key: string) {
  const e = TEMPLATES.find((x) => x.key === key)!;
  await requirePage(page, e.url);
  await page.goto(e.url);
  await expect(page.locator('.cookie'), 'строка согласия при первом визите (D42)').toBeVisible({ timeout: 10_000 });
  return e;
}

test.describe('axe', () => {
  test.beforeEach(async ({ page }, info) => {
    only(info, 'chromium-412', 'chromium-1440');
    if (info.project.name === 'chromium-412') await page.setViewportSize({ width: 390, height: 844 });
  });
  for (const key of KEYS)
    test(`axe состояние «cookie» (${key})`, async ({ page }, info) => {
      const e = await withCookie(page, key);
      verdict(info, e, await axe(page, '.cookie'));
    });
});

/**
 * Низ фокуса с кольцом (outline) ниже верха строки согласия — кольцо под cookie (просьба core r2 design: на 404 360/390
 * «Квартиры» видно 60 из 102 px; точечная проверка focusProbe этого не видит). Элемент внутри cookie — не в счёт
 */
function underCookie(): string {
  const a = document.activeElement as HTMLElement | null;
  const c = document.querySelector('.cookie');
  if (!a || a === document.body || !c || c.contains(a) || !c.checkVisibility()) return '';
  const cs = getComputedStyle(a);
  const ext = cs.outlineStyle !== 'none' ? Math.max(0, (parseFloat(cs.outlineOffset) || 0) + (parseFloat(cs.outlineWidth) || 0)) : 0;
  const r = a.getBoundingClientRect();
  const top = c.getBoundingClientRect().top;
  if (r.top >= innerHeight || r.bottom <= 0 || r.bottom + ext <= top + 0.5) return '';
  return `кольцо фокуса под cookie: низ ${Math.round(r.bottom + ext)} > верх строки ${Math.round(top)}: ${a.outerHTML.slice(0, 80).replace(/\s+/g, ' ')}`;
}

test.describe('фокус не под cookie', () => {
  test.beforeEach(({}, info) => only(info, 'chromium-360', 'chromium-412'));
  for (const key of KEYS)
    test(`${key}: Tab по шапке и выборка по main — фокус не перекрыт строкой согласия (2.4.11)`, async ({ page }) => {
      test.setTimeout(90_000);
      const e = await withCookie(page, key);
      const bad: string[] = [];
      const check = async () => {
        const r = await page.evaluate(focusProbe);
        if (r?.by) bad.push(`фокус перекрыт ${r.by}: ${r.id}`);
        const low = await page.evaluate(underCookie);
        if (low) bad.push(low);
      };
      for (let i = 0; i < 20; i++) {
        await page.keyboard.press('Tab');
        await page.waitForTimeout(80);
        await check();
      }
      const n = await page.evaluate(sampleMain, 15);
      for (let i = 0; i < n; i++) {
        if (!(await page.evaluate(focusPick, String(i)))) continue;
        await page.keyboard.press('Tab');
        await page.waitForTimeout(120);
        if (await page.locator('.cookie').isVisible()) await check();
      }
      expect(bad, `${e.key}: ${bad[0] ?? ''}`).toEqual([]);
    });
});
