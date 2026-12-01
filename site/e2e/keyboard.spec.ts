// Клавиатура (SPEC §6.2, D80, D102, 2.4.1/2.4.7/2.4.11): первый Tab — skip-link внутри `.demo-bar`, Enter — в `#main`;
// видимый фокус: кольцо появляется только в фокусе, ≥ 3 px и ≥ 3:1 к фону (qa/ring-lib.mjs), не под шапкой, подменю,
// баром, cookie — шапка Tab-ом и выборка по всему main; мега-меню: Tab после Enter на «Проекты» — в его панель;
// путь «каталог → шахматка → лот → запись на показ» без мыши (ячейка с клавиатуры — сразу на лот, 20 §20.11), CLS без
// ввода на нём — 0 (80 §80.17 п. 11).
// Тест на эталон (ревью qa r2 P1-13); эталон pending со страницей — нарушения предупреждением (D112).
import type { Page, TestInfo } from '@playwright/test';
import { ringVerdict, type RingStyle } from '../scripts/qa/ring-lib.mjs';
import { expect, test } from './fixtures.ts';
import { eachTemplate, isOpen, notDelivered, only, ownerZones, requirePage, visit } from './helpers.ts';
import { focusPick, focusProbe, sampleMain } from './focus.ts';
import { scenario, warmUp } from './scenarios.ts';

test.beforeEach(({}, info) => only(info, 'chromium-1440', 'chromium-412', 'webkit-1440'));

/** WebKit без «tabsToLinks» Tab пропускает ссылки — как Safari, им ходят Option+Tab */
const tab = (page: Page, info: TestInfo) => page.keyboard.press(info.project.name.startsWith('webkit') ? 'Alt+Tab' : 'Tab');

/**
 * Прокрутка к фокусу закончилась — окна и прокручиваемых предков фокуса (track-focus core ведёт ленту `.chips`,
 * `.u-track` плавным scrollIntoView ≈ 300 мс: замер на середине давал «кольцо срезано» — просьба complex r1) — и доиграли
 * переходы слоёв (шапка прячется и выезжает)
 */
const scrollIdle = (page: Page) =>
  page.evaluate(async () => {
    const boxes: Element[] = [];
    for (let el = document.activeElement?.parentElement; el && el !== document.body; el = el.parentElement)
      if (el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight) boxes.push(el);
    const pos = () => [scrollX, scrollY, ...boxes.flatMap((b) => [b.scrollLeft, b.scrollTop])].join();
    await new Promise<void>((done) => {
      let last = pos();
      let still = 0;
      let n = 0;
      const tick = () => {
        const now = pos();
        if (now === last) still++;
        else ((last = now), (still = 0));
        if (still > 3 || ++n > 180)
          done(); // 4 кадра покоя; не дольше ≈ 3 с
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
function ringProbe(): {
  f: RingStyle;
  p: RingStyle;
  bg: [number, number, number, number] | null;
  clip: string;
  clipCore: boolean;
  chrome: boolean;
  coreRing: boolean;
} | null {
  const a = document.activeElement as HTMLElement | null;
  if (!a || a === document.body) return null;
  // элемент в горизонтальной ленте (overflow-x ≠ visible) за краем прокрутки — как Tab: лента к нему (nearest, сразу),
  // иначе фокус выборки `preventScroll` давал ложное «кольцо срезано справа» (просьба content: /faq/ чипы тем на 412)
  for (let el = a.parentElement; el && el !== document.body; el = el.parentElement)
    if (getComputedStyle(el).overflowX !== 'visible' && el.scrollWidth > el.clientWidth) {
      a.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      break;
    }
  // скрытый контрол (`input.vh` в чипе) — кольцо рисует его подпись: меряем её
  const r0 = a.getBoundingClientRect();
  const own = (r0.width < 4 || r0.height < 4 ? (a.closest('label') ?? a.parentElement) : a) as HTMLElement;
  // кольцо на предке через :has(:focus-visible) (карточка лота `.lot-card:has(.lot-card__a:focus-visible)`, `.choice`,
  // `.chip` — рамка всей зоны нажатия; интеграция r1: 33 ложных «нет кольца»): у самого элемента стиль не меняется —
  // берём ближайшего предка (≤ 5 уровней, до main), у которого outline или тень в фокусе другие
  const chain: HTMLElement[] = [];
  for (let el: HTMLElement | null = own; el && el !== document.body && el.localName !== 'main' && chain.length < 6; el = el.parentElement)
    chain.push(el);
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
  const read = (el: HTMLElement): RingStyle => {
    const cs = getComputedStyle(el);
    return {
      outlineStyle: cs.outlineStyle,
      outlineWidth: parseFloat(cs.outlineWidth) || 0,
      outlineOffset: parseFloat(cs.outlineOffset) || 0,
      outlineColor: rgba(cs.outlineColor),
      shadow: cs.boxShadow,
      shadows: shadows(cs.boxShadow),
    };
  };
  const fs = chain.map(read);
  const tr = chain.map((el) => el.style.transition);
  for (const el of chain) el.style.transition = 'none';
  a.blur();
  const ps = chain.map(read);
  a.focus({ preventScroll: true, focusVisible: true } as FocusOptions);
  chain.forEach((el, i) => (el.style.transition = tr[i] ?? ''));
  const same = (x: RingStyle, y: RingStyle) =>
    x.outlineStyle === y.outlineStyle &&
    x.outlineWidth === y.outlineWidth &&
    x.outlineColor.join() === y.outlineColor.join() &&
    x.shadow === y.shadow;
  // прозрачный контрол поверх подписи (`.seg input` opacity 0) — его собственный outline не виден: тоже к предку
  const ghost = parseFloat(getComputedStyle(own).opacity) < 0.1;
  const up = chain.findIndex((_, i) => i > 0 && !same(fs[i]!, ps[i]!));
  const k = (same(fs[0]!, ps[0]!) || ghost) && up > 0 ? up : 0;
  const t = chain[k]!;
  const f = fs[k]!;
  const p = ps[k]!;
  // кольцо у карточки в горизонтальной ленте: лента со snap после фокуса встаёт к карточке (scroll-snap-align), а не
  // к ссылке-заголовку — к ней и докручиваем (иначе ложное «срезано справа» у второй карточки «Похожих»)
  if (t !== own)
    for (let el = t.parentElement; el && el !== document.body; el = el.parentElement)
      if (getComputedStyle(el).overflowX !== 'visible' && el.scrollWidth > el.clientWidth) {
        t.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
        break;
      }
  // фон: ближайший предок с непрозрачным background-color; картинка по пути — контраст не меряем. Кольцо внутрь
  // (outline-offset < 0, ревью qa r2 P2-24) лежит на фоне самого элемента — с него и начинаем
  let bg: [number, number, number, number] | null = null;
  for (let el: Element | null = f.outlineOffset < 0 ? t : t.parentElement; el; el = el.parentElement) {
    const cs = getComputedStyle(el);
    if (cs.backgroundImage !== 'none' || el.matches('picture, img, video')) break;
    const c = rgba(cs.backgroundColor);
    if (c[3] > 0.9) {
      bg = c;
      break;
    }
  }
  if (!bg && !t.closest('picture, [style*="background-image"]')) bg = rgba(getComputedStyle(document.body).backgroundColor);
  // обрезка кольца (ревью core r1 design; 30 §30.6 «контейнеры с overflow — padding: 6px»): рамка кольца — бокс элемента
  // ± внешний край outline и теней; предок с overflow ≠ visible или раскрытый <details> с ::details-content
  // { overflow: clip } срезает её стороны
  const ext = Math.max(
    f.outlineStyle !== 'none' ? f.outlineOffset + f.outlineWidth : 0,
    ...f.shadows.filter((x) => !x.inset).map((x) => x.spread + Math.max(Math.abs(x.x), Math.abs(x.y))),
  );
  const r = t.getBoundingClientRect();
  // каркас core (шапка, подменю, крошки, бар, футер, #menu) и кольцо 30 §30.6 по умолчанию — владелец core
  const CHROME = '.demo-bar, .site-header, .subnav, nav.crumbs, .mobile-bar, footer, #menu';
  let clip = '';
  let clipCore = false;
  for (let el = t.parentElement; el && el !== document.body && !clip; el = el.parentElement) {
    const cs = getComputedStyle(el);
    const inDetails = el instanceof HTMLDetailsElement && el.open && !t.closest('summary');
    const pseudo = inDetails ? getComputedStyle(el, '::details-content') : null;
    const clipsX = cs.overflowX !== 'visible' || (pseudo && pseudo.overflowX !== 'visible');
    const clipsY = cs.overflowY !== 'visible' || (pseudo && pseudo.overflowY !== 'visible');
    if (!clipsX && !clipsY) continue;
    const b = el.getBoundingClientRect();
    const box = {
      l: b.left + el.clientLeft,
      t: b.top + el.clientTop,
      r: b.left + el.clientLeft + el.clientWidth,
      b: b.top + el.clientTop + el.clientHeight,
    };
    const cut = [
      clipsX && r.left - ext < box.l - 0.5 ? `слева ${Math.round(box.l - r.left + ext)}` : '',
      clipsX && r.right + ext > box.r + 0.5 ? `справа ${Math.round(r.right + ext - box.r)}` : '',
      clipsY && r.top - ext < box.t - 0.5 ? `сверху ${Math.round(box.t - r.top + ext)}` : '',
      clipsY && r.bottom + ext > box.b + 0.5 ? `снизу ${Math.round(r.bottom + ext - box.b)}` : '',
    ].filter(Boolean);
    if (cut.length) clipCore = !!el.closest(CHROME);
    if (cut.length)
      clip = `кольцо срезано ${el.localName}${el.className && typeof el.className === 'string' ? `.${el.className.trim().split(/\s+/)[0]}` : ''} (${pseudo && !(cs.overflowX !== 'visible' || cs.overflowY !== 'visible') ? '::details-content' : 'overflow'}): ${cut.join(', ')} px`;
  }
  const coreRing = f.outlineStyle === 'solid' && f.outlineWidth === 2 && f.shadows.some((x) => !x.inset && x.spread === 5 && x.blur === 0);
  return { f, p, bg: bg && bg[3] > 0.9 ? bg : null, clip, clipCore, chrome: !!a.closest(CHROME), coreRing };
}

/**
 * Кольцо и перекрытие активного элемента → нарушения. core — куда класть нарушения каркаса core (элемент в шапке,
 * футере, баре, крошках, #menu; кольцо 30 §30.6 по умолчанию; срез контейнером каркаса): на странице чужой зоны это не
 * её провал (как skip по владельцу, ревью qa r1 P1-11); без core — всё в bad
 */
async function checkFocus(page: Page, bad: string[], core: string[] = bad) {
  const r = await page.evaluate(focusProbe);
  if (!r) return;
  const ring = await page.evaluate(ringProbe);
  const why = ring && ringVerdict(ring.f, ring.p, ring.bg);
  if (why) (ring.chrome || ring.coreRing ? core : bad).push(`${why}: ${r.id}`);
  if (ring?.clip) (ring.chrome || ring.clipCore ? core : bad).push(`${ring.clip}: ${r.id}`);
  if (r.by) bad.push(`фокус перекрыт ${r.by}: ${r.id}`);
}

eachTemplate('первый Tab — skip-link в .demo-bar, Enter — #main (D80, [demo-first])', async ({ page, e, bad, info }) => {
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
  if (!r.skip) bad.push('первый фокус — не skip-link .demo-bar');
  else if (!r.seen) bad.push('skip-link в фокусе не виден');
  await page.keyboard.press('Enter');
  const inMain = await page.evaluate(() => document.activeElement?.closest('#main') !== null || location.hash === '#main');
  if (!inMain) bad.push('Enter на skip-link не ведёт в #main');
});

/** Шагов Tab от начала страницы (шапка, подменю, начало main) и выборка фокусируемого в main до конца страницы */
const HEAD_TABS = 25;
const MAIN_SAMPLE = 15;

eachTemplate(
  'фокус виден (кольцо ≥ 3 px, ≥ 3:1) и не перекрыт sticky-слоями — шапка и выборка по всему main (2.4.7, 2.4.11, D102)',
  async ({ page, e, bad, info }) => {
    await page.goto(e.url);
    // нарушения каркаса core: у эталонов core — провал, у чужих — предупреждение (правка у core, а не у зоны страницы)
    const core: string[] = ownerZones(e).includes('core') ? bad : [];
    for (let i = 0; i < HEAD_TABS; i++) {
      await tab(page, info);
      await scrollIdle(page);
      await checkFocus(page, bad, core);
    }
    // 40 Tab почти не выходили за шапку (ревью qa r2 P2-24): равномерная выборка фокусируемого main до конца страницы —
    // фокус на предыдущем элементе без прокрутки и Tab: браузер ведёт и прокручивает фокус, как с клавиатуры
    const n = await page.evaluate(sampleMain, MAIN_SAMPLE);
    for (let i = 0; i < n; i++) {
      const ok = await page.evaluate(focusPick, String(i));
      if (!ok) continue;
      await tab(page, info);
      await scrollIdle(page);
      await checkFocus(page, bad, core);
    }
    if (core !== bad)
      for (const m of new Set(core))
        info.annotations.push({ type: 'warning', description: `${e.key} — каркас core (правка у core): ${m}` });
  },
  { timeout: 90_000 },
);

/**
 * Каркас вне main (ревью core r1 design): футер — тёмная поверхность, < 64em — раскрытые <details>; #menu < 64em —
 * <details> разделов. Кольцо 30 §30.6 там читается одной белой полосой 2 px и срезается ::details-content. Эталон — T29e
 * (каркас core без чужих островов)
 */
test('кольцо фокуса в футере и в #menu (тёмная поверхность, <details>)', async ({ page }, info) => {
  only(info, 'chromium-412', 'chromium-1440');
  await visit(page, 'T29e');
  const bad: string[] = [];
  const sample = async (root: string) => {
    await page.evaluate((r) => document.querySelectorAll(`${r} details`).forEach((d) => ((d as HTMLDetailsElement).open = true)), root);
    const n = await page.evaluate(sampleMain, { root, max: 10 });
    if (!n) notDelivered(page.url(), `${root}: нет фокусируемого`, 'core');
    for (let i = 0; i < n; i++) {
      if (!(await page.evaluate(focusPick, String(i)))) continue;
      await tab(page, info);
      await scrollIdle(page);
      const before = bad.length;
      await checkFocus(page, bad);
      for (let k = before; k < bad.length; k++) bad[k] = `${root}: ${bad[k]}`;
    }
  };
  await sample('footer');
  if ((page.viewportSize()?.width ?? 0) < 1024) {
    await page.evaluate(() => scrollTo(0, 0));
    const btn = page.locator('[commandfor="menu"]:not([command="close"], [command="request-close"])').filter({ visible: true });
    if (!(await btn.count())) notDelivered(page.url(), '[commandfor="menu"]: нет кнопки меню', 'core');
    await btn.first().click();
    await expect.poll(() => isOpen(page, 'menu')).toBe(true);
    await sample('#menu');
  }
  expect(bad, bad[0] ?? '').toEqual([]);
});

for (const w of [1024, 1440])
  test(`мега-меню ${w}: Enter на «Проекты» → Tab — в панель этой кнопки (2.4.3, ревью core r2 design)`, async ({ page }, info) => {
    only(info, 'chromium-1440', 'webkit-1440');
    await page.setViewportSize({ width: w, height: 900 });
    await visit(page, '/');
    const btns = page.locator('.hdr__item--more[aria-controls]');
    if (!(await btns.count())) notDelivered(page.url(), '.hdr__item--more: нет кнопки мега-меню', 'core'); // шапка — core, не T01
    const n = await btns.count();
    for (let i = 0; i < n; i++) {
      const btn = btns.nth(i);
      if (!(await btn.isVisible())) continue;
      const panel = await btn.getAttribute('aria-controls');
      await btn.focus();
      await page.keyboard.press('Enter');
      await expect(btn, 'Enter раскрывает панель').toHaveAttribute('aria-expanded', 'true');
      await tab(page, info);
      const at = await page.evaluate(() => document.activeElement?.closest('.mega')?.id ?? document.activeElement?.outerHTML.slice(0, 80));
      expect(at, `Tab после Enter на кнопке ${i + 1} — в #${panel}, а не по шапке`).toBe(panel);
      await page.keyboard.press('Escape');
    }
  });

// низ мега-панели в окне на низких ноутбуках (просьба core r2 design): 28 px DemoBar прокруткой панели не доставались
for (const [w, h] of [
  [1024, 700],
  [1180, 740],
] as const)
  test(`мега-меню ${w}×${h}: низ каждой панели в окне`, async ({ page }, info) => {
    only(info, 'chromium-1440');
    await page.setViewportSize({ width: w, height: h });
    await visit(page, 'T29e');
    const btns = page.locator('.hdr__item--more[aria-controls]');
    if (!(await btns.count())) notDelivered(page.url(), '.hdr__item--more: нет кнопки мега-меню', 'core');
    const out: string[] = [];
    for (let i = 0; i < (await btns.count()); i++) {
      const btn = btns.nth(i);
      if (!(await btn.isVisible())) continue;
      await btn.click();
      await expect(btn).toHaveAttribute('aria-expanded', 'true');
      const id = (await btn.getAttribute('aria-controls'))!;
      await page.waitForTimeout(400); // --dur-3 входа панели
      const r = await page.evaluate((x) => {
        const el = document.getElementById(x)!;
        // прокручиваемая панель: низ содержимого достижим прокруткой — меряем её бокс, иначе — бокс панели
        return { bottom: Math.round(el.getBoundingClientRect().bottom), vh: innerHeight };
      }, id);
      if (r.bottom > r.vh) out.push(`#${id}: низ ${r.bottom} > окно ${r.vh}`);
      await page.keyboard.press('Escape');
    }
    expect(out, out[0] ?? '').toEqual([]);
  });

/**
 * CLS без ввода по страницам пути (80 §80.17 п. 11 «CLS = 0»): layout-shift без hadRecentInput копится в sessionStorage
 * (переживает переходы пути), со сдвинутым узлом; WebKit layout-shift не знает — там пусто
 */
function clsRecorder() {
  try {
    if (!PerformanceObserver.supportedEntryTypes?.includes('layout-shift')) return;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
        sources?: { node?: Node | null }[];
      })[]) {
        if (e.hadRecentInput || !e.value) continue;
        const all = JSON.parse(sessionStorage.getItem('qa:cls') ?? '{}') as Record<string, { cls: number; nodes: string[] }>;
        const x = (all[location.pathname] ??= { cls: 0, nodes: [] });
        x.cls += e.value;
        for (const src of e.sources ?? []) {
          const n = src.node instanceof Element ? src.node : src.node?.parentElement;
          if (n)
            x.nodes = [
              ...new Set([...x.nodes, `${n.localName}${n.id ? `#${n.id}` : ''}${n.classList[0] ? `.${n.classList[0]}` : ''}`]),
            ].slice(0, 5);
        }
        sessionStorage.setItem('qa:cls', JSON.stringify(all));
      }
    }).observe({ type: 'layout-shift', buffered: true });
  } catch {
    /* без хранилища — без замера */
  }
}

test('путь без мыши: каталог ЖК → шахматка → лот → запись на показ; CLS без ввода = 0', async ({ page }, info) => {
  await page.addInitScript(clsRecorder);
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
  // Enter с первого раза — отдельный тест каркаса core («клавиатура с первого раза», known.json core); здесь мерим CLS
  // пути, поэтому второй Enter — с предупреждением, а не провал пути (склейка lot + convert + catalog, ревью qa r3 P2-8)
  if (
    !(await expect
      .poll(() => isOpen(page, 'lead'), { timeout: 2_000 })
      .toBe(true)
      .then(
        () => true,
        () => false,
      ))
  ) {
    info.annotations.push({ type: 'warning', description: '#lead открылся со второго Enter (каркас core: «клавиатура с первого раза»)' });
    await page.keyboard.press('Enter');
    await expect.poll(() => isOpen(page, 'lead')).toBe(true);
  }
  await page.waitForTimeout(500); // шторка доехала
  const shifts = await page.evaluate(() => JSON.parse(sessionStorage.getItem('qa:cls') ?? '{}') as Record<string, unknown>);
  expect(shifts, `сдвиги раскладки без ввода на пути (80 §80.17 п. 11): ${JSON.stringify(shifts)}`).toEqual({});
});
