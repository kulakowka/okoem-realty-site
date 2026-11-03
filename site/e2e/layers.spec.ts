// Нижний слой (SPEC §6.7, D88): внизу экрана один фиксированный слой — бар · cookie · превью ячейки; `dialog[open]`
// прячет бар; на T04, T08, T09 бар виден с первой отрисовки. Слои ищем по геометрии, а не по классам зон.
import type { Page, TestInfo } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { isOpen, need, only, presentTemplates, run, settle, visit, type Template } from './helpers.ts';

test.beforeEach(({}, info) => only(info, 'chromium-360', 'chromium-412', 'webkit-iphone'));

/** Видимые фиксированные слои у нижнего края окна (вне открытых диалогов), без вложенных друг в друга */
const bottomLayers = (page: Page) =>
  page.evaluate(() => {
    const out: Element[] = [];
    for (const el of document.body.querySelectorAll('*')) {
      if (el.closest('dialog[open]')) continue;
      const cs = getComputedStyle(el);
      if (cs.position !== 'fixed' || cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.height < 8 || r.width < innerWidth / 2 || r.bottom < innerHeight - 2 || r.top >= innerHeight - 2) continue;
      if (out.some((o) => o.contains(el))) continue;
      out.push(el);
    }
    return out.map((el) => `${el.localName}${el.id ? `#${el.id}` : ''}.${[...el.classList].join('.')}`);
  });

function report(info: TestInfo, bad: { e: Template; msg: string }[]) {
  for (const b of bad.filter((x) => x.e.pending)) info.annotations.push({ type: 'warning', description: `${b.e.key} pending: ${b.msg}` });
  expect(bad.filter((x) => !x.e.pending).map((x) => `${x.e.key} ${x.e.url}: ${x.msg}`)).toEqual([]);
}

test('внизу — не больше одного фиксированного слоя (после загрузки и прокрутки)', async ({ page }, info) => {
  const bad: { e: Template; msg: string }[] = [];
  for (const e of await presentTemplates(page, 5_000)) {
    await page.goto(e.url);
    for (const y of [0, 900, 2400]) {
      await page.evaluate((v) => scrollTo(0, v), y);
      await page.waitForTimeout(250);
      const l = await bottomLayers(page);
      if (l.length > 1) bad.push({ e, msg: `y=${y}: ${l.join(' + ')}` });
    }
  }
  report(info, bad);
});

test('dialog[open] прячет бар («Написать»)', async ({ page }) => {
  await visit(page, '/');
  await page.evaluate(() => scrollTo(0, 900));
  await page.waitForTimeout(300);
  test.skip(!(await bottomLayers(page)).length, 'бара нет на этой ширине');
  await (await need(page, '[commandfor="napisat"][command="show-modal"]')).click();
  await expect.poll(() => isOpen(page, 'napisat')).toBe(true);
  await expect.poll(() => bottomLayers(page), { message: 'бар скрыт под открытым диалогом (D88)' }).toEqual([]);
});

for (const key of ['T04:tz', 'T08:free', 'T09'])
  test(`${key}: бар виден с первой отрисовки`, async ({ page }) => {
    await visit(page, key, { wait: 'domcontentloaded' });
    await page.waitForTimeout(100);
    expect((await bottomLayers(page)).length, 'бар без прокрутки (D88)').toBe(1);
  });

test('T09: превью ячейки — в слоте бара, бар скрыт', async ({ page }) => {
  await visit(page, 'T09');
  await run(page, 'chess-cell');
  await settle(page); // въезд превью (opacity) и уход бара доиграны
  const l = await bottomLayers(page);
  expect(l, 'один слой — превью').toHaveLength(1);
  expect(l[0]).toMatch(/#cell-preview/);
});
