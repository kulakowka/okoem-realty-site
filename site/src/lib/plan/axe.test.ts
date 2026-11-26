// axe по инлайн-SVG зоны в настоящем WebKit (SPEC §6.2: теги e2e/axe.ts): схема этажа и блока ТХ в боксах панели
// лота 328 и 755 (ревью plans r1 P1-1: label-content-name-mismatch — «114» + «1к · 47,9 м²» склеивались в «1141к»),
// генплан и локация в боксах 360 и 1104, план — 328 и 755. Страничные правила (landmark, region, h1) — вне фрагмента.
// Нет бинаря WebKit (`npx playwright install webkit`) — тест пропущен.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PlanFile } from '../../types/catalog.ts';
import { getCatalog } from '../catalog/load.ts';
import { readPlan } from './files.ts';
import { floorSvg } from './floor.ts';
import { genplanSvg } from './genplan.ts';
import { GENPLAN_IDS } from './genplan-src.ts';
import { locationSvg } from './location.ts';
import { renderPlan } from './render.ts';

type Page = import('playwright').Page;
const require = createRequire(import.meta.url);
const pw = require('playwright') as typeof import('playwright');
const AXE = (require('axe-core') as { source: string }).source;
const hasWebkit = (() => {
  try {
    return existsSync(pw.webkit.executablePath());
  } catch {
    return false;
  }
})();

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const css = (f: string) => readFileSync(fileURLToPath(new URL(`../../styles/${f}`, import.meta.url)), 'utf8');
const STYLE = [
  'tokens.css',
  'plans/critical/plan.css',
  'plans/floor.css',
  'plans/critical/map.css',
  'plans/critical/genplan.css',
  'plans/critical/location.css',
]
  .map(css)
  .join('\n');

const cat = getCatalog();
/** Этажи с текущим лотом: эталон T08, бронь, широкие ячейки; блоки ТХ — в продаже и presale */
const lotOn = (section: string, floor: number) =>
  cat.lots.find((l) => l.kind === 'apartment' && l.sectionId === section && l.floor === floor && l.hasPage)?.id;
const FLOORS: [string, number, string | undefined][] = [
  ['tz-k4-s3', 4, 'tz-k4-118'],
  ['sl-k1-s1', 2, 'sl-k1-5'],
  ['sl-k2-s2', 2, 'sl-k2-19'],
  ...(['oy-k4-s1', 'sg-k9-s1', 'tz-k1-s1', 'tz-k4-s1'] as const).map((s): [string, number, string | undefined] => [s, 3, lotOn(s, 3)]),
  ['sg-t2', 1, 'sg-t2-1'],
  ['vl-t1', 1, 'vl-t1-2'],
];

interface Case {
  key: string;
  w: number;
  h: number;
  html: string;
}
const cases: Case[] = [
  ...FLOORS.flatMap(([s, f, hl]) =>
    (
      [
        [328, 224],
        [755, 566],
      ] as const
    ).map(([w, h]) => ({ key: `fl ${s}/${f} ${w}`, w, h, html: floorSvg(s, f, hl) })),
  ),
  ...GENPLAN_IDS.flatMap((zk) =>
    (
      [
        [360, 360],
        [1104, 828],
      ] as const
    ).map(([w, h]) => ({ key: `gp ${zk} ${w}`, w, h, html: genplanSvg(zk, { mode: 'inline' }) })),
  ),
  ...(['tz', 'vl'] as const).flatMap((zk) =>
    (
      [
        [360, 270],
        [1104, 473],
      ] as const
    ).map(([w, h]) => ({ key: `loc ${zk} ${w}`, w, h, html: locationSvg(zk, { mode: 'inline' }) })),
  ),
  ...(['L03', 'L36', 'T04'] as const).flatMap((id) =>
    (
      [
        [328, 224],
        [755, 566],
      ] as const
    ).map(([w, h]) => ({
      key: `plan ${id} ${w}`,
      w,
      h,
      html: `<div class="plan-box" style="width:${w}px;aspect-ratio:auto;height:${h}px">${renderPlan(readPlan(id) as PlanFile, { mode: 'inline', level: 1, north: 30 })}</div>`,
    })),
  ),
];

describe.skipIf(!hasWebkit)('axe (WebKit): схема этажа, генплан, локация, план — 0 нарушений', () => {
  let page: Page;
  let close: () => Promise<void>;
  const found = new Map<string, string[]>();
  beforeAll(async () => {
    const browser = await pw.webkit.launch();
    close = () => browser.close();
    page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
    // id у фрагментов уникальны на странице: у одного рисунка в двух боксах — префикс бокса
    const body = cases
      .map(
        (c, i) =>
          `<section id="c${i}" style="width:${c.w}px;height:${c.h}px">${c.html.replace(/(id="|url\(#|aria-labelledby=")/g, `$1c${i}-`)}</section>`,
      )
      .join('');
    await page.setContent(
      `<!doctype html><html lang="ru"><head><title>axe</title><style>${STYLE}</style></head><body><main>${body}</main></body></html>`,
    );
    await page.addScriptTag({ content: AXE });
    const out = await page.evaluate(async (tags) => {
      const res: Record<string, string[]> = {};
      const ax = (
        window as unknown as { axe: { run: (el: Element, o: object) => Promise<{ violations: { id: string; nodes: unknown[] }[] }> } }
      ).axe;
      for (const el of document.querySelectorAll('section')) {
        const r = await ax.run(el, { runOnly: { type: 'tag', values: tags }, rules: { region: { enabled: false } } });
        res[el.id] = r.violations.map((v) => `${v.id}: ${v.nodes.length}`);
      }
      return res;
    }, TAGS);
    cases.forEach((c, i) => found.set(c.key, out[`c${i}`] ?? []));
  }, 180_000);
  afterAll(async () => close?.());

  it.each(cases.map((c) => [c.key]))('%s', (key) => {
    expect(found.get(key)).toEqual([]);
  });
});
