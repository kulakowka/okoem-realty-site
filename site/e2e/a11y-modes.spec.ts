// Режимы доступности §6.2 без axe (60 §60.15.4): forced-colors — фокус виден (outline: тени в этом режиме сброшены),
// статусы ячеек шахматки различимы не цветом; зум 200 % и 640 × 360 (1280 × 720 @ 200 %) — без горизонтального
// скролла, H1 и ◀ видны, sticky-слои ≤ половины окна; цели касания D102 п. 2 на 412 — кнопки ≥ 48, чипы и ♡ ⇄ ≥ 44,
// ячейки ≥ 32 × 44 (зона — по elementFromPoint, с псевдоэлементами). Эталон pending — предупреждением (D112).
import type { Page, TestInfo } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { only, presentTemplates, settle, visit, type Template } from './helpers.ts';

type Bad = { e: Template; msg: string };
function report(info: TestInfo, bad: Bad[]) {
  for (const b of bad.filter((x) => x.e.pending)) info.annotations.push({ type: 'warning', description: `${b.e.key} pending: ${b.msg}` });
  expect(bad.filter((x) => !x.e.pending).map((x) => `${x.e.key} ${x.e.url}: ${x.msg}`)).toEqual([]);
}

test.describe('forced-colors: active', () => {
  test.beforeEach(async ({ page }, info) => {
    only(info, 'chromium-1440', 'chromium-412');
    await page.emulateMedia({ forcedColors: 'active' });
  });

  test('фокус виден: outline у каждого из 15 первых по Tab', async ({ page }) => {
    const bad: Bad[] = [];
    for (const e of await presentTemplates(page, 6_000)) {
      await page.goto(e.url);
      for (let i = 0; i < 15; i++) {
        await page.keyboard.press('Tab');
        const r = await page.evaluate(() => {
          const f = document.activeElement as HTMLElement | null;
          if (!f || f === document.body || f.closest('dialog, [popover]') || !f.getClientRects().length) return null;
          // скрытый контрол (`input.vh` в чипе) — кольцо у подписи
          const r0 = f.getBoundingClientRect();
          const a = (r0.width < 4 || r0.height < 4 ? (f.closest('label') ?? f.parentElement) : f) as HTMLElement;
          const cs = getComputedStyle(a);
          let ok = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 1;
          // ссылка внутри SVG (генплан, схема) показывает фокус обводкой фигуры, а не outline: сверяем с blur()
          if (!ok && a.closest('svg')) {
            const shapes = [a, ...a.querySelectorAll('path, polygon, rect, circle, ellipse')];
            const look = () =>
              shapes.map((el) => ((c) => `${c.stroke} ${c.strokeWidth} ${c.fill} ${c.outlineStyle}`)(getComputedStyle(el))).join('|');
            const focused = look();
            a.style.transition = 'none';
            f.blur();
            ok = look() !== focused;
            f.focus({ preventScroll: true });
            a.style.transition = '';
          }
          return { ok, id: a.outerHTML.slice(0, 70).replace(/\s+/g, ' ') };
        });
        if (r && !r.ok) bad.push({ e, msg: `в forced-colors нет outline у фокуса: ${r.id}` });
      }
    }
    report(test.info(), bad);
  });

  test('шахматка: статусы ячеек различимы без цвета', async ({ page }) => {
    const e = (await presentTemplates(page, 5_000)).find((x) => x.t === 'T09' || x.t === 'T09k');
    test.skip(!e, 'шахматки нет в сборке (pending)');
    await visit(page, e!.url);
    const sig = await page.evaluate(() => {
      const out: Record<string, string> = {};
      for (const td of document.querySelectorAll<HTMLElement>('main td[class*="c--"]')) {
        const st = [...td.classList].find((c) => /^c--(free|reserved|sold|closed)$/.test(c));
        if (!st || out[st]) continue;
        const cs = getComputedStyle(td);
        const a = td.querySelector('a');
        const pseudo = (p: string) => getComputedStyle(a ?? td, p).content;
        const kids = [...td.querySelectorAll(':scope > :not(.vh), :scope > a > :not(.vh)')].length;
        out[st] = JSON.stringify([
          !!a,
          cs.backgroundImage !== 'none',
          cs.borderTopStyle,
          getComputedStyle(a ?? td).textDecorationLine,
          getComputedStyle(a ?? td).fontStyle,
          pseudo('::before'),
          pseudo('::after'),
          kids,
          cs.forcedColorAdjust,
        ]);
      }
      return out;
    });
    const seen = new Map<string, string>();
    const bad: Bad[] = [];
    for (const [st, s] of Object.entries(sig)) {
      if (seen.has(s)) bad.push({ e: e!, msg: `в forced-colors ${seen.get(s)} и ${st} неотличимы (§6.2: статус — не только цветом)` });
      seen.set(s, st);
    }
    report(test.info(), bad);
  });
});

test.describe('зум 200 % и 640 × 360', () => {
  test.beforeEach(async ({ page }, info) => {
    only(info, 'chromium-1440');
    await page.setViewportSize({ width: 640, height: 360 });
  });

  test('без потери контента: нет горизонтального скролла, H1 и ◀ видны, sticky-слои ≤ ½ окна', async ({ page }) => {
    const bad: Bad[] = [];
    for (const e of await presentTemplates(page, 4_000)) {
      await page.goto(e.url);
      await settle(page);
      const probe = () =>
        page.evaluate(() => {
          const vw = document.documentElement.clientWidth;
          const h1 = document.querySelector('h1');
          const hb = h1?.getBoundingClientRect();
          const cta = [...document.querySelectorAll<HTMLElement>('[data-hero-cta]')];
          // фиксированные и sticky слои у краёв окна
          let sticky = 0;
          for (const el of document.querySelectorAll<HTMLElement>('body *')) {
            const cs = getComputedStyle(el);
            if (!['fixed', 'sticky'].includes(cs.position) || cs.visibility === 'hidden' || el.closest('dialog, [popover]')) continue;
            const r = el.getBoundingClientRect();
            if (
              !r.height ||
              r.bottom <= 0 ||
              r.top >= innerHeight ||
              el.parentElement?.closest('.site-header, .subnav, .mobile-bar, .cookie')
            )
              continue;
            if (r.top <= 1 || r.bottom >= innerHeight - 1) sticky += Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
          }
          return {
            overflow: document.documentElement.scrollWidth - vw,
            h1: !!h1 && h1.checkVisibility() && !!hb && hb.width > 0 && hb.left >= -1 && hb.right <= vw + 1,
            cta: cta.filter((c) => !c.checkVisibility() || c.getBoundingClientRect().right > vw + 1).length,
            sticky: Math.round(sticky),
            vh: innerHeight,
          };
        });
      const top = await probe();
      await page.evaluate(() => scrollBy(0, 400));
      await page.waitForTimeout(400);
      const down = await probe();
      if (top.overflow > 0) bad.push({ e, msg: `горизонтальный скролл ${top.overflow} px` });
      if (!top.h1) bad.push({ e, msg: 'H1 не виден целиком по ширине' });
      if (top.cta) bad.push({ e, msg: `◀ [data-hero-cta] скрыт или обрезан: ${top.cta}` });
      for (const [at, r] of [
        ['вверху', top],
        ['после прокрутки', down],
      ] as const)
        if (r.sticky > r.vh / 2) bad.push({ e, msg: `sticky-слои ${at} ${r.sticky} px > ½ окна ${r.vh}` });
    }
    report(test.info(), bad);
  });
});

/** Зона касания элемента по elementFromPoint от центра (с псевдоэлементами и padding), px */
async function hitZone(page: Page, sel: string, max: number) {
  return page.evaluate(
    ({ sel, max }) => {
      const out: { id: string; w: number; h: number }[] = [];
      for (const el of [...document.querySelectorAll<HTMLElement>(sel)].filter((x) => x.checkVisibility()).slice(0, max)) {
        el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const inside = (x: number, y: number) => {
          const hit = document.elementFromPoint(x, y);
          return !!hit && (el === hit || el.contains(hit));
        };
        if (!inside(cx, cy)) continue; // перекрыт слоем — это гейт keyboard/layers
        const reach = (dx: number, dy: number) => {
          let d = 0;
          while (d < 40 && inside(cx + dx * (d + 1), cy + dy * (d + 1))) d++;
          return d;
        };
        out.push({
          id: el.outerHTML.slice(0, 60).replace(/\s+/g, ' '),
          w: Math.round(reach(-1, 0) + reach(1, 0) + 1),
          h: Math.round(reach(0, -1) + reach(0, 1) + 1),
        });
      }
      return out;
    },
    { sel, max },
  );
}

/** D102 п. 2: цели касания */
const TARGETS = [
  // ♡ ⇄ — кнопки-иконки, но у них своя норма 44 (D102 п. 2); кнопки — любой вариант `<Button>` (30 §30.7.1)
  { sel: 'main :is(a, button).btn:not([data-act]), .mobile-bar :is(a, button)', w: 48, h: 48, what: 'кнопка' },
  { sel: 'main .chip, main [data-act="fav"], main [data-act="cmp"]', w: 44, h: 44, what: 'чип, ♡ ⇄' },
  { sel: 'main td[data-lot] > a', w: 32, h: 44, what: 'ячейка шахматки' },
] as const;

test('цели касания D102 на 412: кнопки ≥ 48, чипы и ♡ ⇄ ≥ 44, ячейки ≥ 32 × 44', async ({ page }, info) => {
  only(info, 'chromium-412');
  const bad: Bad[] = [];
  for (const e of await presentTemplates(page, 8_000)) {
    await page.goto(e.url);
    for (const t of TARGETS)
      for (const z of await hitZone(page, t.sel, 12))
        if (z.w < t.w - 0.5 || z.h < t.h - 0.5) bad.push({ e, msg: `${t.what} ${z.w} × ${z.h} < ${t.w} × ${t.h}: ${z.id}` });
  }
  report(info, bad);
});
