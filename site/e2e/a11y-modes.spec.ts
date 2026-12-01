// Режимы доступности §6.2 без axe (60 §60.15.4): forced-colors — фокус виден (outline: тени в этом режиме сброшены),
// статусы ячеек шахматки различимы не цветом; зум 200 % и 640 × 360 (1280 × 720 @ 200 %) — без горизонтального
// скролла, H1 и ◀ видны, sticky-слои ≤ половины окна; цели касания D102 п. 2 на 412 — кнопки ≥ 48, чипы и ♡ ⇄ ≥ 44,
// ячейки ≥ 32 × 44, прочие кнопки-иконки ≥ 24 (зона — по elementFromPoint, с псевдоэлементами) — все цели main, бара и
// шапки, плюс открытые шторки и диалоги (#filters, #lead; #menu, #napisat — на каркасе). Тест на эталон (ревью qa r2
// P1-13); эталон pending — предупреждением (D112).
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { firstReachable, leavingBar } from '../scripts/qa/reach.mjs';
import { eachTemplate, isOpen, only, settle, settleBar, waitOpen } from './helpers.ts';

test.describe('forced-colors: active', () => {
  test.beforeEach(async ({ page }, info) => {
    only(info, 'chromium-1440', 'chromium-412');
    await page.emulateMedia({ forcedColors: 'active' });
  });

  eachTemplate('forced-colors: фокус виден — outline у каждого из 15 первых по Tab', async ({ page, e, bad }) => {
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
        const outlined = (el: Element) => {
          const c = getComputedStyle(el);
          return c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) >= 1;
        };
        let ok = outlined(a) && parseFloat(cs.opacity) >= 0.1;
        // кольцо на предке через :has(:focus-visible) (`.lot-card`, `.choice`, `.seg label`; интеграция r1): outline у
        // предка ≤ 5 уровней есть в фокусе и пропадает без него
        if (!ok && !a.closest('svg')) {
          const chain: Element[] = [];
          for (let el = a.parentElement; el && el !== document.body && el.localName !== 'main' && chain.length < 5; el = el.parentElement)
            chain.push(el);
          const withRing = chain.filter(outlined);
          if (withRing.length) {
            for (const el of withRing) (el as HTMLElement).style.transition = 'none';
            f.blur();
            ok = withRing.some((el) => !outlined(el));
            f.focus({ preventScroll: true });
            for (const el of withRing) (el as HTMLElement).style.transition = '';
          }
        }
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
      if (r && !r.ok) bad.push(`в forced-colors нет outline у фокуса: ${r.id}`);
    }
  });

  eachTemplate(
    'forced-colors: статусы ячеек шахматки различимы без цвета',
    async ({ page, e, bad }) => {
      await page.goto(e.url);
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
      for (const [st, s] of Object.entries(sig)) {
        if (seen.has(s)) bad.push(`в forced-colors ${seen.get(s)} и ${st} неотличимы (§6.2: статус — не только цветом)`);
        seen.set(s, st);
      }
    },
    { filter: (x) => x.t === 'T09' || x.t === 'T09k' },
  );
});

test.describe('зум 200 % и 640 × 360', () => {
  test.beforeEach(async ({ page }, info) => {
    only(info, 'chromium-1440');
    await page.setViewportSize({ width: 640, height: 360 });
  });

  eachTemplate('зум 200 % (640 × 360): нет горизонтального скролла, H1 и ◀ видны, sticky-слои ≤ ½ окна', async ({ page, e, bad }) => {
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
    if (top.overflow > 0) bad.push(`горизонтальный скролл ${top.overflow} px`);
    if (!top.h1) bad.push('H1 не виден целиком по ширине');
    if (top.cta) bad.push(`◀ [data-hero-cta] скрыт или обрезан: ${top.cta}`);
    for (const [at, r] of [
      ['вверху', top],
      ['после прокрутки', down],
    ] as const)
      if (r.sticky > r.vh / 2) bad.push(`sticky-слои ${at} ${r.sticky} px > ½ окна ${r.vh}`);
  });
});

/** Зона касания каждой видимой цели по elementFromPoint от центра (с псевдоэлементами и padding), px */
async function hitZone(page: Page, sel: string) {
  return page.evaluate(
    ({ sel }) => {
      const out: { id: string; w: number; h: number }[] = [];
      for (const el of [...document.querySelectorAll<HTMLElement>(sel)].filter((x) => x.checkVisibility())) {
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
    { sel },
  );
}

/** D102 п. 2: цели касания; `scope` — где искать (main и слои каркаса или открытый диалог) */
const TARGETS = (scope: string) =>
  [
    // ♡ ⇄ — кнопки-иконки, но у них своя норма 44 (D102 п. 2); кнопки — любой вариант `<Button>` (30 §30.7.1)
    { sel: `${scope} :is(a, button).btn:not([data-act])`, w: 48, h: 48, what: 'кнопка' },
    { sel: `${scope} :is(.chip, [data-act="fav"], [data-act="cmp"])`, w: 44, h: 44, what: 'чип, ♡ ⇄' },
    { sel: `${scope} td[data-lot] > a`, w: 32, h: 44, what: 'ячейка шахматки' },
    { sel: `${scope} button[aria-label]:not(.btn, .chip, [data-act])`, w: 24, h: 24, what: 'кнопка-иконка' },
  ] as const;
/** Страница: main, бар (все его цели — кнопки), шапка */
const PAGE_SCOPE = ':is(main, .site-header)';
/** Диалоги с целями касания: #filters, #lead — на каждом эталоне; #menu, #napisat — каркас, на T01 и 404 */
const SHEETS = [
  { id: 'filters', all: true },
  { id: 'lead', all: true },
  { id: 'menu', all: false },
  { id: 'napisat', all: false },
];

eachTemplate(
  'цели касания D102 на 412 (страница, шторки и диалоги): кнопки ≥ 48, чипы и ♡ ⇄ ≥ 44, ячейки ≥ 32 × 44',
  async ({ page, e, bad, info }) => {
    only(info, 'chromium-412');
    await page.goto(e.url);
    const measure = async (where: string, scope: string) => {
      for (const t of TARGETS(scope))
        for (const z of await hitZone(page, t.sel))
          if (z.w < t.w - 0.5 || z.h < t.h - 0.5) bad.push(`${where}: ${t.what} ${z.w} × ${z.h} < ${t.w} × ${t.h}: ${z.id}`);
    };
    await measure('страница', PAGE_SCOPE);
    // бар — в покое и на месте: ниже hero (◀ ушёл из окна — бар виден, D88 п. 3), после конца перехода; уходящий бар
    // (D143) давал «кнопка 64 × 25» — пол-бара за краем окна (интеграция r1)
    await page.evaluate(() => scrollTo({ top: Math.min(document.documentElement.scrollHeight, innerHeight * 2), behavior: 'instant' }));
    await settleBar(page);
    const barBtn = page.locator('.mobile-bar :is(a, button)').filter({ visible: true }).first();
    if ((await barBtn.count()) && !(await barBtn.evaluate(leavingBar)))
      for (const z of await hitZone(page, '.mobile-bar :is(a, button)'))
        if (z.w < 47.5 || z.h < 47.5) bad.push(`бар: кнопка ${z.w} × ${z.h} < 48 × 48: ${z.id}`);
    for (const d of SHEETS) {
      if (!d.all && !['T01', 'T29e'].includes(e.key)) continue;
      const all = page.locator(`[commandfor="${d.id}"]:not([command="close"], [command="request-close"])`).filter({ visible: true });
      if (!(await all.count())) continue;
      await page.evaluate(() => scrollTo(0, 0));
      // наверху ◀ в окне — бар уходит (D143): его кнопка «видима», но клик по ней ждал до таймаута теста (интеграция r1)
      await settleBar(page);
      const btn = await firstReachable(all);
      if (!btn) continue;
      await btn.click();
      if (!(await waitOpen(page, d.id))) {
        // кнопка есть, а шторка не открылась — не тихий пропуск (ревью qa r1 P1-12): у сданного эталона — провал
        bad.push(`#${d.id}: видимая кнопка команды есть, шторка не открылась за 3 с`);
        continue;
      }
      await settle(page);
      await measure(`#${d.id}`, `#${d.id}`);
      await page.keyboard.press('Escape');
      await expect.poll(() => isOpen(page, d.id)).toBe(false);
    }
  },
  { timeout: 60_000 },
);
