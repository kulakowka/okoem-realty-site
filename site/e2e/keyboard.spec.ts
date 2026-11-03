// Клавиатура (SPEC §6.2, D80, D102, 2.4.1/2.4.7/2.4.11): первый Tab — skip-link внутри `.demo-bar`, Enter — в `#main`;
// видимый фокус ≥ 3 px и не под шапкой, подменю, баром, cookie; путь «каталог → шахматка → лот → запись на показ»
// без мыши. Эталон pending со страницей — нарушения предупреждением (D112).
import type { Page, TestInfo } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { TEMPLATES, exists, isOpen, only, presentTemplates, visit, type Template } from './helpers.ts';

test.beforeEach(({}, info) => only(info, 'chromium-1440', 'chromium-412', 'webkit-1440'));

/** WebKit без «tabsToLinks» Tab пропускает ссылки — как Safari, им ходят Option+Tab */
const tab = (page: Page, info: TestInfo) => page.keyboard.press(info.project.name.startsWith('webkit') ? 'Alt+Tab' : 'Tab');

/** Прокрутка к фокусу закончилась (scroll-behavior: smooth) и доиграли переходы слоёв (шапка прячется и выезжает) */
const scrollIdle = (page: Page) =>
  page.evaluate(async () => {
    await new Promise<void>((done) => {
      let y = scrollY;
      let still = 0;
      const tick = () => {
        if (scrollY === y) still++;
        else ((y = scrollY), (still = 0));
        if (still > 3) done();
        else requestAnimationFrame(tick);
      };
      tick();
    });
    const finite = document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity);
    await Promise.race([Promise.all(finite.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 1_500))]);
  });

function report(info: TestInfo, bad: { e: Template; msg: string }[]) {
  for (const b of bad.filter((x) => x.e.pending)) info.annotations.push({ type: 'warning', description: `${b.e.key} pending: ${b.msg}` });
  expect(bad.filter((x) => !x.e.pending).map((x) => `${x.e.key} ${x.e.url}: ${x.msg}`)).toEqual([]);
}

test('первый Tab — skip-link в .demo-bar, Enter — #main (D80, [demo-first])', async ({ page }, info) => {
  const bad: { e: Template; msg: string }[] = [];
  for (const e of await presentTemplates(page, 5_000)) {
    await page.goto(e.url);
    await tab(page, info);
    const r = await page.evaluate(() => {
      const a = document.activeElement as HTMLElement | null;
      const r = a?.getBoundingClientRect();
      return {
        skip: !!a?.matches('body > .demo-bar:first-child > a.skip-link:first-child[href="#main"]'),
        seen: !!r && r.width > 0 && r.bottom > 0 && r.top < innerHeight,
      };
    });
    if (!r.skip) bad.push({ e, msg: 'первый фокус — не skip-link .demo-bar' });
    else if (!r.seen) bad.push({ e, msg: 'skip-link в фокусе не виден' });
    await page.keyboard.press('Enter');
    const inMain = await page.evaluate(() => document.activeElement?.closest('#main') !== null || location.hash === '#main');
    if (!inMain) bad.push({ e, msg: 'Enter на skip-link не ведёт в #main' });
  }
  report(info, bad);
});

test('фокус виден (≥ 3 px) и не перекрыт sticky-слоями — 40 шагов Tab (2.4.7, 2.4.11, D102)', async ({ page }, info) => {
  const bad: { e: Template; msg: string }[] = [];
  for (const e of await presentTemplates(page, 25_000)) {
    await page.goto(e.url);
    for (let i = 0; i < 40; i++) {
      await tab(page, info);
      await scrollIdle(page);
      const r = await page.evaluate(() => {
        const a = document.activeElement as HTMLElement | null;
        if (!a || a === document.body || a.closest('dialog, [popover]')) return null;
        const cs = getComputedStyle(a);
        const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 3) || cs.boxShadow !== 'none';
        const box = a.getBoundingClientRect();
        if (!box.width || !box.height) return { id: a.outerHTML.slice(0, 80), ring, hidden: false };
        const x = Math.min(Math.max(box.left + box.width / 2, 0), innerWidth - 1);
        const y = Math.min(Math.max(box.top + Math.min(box.height / 2, 12), 0), innerHeight - 1);
        const hit = document.elementFromPoint(x, y);
        const hidden = !!hit && !a.contains(hit) && !hit.contains(a);
        return { id: a.outerHTML.slice(0, 80).replace(/\s+/g, ' '), ring, hidden, by: hidden ? hit!.outerHTML.slice(0, 60) : '' };
      });
      if (!r) continue;
      if (!r.ring) bad.push({ e, msg: `нет кольца фокуса ≥ 3 px: ${r.id}` });
      if (r.hidden) bad.push({ e, msg: `фокус перекрыт ${r.by}: ${r.id}` });
    }
  }
  report(info, bad);
});

test('путь без мыши: каталог ЖК → шахматка → лот → запись на показ', async ({ page }, info) => {
  await visit(page, 'T04:tz');
  for (const k of ['T09', 'T08:free'])
    test.skip(!(await exists(page, TEMPLATES.find((e) => e.key === k || e.t === k)!.url)), `${k} не сдан`);
  /** Tab до элемента по селектору (≤ 150 шагов) и Enter */
  const go = async (sel: string) => {
    for (let i = 0; i < 150; i++) {
      await tab(page, info);
      if (await page.evaluate((s) => !!document.activeElement?.matches(s), sel)) return page.keyboard.press('Enter');
    }
    throw new Error(`Tab не дошёл до ${sel}`);
  };
  await go('a[href*="/shahmatka/"]');
  await expect(page).toHaveURL(/\/shahmatka\//);
  await go('td.c--free a');
  await expect.poll(() => isOpen(page, 'cell-preview')).toBe(true);
  await go('#cell-preview a[href*="/kvartira/"]');
  await expect(page).toHaveURL(/\/kvartira\//);
  await go('[commandfor="lead"][value="viewing"]');
  await expect.poll(() => isOpen(page, 'lead')).toBe(true);
});
