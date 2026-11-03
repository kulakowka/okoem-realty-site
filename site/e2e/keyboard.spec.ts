// Клавиатура (SPEC §6.2, D80, D102, 2.4.1/2.4.7/2.4.11): первый Tab — skip-link внутри `.demo-bar`, Enter — в `#main`;
// видимый фокус: кольцо появляется только в фокусе, ≥ 3 px и ≥ 3:1 к фону (qa/ring-lib.mjs), не под шапкой, подменю,
// баром, cookie; путь «каталог → шахматка → лот → запись на показ» без мыши (ячейка с клавиатуры — сразу на лот,
// 20 §20.11). Эталон pending со страницей — нарушения предупреждением (D112).
import type { Page, TestInfo } from '@playwright/test';
import { ringVerdict, type RingStyle } from '../scripts/qa/ring-lib.mjs';
import { expect, test } from './fixtures.ts';
import { isOpen, only, presentTemplates, requirePage, visit, type Template } from './helpers.ts';
import { scenario, warmUp } from './scenarios.ts';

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

/**
 * Стиль кольца активного элемента (в фокусе и без него) и фон под ним; выполняется в странице — без внешних ссылок.
 * Без фокуса — blur() с выключенным transition (иначе computed — начало перехода), затем фокус обратно.
 */
function ringProbe(): { f: RingStyle; p: RingStyle; bg: [number, number, number, number] | null } | null {
  const a = document.activeElement as HTMLElement | null;
  if (!a || a === document.body) return null;
  // скрытый контрол (`input.vh` в чипе) — кольцо рисует его подпись: меряем её
  const r0 = a.getBoundingClientRect();
  const t = (r0.width < 4 || r0.height < 4 ? (a.closest('label') ?? a.parentElement) : a) as HTMLElement;
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  const rgba = (c: string): [number, number, number, number] => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#000';
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  };
  /** box-shadow computed: «цвет x y blur spread [inset]» через запятую верхнего уровня */
  const shadows = (v: string) => {
    if (v === 'none') return [];
    const parts: string[] = [];
    let depth = 0;
    let cur = '';
    for (const ch of v) {
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (ch === ',' && !depth) (parts.push(cur), (cur = ''));
      else cur += ch;
    }
    parts.push(cur);
    return parts.map((part) => {
      const color = /(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^)]*\)|#[0-9a-f]{3,8}\b/i.exec(part)?.[0] ?? 'currentcolor';
      const n = part
        .replace(color, '')
        .match(/-?[\d.]+px/g)
        ?.map(parseFloat) ?? [0, 0, 0, 0];
      return { inset: /\binset\b/.test(part), x: n[0] ?? 0, y: n[1] ?? 0, blur: n[2] ?? 0, spread: n[3] ?? 0, color: rgba(color) };
    });
  };
  const read = (): RingStyle => {
    const cs = getComputedStyle(t);
    return {
      outlineStyle: cs.outlineStyle,
      outlineWidth: parseFloat(cs.outlineWidth) || 0,
      outlineOffset: parseFloat(cs.outlineOffset) || 0,
      outlineColor: rgba(cs.outlineColor),
      shadow: cs.boxShadow,
      shadows: shadows(cs.boxShadow),
    };
  };
  const f = read();
  const tr = t.style.transition;
  t.style.transition = 'none';
  a.blur();
  const p = read();
  a.focus({ preventScroll: true, focusVisible: true } as FocusOptions);
  t.style.transition = tr;
  // фон: ближайший предок с непрозрачным background-color; картинка по пути — контраст не меряем
  let bg: [number, number, number, number] | null = null;
  for (let el: Element | null = t.parentElement; el; el = el.parentElement) {
    const cs = getComputedStyle(el);
    if (cs.backgroundImage !== 'none' || el.matches('picture, img, video')) break;
    const c = rgba(cs.backgroundColor);
    if (c[3] > 0.9) {
      bg = c;
      break;
    }
  }
  if (!bg && !t.closest('picture, [style*="background-image"]')) bg = rgba(getComputedStyle(document.body).backgroundColor);
  return { f, p, bg: bg && bg[3] > 0.9 ? bg : null };
}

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

test('фокус виден (кольцо ≥ 3 px, ≥ 3:1) и не перекрыт sticky-слоями — 40 шагов Tab (2.4.7, 2.4.11, D102)', async ({ page }, info) => {
  const bad: { e: Template; msg: string }[] = [];
  for (const e of await presentTemplates(page, 25_000)) {
    await page.goto(e.url);
    for (let i = 0; i < 40; i++) {
      await tab(page, info);
      await scrollIdle(page);
      const r = await page.evaluate(() => {
        const f = document.activeElement as HTMLElement | null;
        if (!f || f === document.body || f.closest('dialog, [popover]')) return null;
        // скрытый контрол (`input.vh` в чипе) виден подписью — её и проверяем на перекрытие
        const r0 = f.getBoundingClientRect();
        const a = (r0.width < 4 || r0.height < 4 ? (f.closest('label') ?? f.parentElement) : f) as HTMLElement;
        const box = a.getBoundingClientRect();
        if (!box.width || !box.height) return { id: a.outerHTML.slice(0, 80), hidden: false, by: '' };
        const x = Math.min(Math.max(box.left + box.width / 2, 0), innerWidth - 1);
        const y = Math.min(Math.max(box.top + Math.min(box.height / 2, 12), 0), innerHeight - 1);
        const hit = document.elementFromPoint(x, y);
        // внутри SVG (генплан) центр bbox ссылки может прийтись на фон той же схемы — это не слой поверх
        const sameSvg = !!hit && !!a.closest('svg') && hit.closest('svg') === a.closest('svg');
        const hidden = !!hit && !a.contains(hit) && !hit.contains(a) && !sameSvg;
        return { id: a.outerHTML.slice(0, 80).replace(/\s+/g, ' '), hidden, by: hidden ? hit!.outerHTML.slice(0, 60) : '' };
      });
      if (!r) continue;
      const ring = await page.evaluate(ringProbe);
      const why = ring && ringVerdict(ring.f, ring.p, ring.bg);
      if (why) bad.push({ e, msg: `${why}: ${r.id}` });
      if (r.hidden) bad.push({ e, msg: `фокус перекрыт ${r.by}: ${r.id}` });
    }
  }
  report(info, bad);
});

test('путь без мыши: каталог ЖК → шахматка → лот → запись на показ', async ({ page }, info) => {
  await visit(page, 'T04:tz');
  for (const k of ['T09', 'T08:free']) await requirePage(page, k);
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
  // ячейка с клавиатуры — сразу на лот, превью только у касания (20 §20.11); остров — до Enter (ранний клик L1)
  await warmUp(page, scenario('chess-cell'));
  await go('td.c--free a');
  await expect(page).toHaveURL(/\/(kvartira|taunhaus)\//);
  expect(await isOpen(page, 'cell-preview'), 'превью с клавиатуры не открывается').toBe(false);
  await go('[commandfor="lead"][value="viewing"]');
  await expect.poll(() => isOpen(page, 'lead')).toBe(true);
});
