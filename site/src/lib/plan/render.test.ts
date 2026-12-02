// Рендер (D77, D90, 30 §30.14.1, 60 §60.9): инлайн ≤ 4 КБ br и ≤ 120 узлов, только классы plan-*, <text> — только
// названия помещений; файл миниатюры — только атрибуты, без текста и мебели; PNG 2000 px; целые координаты.
import { brotliCompressSync } from 'node:zlib';
import * as fontkit from 'fontkit';
import { describe, expect, it } from 'vitest';
import type { PlanFile } from '../../types/catalog.ts';
import { FONT_FILES } from './fonts.ts';
import { planIds, readPlan } from './files.ts';
import { renderPng } from './png.ts';
import { getCatalog, isUnit } from '../catalog/load.ts';
import { rumb, SIDE_OFFSET } from '../catalog/status.ts';
import { OUTDOOR_NAME } from './labels.ts';
import { THUMB_SYMBOL, inlineFs, inlineLabels, mirrorGeometry, renderPlan, roseAngle, thumbSize } from './render.ts';
import { BOX, centerRect, fit, LABEL_PX, OUT_CUT, planInlineRect, planRect, THUMB, viewLevel } from './scale.ts';
import { bbox } from './geometry.ts';

const ids = planIds();
const plan = (id: string) => readPlan(id) as PlanFile;
const levels = ids.flatMap((id) => plan(id).levels.map((g) => [id, g.level] as const));
const nodes = (svg: string) => (svg.match(/<[a-z][a-zA-Z]*/g) ?? []).length;
const br = (s: string) => brotliCompressSync(Buffer.from(s)).length;
const texts = (svg: string) => [...svg.matchAll(/<(?:text|tspan)[^>]*>([^<]+)/g)].map((m) => m[1] as string);

describe.each(levels)('инлайн %s, уровень %i', (id, level) => {
  const svg = renderPlan(plan(id), { mode: 'inline', level, title: 'План', north: 0 });
  it('≤ 120 узлов и ≤ 4 КБ br (D77)', () => {
    expect(nodes(svg)).toBeLessThanOrEqual(120);
    expect(br(svg)).toBeLessThanOrEqual(4096);
  });
  it('role="img" + <title>, только классы plan-*, без style', () => {
    expect(svg).toMatch(
      /^<svg class="plan" viewBox="[-\d ]+" font-size="[\d.]+" role="img" aria-labelledby="(plan-[\w-]+-t)" focusable="false"><title id="\1">План<\/title>/,
    );
    const classes = [...svg.matchAll(/class="([^"]+)"/g)].flatMap((m) => (m[1] as string).split(' '));
    expect(classes.every((c) => c.startsWith('plan'))).toBe(true);
    expect(svg).not.toMatch(/style[=>]/);
  });
  it('подписи — только названия помещений и наружного, номера и размеры (D90: площадей нет)', () => {
    const names = new Set([
      ...plan(id).levels.flatMap((g) => g.rooms.map((r) => r.name)),
      ...plan(id).levels.flatMap((g) => (g.outdoor ?? []).map((o) => OUTDOOR_NAME[o.type])),
    ]);
    for (const t of texts(svg)) {
      const ok =
        names.has(t) || [...names].some((n) => n.startsWith(t) || n.endsWith(t)) || /^\d+$/.test(t) || /^[\d,]+\sм$/.test(t) || t === 'С';
      expect(ok, t).toBe(true);
    }
    expect(svg).not.toContain('м²');
  });
  it('координаты путей — целые (единица 10 мм)', () => {
    for (const m of svg.matchAll(/ d="([^"]+)"/g)) expect(m[1]).not.toMatch(/\d\.\d/);
  });
});

describe('миниатюра /plans/*.svg (30 §30.14.1)', () => {
  it.each(ids)('%s: атрибуты, без текста, мебели, классов и внешних ссылок; размер под бокс 240', (id) => {
    const svg = renderPlan(plan(id), { mode: 'thumb' });
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="[-\d ]+" width="\d+" height="\d+">/);
    expect(svg).not.toMatch(/class=|<text|<style/);
    // рисунок — символ #plan, ссылка — только на него (внешний <use href="/plans/….svg#plan"> у catalog)
    expect([...svg.matchAll(/href="([^"]*)"/g)].map((m) => m[1])).toEqual([`#${THUMB_SYMBOL}`]);
    expect(svg).toMatch(
      new RegExp(
        `<symbol id="${THUMB_SYMBOL}" viewBox="([-\\d ]+)">.*</symbol><use href="#${THUMB_SYMBOL}" x="-?\\d+" y="-?\\d+" width="\\d+" height="\\d+"/></svg>$`,
      ),
    );
    const vb = svg.match(/viewBox="([-\d ]+)"/g) as RegExpMatchArray;
    expect(vb[0]).toBe(vb[1]); // символ и корень — одна система координат
    // мебели нет: файл тот же, что у геометрии без мебели
    const bare = structuredClone(plan(id));
    bare.levels.forEach((g) => (g.furniture = []));
    expect(renderPlan(bare, { mode: 'thumb' })).toBe(svg);
    const { w, h } = thumbSize(plan(id));
    expect(Math.max(w / 240, h / 210)).toBeCloseTo(1, 1);
    // натуральный размер файла — половина бокса: LCP плитки выдачи не больше ≈ 120 × 105 (просьба catalog)
    const [, nw, nh] = svg.match(/width="(\d+)" height="(\d+)"/) as RegExpMatchArray;
    expect(Math.abs(Number(nw) - w / 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(Number(nh) - h / 2)).toBeLessThanOrEqual(1);
    expect(br(svg)).toBeLessThanOrEqual(2048);
  });
});

describe('чертёж лота (ревью plans r1 P1-1, P1-2)', () => {
  const share = (f: PlanFile) => {
    const k = LABEL_PX / inlineFs(f.levels);
    const o = bbox((f.levels[0] as PlanFile['levels'][number]).outline);
    return ((o.x1 - o.x0) * (o.y1 - o.y0) * k * k) / ((BOX.w - 2 * BOX.pad) * (BOX.h - 2 * BOX.pad));
  };
  it.each(ids)('%s: один viewBox и масштаб у всех уровней; контур ≥ 45 % поля бокса у лотов с обрезанным наружным', (id) => {
    const f = plan(id);
    const boxes = f.levels.map((g) => renderPlan(f, { mode: 'inline', level: g.level }).match(/viewBox="([^"]+)"/)?.[1]);
    expect(new Set(boxes).size).toBe(1);
    const cut = f.levels.some((g) => viewLevel(g).cut.some(Boolean));
    expect(share(f)).toBeGreaterThanOrEqual(cut ? 0.45 : 0.35);
  });
  it.each(ids.filter((id) => plan(id).levels.some((g) => (g.outdoor ?? []).some((o) => bbox(o.poly).y1 - bbox(o.poly).y0 > OUT_CUT.min))))(
    '%s: глубокое наружное обрезано до OUT_CUT.keep, дальний край — линия обрыва, подпись на штриховке',
    (id) => {
      const f = plan(id);
      const v = viewLevel(f.levels[0] as PlanFile['levels'][number]);
      const i = v.cut.indexOf(true);
      const b = bbox((v.g.outdoor ?? [])[i]?.poly ?? []);
      expect(Math.min(b.x1 - b.x0, b.y1 - b.y0)).toBe(OUT_CUT.keep);
      const svg = renderPlan(f, { mode: 'inline' });
      expect(svg).toMatch(/<path class="plan-out-l" d="[^"]*L[^"]*"/);
      expect(svg).toContain(`plan-label--out`);
    },
  );
  it.each(ids.filter((id) => plan(id).levels.some((g) => g.outdoor?.length)))(
    '%s: миниатюра — штриховка «/» покрывает наружное целиком',
    (id) => {
      const f = plan(id);
      const svg = renderPlan(f, { mode: 'thumb' });
      const k = fit(planRect(f.levels), THUMB.w, THUMB.h); // px на мм
      const step = 6 / k / 10; // шаг штриховки, единицы
      const d = svg.match(/<path d="([^"]+)" fill="none" stroke="#D2CDC1"/)?.[1] ?? '';
      const segs = [...d.matchAll(/M(-?\d+) (-?\d+)L(-?\d+) (-?\d+)/g)].map(
        (m) => m.slice(1, 5).map(Number) as [number, number, number, number],
      );
      expect(segs.length).toBeGreaterThan(0);
      for (const [x1, y1, x2, y2] of segs) expect(Math.sign(x2 - x1)).toBe(-Math.sign(y2 - y1) || Math.sign(x2 - x1)); // «/»: x растёт — y падает
      const dist = (px: number, py: number) =>
        Math.min(
          ...segs.map(([x1, y1, x2, y2]) => {
            const [dx, dy] = [x2 - x1, y2 - y1];
            const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1)));
            return Math.hypot(px - x1 - t * dx, py - y1 - t * dy);
          }),
        );
      for (const od of viewLevel(f.levels[0] as PlanFile['levels'][number]).g.outdoor ?? []) {
        const b = bbox(od.poly);
        for (let x = b.x0 + 250; x < b.x1 - 250; x += 500)
          for (let y = b.y0 + 250; y < b.y1 - 250; y += 500) expect(dist(x / 10, y / 10), `${id} (${x}, ${y})`).toBeLessThanOrEqual(step);
      }
    },
  );
});

describe('зеркало, роза, детерминизм', () => {
  it('зеркальная: подписи на отражённых местах, петли дверей на горизонтальных стенах меняются', () => {
    const f = plan('L04');
    const a = inlineLabels(f, 1, false).labels.find((l) => l.room === 'kg');
    const b = inlineLabels(f, 1, true).labels.find((l) => l.room === 'kg');
    expect(a && b && a.x + b.x).toBe(8600);
    const g = mirrorGeometry(f.levels[0] as PlanFile['levels'][number], true);
    const src = (f.levels[0] as PlanFile['levels'][number]).openings.filter((o) => o.hinge && o.axis === 'h');
    const dst = g.openings.filter((o) => o.hinge && o.axis === 'h');
    expect(dst.map((o) => o.hinge)).toEqual(src.map((o) => (o.hinge === 'start' ? 'end' : 'start')));
  });
  it('роза: −(азимут + поворот) и у зеркальной — чертёж -m уже отзеркален (ревью plans r1 P1-1)', () => {
    expect(roseAngle(160, 0, false)).toBe(200);
    expect(roseAngle(160, 90, true)).toBe(110);
    expect(roseAngle(120, 0, true)).toBe(roseAngle(120, 0, false));
    expect(roseAngle(0, 0)).toBe(0);
    expect(renderPlan(plan('L03'), { mode: 'inline', north: 200 })).toContain('rotate(200 ');
    expect(renderPlan(plan('L03'), { mode: 'inline' })).not.toContain('plan-rose');
  });
  it('роза согласована с orientation лота: окна чертежа (-m — с зеркалом) по розе дают румбы фасадов (все лоты)', () => {
    const cat = getCatalog();
    const MIR: Readonly<Record<string, string>> = { L: 'R', R: 'L' };
    const units = cat.lots.filter(isUnit);
    expect(units.filter((u) => u.mirrored).length).toBeGreaterThan(100);
    for (const u of units) {
      const b = cat.buildings.find((x) => x.id === u.buildingId);
      const p = cat.projects.find((x) => x.id === u.projectId);
      const az = b?.azimuthDeg ?? (p?.views.azimuthDeg as number);
      const north = roseAngle(az, u.rotationDeg, u.mirrored);
      // верх чертежа смотрит на −north; сторона s чертежа — на −north + SIDE_OFFSET[s]
      const drawn = [...(cat.layouts[u.layoutId]?.win ?? '')].map((c) => (u.mirrored ? (MIR[c] ?? c) : c));
      const rumbs = [...new Set(drawn.map((s) => rumb(-north + (SIDE_OFFSET[s] ?? 0))))].sort();
      expect(rumbs, u.id).toEqual([...new Set(u.orientation)].sort());
    }
  });
  it('повтор — та же строка (мемо по объекту файла)', () => {
    const f = structuredClone(plan('L05'));
    expect(renderPlan(f, { mode: 'inline' })).toBe(renderPlan(structuredClone(f), { mode: 'inline' }));
  });
});

describe('PNG: наружное = геометрия (ревью plans r2 P1-1: файл идёт в YRL, YML и layoutImage без экспликации)', () => {
  /** габариты подпутей «M x y …Z» пути, единицы 10 мм */
  const boxesOf = (d: string) =>
    d
      .split('M')
      .filter(Boolean)
      .map((sub) => {
        const pts: [number, number][] = [];
        let [x, y] = [0, 0];
        for (const m of `M${sub}`.matchAll(/([MLHV])(-?\d+(?:\.\d+)?)(?: (-?\d+(?:\.\d+)?))?/g)) {
          const [a, b] = [Number(m[2]), Number(m[3])];
          if (m[1] === 'H') x = a;
          else if (m[1] === 'V') y = a;
          else [x, y] = [a, b];
          pts.push([x, y]);
        }
        return bbox(pts);
      });
  const deep = ids.filter((id) => plan(id).levels.some((g) => viewLevel(g).cut.some(Boolean)));
  it('глубокое наружное — у 11 планировок (L17, L22, L28–L30, L32, L34, L36–L39)', () => {
    expect(deep).toEqual(['L17', 'L22', 'L28', 'L29', 'L30', 'L32', 'L34', 'L36', 'L37', 'L38', 'L39']);
  });
  it.each(deep)('%s: в PNG наружное целиком, а инлайн и миниатюра — с обрезкой', (id) => {
    const f = plan(id);
    const png = renderPlan(f, { mode: 'png' });
    const fills = [...png.matchAll(/<path d="([^"]+)" fill="url\(#p(\d+)-h\)"\/>/g)];
    expect(fills).toHaveLength(f.levels.filter((g) => g.outdoor?.length).length);
    for (const m of fills) {
      const g = f.levels[Number(m[2]) - 1] as PlanFile['levels'][number];
      const want = (g.outdoor ?? []).map((o) => bbox(o.poly)).map((b) => ({ x0: b.x0 / 10, x1: b.x1 / 10, y0: b.y0 / 10, y1: b.y1 / 10 }));
      expect(boxesOf(m[1] as string)).toEqual(want);
    }
    // масштаб — по полной геометрии: наружное в кадре PNG
    const [vx, vy, vw, vh] = (png.match(/viewBox="([^"]+)"/)?.[1] ?? '').split(' ').map(Number) as [number, number, number, number];
    const full = planRect(f.levels, false);
    expect(vw).toBeGreaterThanOrEqual(Math.round((full.x1 - full.x0) / 10));
    expect(vh).toBeGreaterThanOrEqual(Math.round((full.y1 - full.y0) / 10));
    expect(vx).toBeLessThan(0);
    expect(vy).toBeLessThan(0);
    // инлайн и миниатюра — обрезка остаётся (D77: один масштаб уровней в боксе)
    expect(renderPlan(f, { mode: 'inline' })).toContain('class="plan-out-l"');
    expect(planRect(f.levels)).not.toEqual(full);
  });
});

describe('PNG 2000 px (resvg, TTF Onest)', () => {
  it.each(['L03', 'T01'])('%s: PNG, бо́льшая сторона 2000', (id) => {
    const png = renderPng(plan(id));
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    const w = png.readUInt32BE(16);
    const h = png.readUInt32BE(20);
    expect(Math.max(w, h)).toBe(2000);
  });
});

describe('глифы подписей ⊂ подмножества Onest (30 §30.4.1)', () => {
  it('все символы названий есть в onest-500.ttf и onest-600.ttf', () => {
    const chars = new Set(ids.flatMap((id) => plan(id).levels.flatMap((g) => g.rooms.flatMap((r) => [...r.name]))));
    for (const path of FONT_FILES) {
      const font = fontkit.openSync(path) as fontkit.Font;
      for (const c of [...chars, ...'0123456789,мС'])
        expect(font.hasGlyphForCodePoint(c.codePointAt(0) as number), `${c} в ${path}`).toBe(true);
    }
  });
});

describe('план по центру бокса (ревью сайта r1 desktop P2-19: поля 52 и 17 px — место под размеры слева)', () => {
  it.each(planIds())('%s: поле размеров повторено с другой стороны, насколько бокс 328 × 224 позволяет без потери масштаба', (id) => {
    const f = plan(id);
    const fs = inlineFs(f.levels);
    const [r, core] = [planInlineRect(f.levels, fs), planRect(f.levels)];
    const c = centerRect(r, core);
    const [bw, bh] = [BOX.w - 2 * BOX.pad, BOX.h - 2 * BOX.pad];
    expect(fit(c, bw, bh)).toBeCloseTo(fit(r, bw, bh), 9); // кегль и раскладка подписей — те же
    for (const [a0, a1, c0, c1, max] of [
      [c.x0, c.x1, core.x0, core.x1, bw / fit(r, bw, bh)],
      [c.y0, c.y1, core.y0, core.y1, bh / fit(r, bw, bh)],
    ] as const) {
      const [lo, hi] = [c0 - a0, a1 - c1];
      // симметрично — или упёрлось в бокс
      expect(Math.abs(lo - hi) < 1 || a1 - a0 >= max - 1, id).toBe(true);
    }
    const svg = renderPlan(f, { mode: 'inline' });
    const [vx, , vw] = (svg.match(/viewBox="([^"]+)"/)?.[1] ?? '').split(' ').map(Number) as [number, number, number];
    // L13 (T07 ТЗ 3е-72м): план 0 … 1180 мм·10, размеры слева 66 — справа тоже 66
    if (id === 'L13') expect([vx, vx + vw]).toEqual([-66, 1246]);
  });
});
