// CSS зоны plans: доля инлайна T08 (D129) и слои плана в печати (40 §40.12 п. 9, 30 §30.18; известная запись qa
// `lot.spec` «печать лота» — `g.plan-dims` с opacity 0) и в 1Э ([motion-1e]: поздний catalog.css не запускает переходов,
// интеграция r2). Слои — в настоящем WebKit, как прочие браузерные тесты зоны
// (e2e печати — Chrome): нет бинаря (`npx playwright install webkit`) — браузерная часть пропущена.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';
import { bundle } from 'lightningcss';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PlanFile } from '../../types/catalog.ts';
import { CSS_TARGETS } from '../../../scripts/postbuild.mjs';
import { readPlan } from './files.ts';
import { renderPlan } from './render.ts';

type Page = import('playwright').Page;
const require = createRequire(import.meta.url);
const pw = require('playwright') as typeof import('playwright');
const hasWebkit = (() => {
  try {
    return existsSync(pw.webkit.executablePath());
  } catch {
    return false;
  }
})();

const STYLES = new URL('../../styles/', import.meta.url);
const raw = (f: string) => readFileSync(fileURLToPath(new URL(f, STYLES)), 'utf8');
/** Как у Vite: @import раскрыт, минифицировано lightningcss с целями сборки */
const built = (f: string) => bundle({ filename: fileURLToPath(new URL(f, STYLES)), minify: true, targets: CSS_TARGETS }).code.toString();
const br = (s: string) => brotliCompressSync(Buffer.from(s), { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;

/** D129: доля plans в инлайне T08, Б br */
const PLAN_CSS_MAX = 1_400;

describe('D129: plans/critical/plan.css в инлайне T08', () => {
  const crit = built('plans/critical/plan.css');
  it(`≤ ${PLAN_CSS_MAX} Б br`, () => {
    expect(br(crit)).toBeGreaterThan(600); // файл на месте
    expect(br(crit)).toBeLessThanOrEqual(PLAN_CSS_MAX);
  });
  it('схема этажа (.plan-floor, .plan-fl*) — не в критическом, а в floor.css через index.css (catalog.css)', () => {
    expect(crit).not.toMatch(/\.plan-fl|\.plan-floor/);
    expect(raw('plans/index.css')).toMatch(/@import '\.\/floor\.css';/);
    expect(raw('catalog/catalog.css')).toMatch(/@import '\.\.\/plans\/index\.css';/);
    const idx = built('plans/index.css');
    for (const cls of ['plan-floor', 'plan-fl-c--cur', 'plan-fl-a', 'plan-fl-tb']) expect(idx, cls).toContain(`.${cls}`);
  });
  it('слои плана выключаются visibility; экранная opacity — в критическом под @media screen, переходы — в index.css', () => {
    const SCREEN = '@media screen and (prefers-reduced-motion: no-preference)';
    const src = raw('plans/critical/plan.css').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(src).not.toMatch(/transition/);
    const screen = src.indexOf(SCREEN);
    expect(screen).toBeGreaterThan(0);
    for (const m of src.matchAll(/opacity\s*:/g)) expect(src.lastIndexOf('@media', m.index), `opacity на ${m.index}`).toBe(screen);
    // [motion-1e] (интеграция r2): index.css приходит с catalog.css после отрисовки — значений слоёв он не меняет
    const idx = raw('plans/index.css').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(idx).not.toMatch(/opacity\s*:|visibility\s*:/);
    expect(idx.indexOf(SCREEN)).toBeGreaterThan(0);
    for (const m of idx.matchAll(/transition\s*:/g))
      expect(idx.lastIndexOf('@media', m.index), `transition на ${m.index}`).toBe(idx.indexOf(SCREEN));
  });
});

describe.skipIf(!hasWebkit)('слои плана в WebKit: печать без opacity < 1, переключатели (40 §40.12 п. 9, 40 M13)', () => {
  let page: Page;
  let close: () => Promise<void>;
  let fresh: () => Promise<Page>;
  /** Видимые элементы рисунка с opacity < 1 и состояние слоёв */
  const state = () =>
    page.evaluate(() => {
      const svg = document.querySelector('svg.plan') as SVGSVGElement;
      const cs = (sel: string) => getComputedStyle(svg.querySelector(sel) as Element);
      return {
        faint: [...svg.querySelectorAll('*')]
          .filter((el) => Number(getComputedStyle(el).opacity) < 1 && el.getBoundingClientRect().height > 0)
          .map((el) => `${el.localName}.${[...el.classList].join('.')}`),
        dims: cs('.plan-dims').visibility,
        furn: cs('.plan-furn').visibility,
        dimsText: (svg.querySelector('.plan-dims text') as Element).checkVisibility({ visibilityProperty: true }),
      };
    });
  const set = (name: string, on: boolean) =>
    page.evaluate(
      ([n, v]) => {
        (document.querySelector(`input[name="${n}"]`) as HTMLInputElement).checked = v as boolean;
      },
      [name, on] as const,
    );
  beforeAll(async () => {
    const browser = await pw.webkit.launch();
    close = () => browser.close();
    fresh = () => browser.newPage({ viewport: { width: 800, height: 600 } });
    page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    const css = [
      raw('tokens.css'),
      raw('plans/critical/plan.css'),
      raw('plans/index.css').replace(/@import [^;]+;/, ''),
      raw('plans/floor.css'),
    ];
    const svg = renderPlan(readPlan('L03') as PlanFile, { mode: 'inline', level: 1, north: 30 });
    await page.setContent(
      `<!doctype html><html lang="ru"><head><title>слои</title><style>${css.join('\n')}</style></head><body><main>` +
        `<div class="plan-box" style="width:755px"><input type="checkbox" name="plan-furn" checked><input type="checkbox" name="plan-dims">${svg}</div>` +
        '</main></body></html>',
    );
  }, 60_000);
  afterAll(async () => close?.());

  it('печать: размеры выключены — visibility, нет opacity < 1; включены — на листе', async () => {
    await page.emulateMedia({ media: 'print', reducedMotion: 'no-preference' });
    await set('plan-dims', false);
    expect(await state()).toEqual({ faint: [], dims: 'hidden', furn: 'visible', dimsText: false });
    await set('plan-dims', true);
    expect(await state()).toMatchObject({ faint: [], dims: 'visible', dimsText: true });
    await set('plan-furn', false);
    expect(await state()).toMatchObject({ faint: [], furn: 'hidden' });
    await set('plan-furn', true);
  });
  it('экран: выключенный слой скрыт (visibility) и прозрачен; reduce — без прозрачности', async () => {
    await page.emulateMedia({ media: 'screen', reducedMotion: 'no-preference' });
    await set('plan-dims', false);
    await set('plan-furn', true);
    await page.waitForTimeout(400); // --dur-2 и allow-discrete
    const off = await state();
    expect(off).toMatchObject({ dims: 'hidden', furn: 'visible', dimsText: false });
    expect(off.faint).toEqual(['g.plan-dims']); // затухание M13: на экране выключенный слой ещё и прозрачен
    await page.emulateMedia({ media: 'screen', reducedMotion: 'reduce' });
    await set('plan-furn', false);
    expect(await state()).toMatchObject({ faint: [], dims: 'hidden', furn: 'hidden' });
    await set('plan-furn', true);
  });
  it('[motion-1e]: index.css (catalog.css) после отрисовки не запускает переходов; затухание — по вводу', async () => {
    const p = await fresh();
    try {
      await p.emulateMedia({ media: 'screen', reducedMotion: 'no-preference' });
      const svg = renderPlan(readPlan('L03') as PlanFile, { mode: 'inline', level: 1, north: 30 });
      await p.setContent(
        `<!doctype html><html lang="ru"><head><title>1Э</title><style>${raw('tokens.css')}\n${raw('plans/critical/plan.css')}</style></head>` +
          `<body><main><div class="plan-box" style="width:328px"><input type="checkbox" name="plan-furn" checked>` +
          `<input type="checkbox" name="plan-dims">${svg}</div></main></body></html>`,
      );
      const started = () => p.evaluate(() => (window as unknown as { __t: string[] }).__t);
      await p.evaluate(async () => {
        const w = window as unknown as { __t: string[] };
        w.__t = [];
        addEventListener(
          'transitionstart',
          (e) => w.__t.push(`${(e.target as Element).localName}.${(e.target as Element).classList[0]} ${e.propertyName}`),
          true,
        );
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      });
      await p.addStyleTag({ content: raw('plans/index.css').replace(/@import [^;]+;/, '') });
      await p.waitForTimeout(300);
      expect(await started()).toEqual([]);
      await p.evaluate(() => {
        (document.querySelector('input[name="plan-dims"]') as HTMLInputElement).checked = true;
      });
      await p.waitForTimeout(300);
      expect(await started()).toContain('g.plan-dims opacity');
    } finally {
      await p.close();
    }
  });
});
