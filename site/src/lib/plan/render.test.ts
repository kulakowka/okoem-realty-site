// Рендер (D77, D90, 30 §30.14.1, 60 §60.9): инлайн ≤ 4 КБ br и ≤ 120 узлов, только классы plan-*, <text> — только
// названия помещений; файл миниатюры — только атрибуты, без текста и мебели; PNG 2000 px; целые координаты.
import { brotliCompressSync } from 'node:zlib';
import * as fontkit from 'fontkit';
import { describe, expect, it } from 'vitest';
import type { PlanFile } from '../../types/catalog.ts';
import { FONT_FILES } from './fonts.ts';
import { planIds, readPlan } from './files.ts';
import { renderPng } from './png.ts';
import { THUMB_SYMBOL, inlineLabels, mirrorGeometry, renderPlan, roseAngle, thumbSize } from './render.ts';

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
      /^<svg class="plan" viewBox="[-\d ]+" role="img" aria-labelledby="(plan-[\w-]+-t)" focusable="false"><title id="\1">План<\/title>/,
    );
    const classes = [...svg.matchAll(/class="([^"]+)"/g)].flatMap((m) => (m[1] as string).split(' '));
    expect(classes.every((c) => c.startsWith('plan'))).toBe(true);
    expect(svg).not.toMatch(/style[=>]/);
  });
  it('подписи — только названия помещений, номера и размеры (D90: площадей нет)', () => {
    const names = new Set(plan(id).levels.flatMap((g) => g.rooms.map((r) => r.name)));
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
  it('роза: −(азимут + поворот), у зеркальной — со знаком плюс', () => {
    expect(roseAngle(160, 0, false)).toBe(200);
    expect(roseAngle(160, 90, true)).toBe(250);
    expect(renderPlan(plan('L03'), { mode: 'inline', north: 200 })).toContain('rotate(200 ');
    expect(renderPlan(plan('L03'), { mode: 'inline' })).not.toContain('plan-rose');
  });
  it('повтор — та же строка (мемо по объекту файла)', () => {
    const f = structuredClone(plan('L05'));
    expect(renderPlan(f, { mode: 'inline' })).toBe(renderPlan(structuredClone(f), { mode: 'inline' }));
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
