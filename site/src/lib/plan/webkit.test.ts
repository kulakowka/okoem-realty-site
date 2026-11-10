// Инлайн-план в WebKit (ревью plans r1 P0-1): WebKit не знает transform-box: fill-box у <text> и масштабировал
// подписи к началу координат — «Спальня» уезжала в кухню. Подписи и числа размеров теперь — <text> в группе
// translate(центр). Проверка в настоящем WebKit (Playwright): центр каждой видимой подписи — внутри
// своего помещения (наружного) при боксах 288, 328, 440, 512, 656, 755 (--plan-k 1,16 · 1 · 0,8 · 0,62 · 0,52 · 0,45),
// круг номера — целиком в помещении (своём или на выноске — в помещении-хозяине; ревью plans r1 P2-1 от 10.11), центр
// числа размера — у своей точки; выноска — ≤ 40 px на экране и через одну стену (isPointInFill path.plan-wall, ревью
// plans r2 P1 от 10.11).
// Нет бинаря WebKit (`npx playwright install webkit`) — тест пропущен.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PlanFile } from '../../types/catalog.ts';
import { bbox, largestRect, type Rect } from './geometry.ts';
import { planIds, readPlan } from './files.ts';
import { outdoorId } from './labels.ts';
import { inlineLabels, mirrorGeometry, renderPlan } from './render.ts';
import { PLAN_K, viewLevel } from './scale.ts';

type Browser = import('playwright').Browser;
const require = createRequire(import.meta.url);
const pw = require('playwright') as typeof import('playwright');
const hasWebkit = (() => {
  try {
    return existsSync(pw.webkit.executablePath());
  } catch {
    return false;
  }
})();

const CSS = readFileSync(fileURLToPath(new URL('../../styles/plans/critical/plan.css', import.meta.url)), 'utf8');
/** бокс → --plan-k: контейнер — content-box (поле 16) */
const BOXES = [
  [288, PLAN_K[0]],
  [328, PLAN_K[1]],
  [440, PLAN_K[2]],
  [512, PLAN_K[3]],
  [656, PLAN_K[4]],
  [755, PLAN_K[5]],
] as const;
const cases = planIds().flatMap((id) => (readPlan(id) as PlanFile).levels.map((g) => ({ id, level: g.level, mirrored: false })));
cases.push({ id: 'L04', level: 1, mirrored: true });

interface Shot {
  labels: [number, number][];
  /** круги номеров: габарит на экране → единицы viewBox */
  marks: [number, number, number, number][];
  /** номера без круга (последний вариант): центр */
  nums: [number, number][];
  dims: { at: [number, number]; c: [number, number] }[];
  /** выноски номеров: длина на экране, px, и сколько раз линия входит в заливку path.plan-wall */
  leads: { len: number; walls: number }[];
}

describe.skipIf(!hasWebkit)('WebKit: подписи плана на месте при --plan-k 1,16 · 1 · 0,8 · 0,62 · 0,52 · 0,45', () => {
  let browser: Browser;
  const shots = new Map<string, Shot>();
  beforeAll(async () => {
    browser = await pw.webkit.launch();
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    const boxes = cases
      .flatMap((c) =>
        BOXES.map(
          ([w]) =>
            `<div class="plan-box" data-key="${c.id}-${c.level}-${c.mirrored ? 'm' : ''}-${w}" style="width:${w}px">` +
            renderPlan(readPlan(c.id) as PlanFile, { mode: 'inline', level: c.level, mirrored: c.mirrored, north: 30 }).replace(
              /aria-labelledby="[^"]+"/,
              '',
            ) +
            '</div>',
        ),
      )
      .join('');
    await page.setContent(`<style>:root{--space-4:16px;--plan-k:1}body{margin:0}${CSS}</style>${boxes}`);
    const out = await page.evaluate(() => {
      const res: Record<string, Shot> = {};
      // центр bbox на экране → единицы viewBox
      const toUser = (svg: SVGSVGElement, r: DOMRect): [number, number] => {
        const p = new DOMPoint(r.x + r.width / 2, r.y + r.height / 2).matrixTransform((svg.getScreenCTM() as DOMMatrix).inverse());
        return [p.x, p.y];
      };
      for (const box of document.querySelectorAll<HTMLElement>('.plan-box')) {
        const svg = box.querySelector('svg') as SVGSVGElement;
        const visible = (sel: string) =>
          [...svg.querySelectorAll<SVGTextElement>(sel)]
            .filter((t) => getComputedStyle(t).display !== 'none')
            .map((t) => toUser(svg, t.getBoundingClientRect()));
        const labels = visible('text.plan-label');
        const nums = visible('text.plan-num');
        const marks = [...svg.querySelectorAll<SVGGElement>('g.plan-mark')]
          .filter((g) => getComputedStyle(g).display !== 'none')
          .map((g) => {
            const r = (g.querySelector('circle') as SVGCircleElement).getBoundingClientRect();
            const m = (svg.getScreenCTM() as DOMMatrix).inverse();
            const a = new DOMPoint(r.x, r.y).matrixTransform(m);
            const b = new DOMPoint(r.x + r.width, r.y + r.height).matrixTransform(m);
            return [a.x, a.y, b.x, b.y] as [number, number, number, number];
          });
        const dims = [...svg.querySelectorAll<SVGTextElement>('.plan-dims text')].map((t) => {
          const m = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(t.parentElement?.getAttribute('transform') ?? '') as RegExpExecArray;
          return { at: [Number(m[1]), Number(m[2])] as [number, number], c: toUser(svg, t.getBoundingClientRect()) };
        });
        // выноска — подпуть «M x y» + V/H/L; точка на конце — подпуть с дугами (пропуск)
        const wall = svg.querySelector('path.plan-wall') as SVGPathElement;
        const ctm = svg.getScreenCTM() as DOMMatrix;
        const leads = [...svg.querySelectorAll<SVGPathElement>('path.plan-lead')]
          .filter((p) => getComputedStyle(p).display !== 'none')
          .flatMap((p) =>
            (p.getAttribute('d') ?? '')
              .split('M')
              .filter((sub) => sub && !sub.includes('a'))
              .map((sub) => {
                const [x0, y0, cmd, ...rest] = sub.match(/-?[\d.]+|[VHL]/g) as string[];
                const [a, b] = [Number(x0), Number(y0)];
                const n = rest.map(Number);
                const end = cmd === 'V' ? [a, n[0]] : cmd === 'H' ? [n[0], b] : [n[0], n[1]];
                const [c, d] = end as [number, number];
                const s0 = new DOMPoint(a, b).matrixTransform(ctm);
                const s1 = new DOMPoint(c, d).matrixTransform(ctm);
                let walls = 0;
                let inside = false;
                for (let i = 0; i <= 200; i++) {
                  const pt = svg.createSVGPoint();
                  pt.x = a + ((c - a) * i) / 200;
                  pt.y = b + ((d - b) * i) / 200;
                  const w = wall.isPointInFill(pt);
                  if (w && !inside) walls++;
                  inside = w;
                }
                return { len: Math.hypot(s1.x - s0.x, s1.y - s0.y), walls };
              }),
          );
        res[box.dataset.key as string] = { labels, marks, nums, dims, leads };
      }
      return res;
    });
    for (const [k, v] of Object.entries(out)) shots.set(k, v);
  }, 180_000);
  afterAll(async () => browser?.close());

  describe.each(cases)('$id, уровень $level, зеркало $mirrored', ({ id, level, mirrored }) => {
    const f = readPlan(id) as PlanFile;
    const g = mirrorGeometry(viewLevel(f.levels.find((x) => x.level === level) as PlanFile['levels'][number]).g, mirrored);
    const lab = inlineLabels(f, level, mirrored);
    const areaOf = (room: string): Rect => {
      const r = g.rooms.find((x) => x.id === room);
      if (r) return largestRect(r.poly);
      const i = (g.outdoor ?? []).findIndex((_, j) => outdoorId(j) === room);
      return bbox((g.outdoor ?? [])[i]?.poly ?? []);
    };
    it.each(BOXES)('бокс %i (k = %s): центр подписи — в своём помещении, число размера — у своей линии', (w, k) => {
      const shot = shots.get(`${id}-${level}-${mirrored ? 'm' : ''}-${w}`) as Shot;
      const bit = 1 << PLAN_K.indexOf(k);
      const visible = lab.labels.filter((l) => l.show & bit);
      expect(shot.labels).toHaveLength(visible.length);
      visible.forEach((l, i) => {
        const [x, y] = (shot.labels[i] as [number, number]).map((v) => v * 10); // единица viewBox — 10 мм
        const a = areaOf(l.room);
        expect(x > a.x0 && x < a.x1 && y > a.y0 && y < a.y1, `${l.room} (${Math.round(x)}, ${Math.round(y)})`).toBe(true);
      });
      // круг номера (один размер на план) — внутри помещения, где стоит: своего или хозяина выноски
      const marks = lab.markers.filter((m) => !m.plain && m.show & bit);
      expect(shot.marks).toHaveLength(marks.length);
      marks.forEach((m, i) => {
        const [x0, y0, x1, y1] = (shot.marks[i] as number[]).map((v) => v * 10);
        const a = areaOf(m.host ?? m.room);
        const tol = 15; // мм: сглаживание bbox круга
        expect(x0 > a.x0 - tol && x1 < a.x1 + tol && y0 > a.y0 - tol && y1 < a.y1 + tol, `${m.room} № ${m.n}`).toBe(true);
      });
      // номер без круга — в своём помещении
      const nums = lab.markers.filter((m) => m.plain && m.show & bit);
      expect(shot.nums).toHaveLength(nums.length);
      nums.forEach((m, i) => {
        const [x, y] = (shot.nums[i] as [number, number]).map((v) => v * 10);
        const a = areaOf(m.room);
        expect(x > a.x0 && x < a.x1 && y > a.y0 && y < a.y1, `${m.room} № ${m.n}`).toBe(true);
      });
      for (const d of shot.dims) expect(Math.hypot(d.c[0] - d.at[0], d.c[1] - d.at[1])).toBeLessThan(lab.fs / 10);
      // выноска (ревью plans r2 P1 от 10.11): одна на номер, ≤ 40 px на экране, не больше одной стены
      expect(shot.leads).toHaveLength(lab.markers.filter((m) => m.lead && m.show & bit).length);
      for (const l of shot.leads) {
        expect(l.len).toBeLessThanOrEqual(40);
        expect(l.walls).toBeLessThanOrEqual(1);
      }
    });
  });
});
