import { describe, expect, it } from 'vitest';
import { contrast, ringBands, ringVerdict, type RingStyle } from './ring-lib.mjs';

const WHITE = [255, 255, 255, 1] as [number, number, number, number];
const INK = [26, 28, 26, 1] as [number, number, number, number];
const CHALK = [250, 248, 243, 1] as [number, number, number, number];
const none: RingStyle = { outlineStyle: 'none', outlineWidth: 0, outlineOffset: 0, outlineColor: INK, shadow: 'none', shadows: [] };

describe('qa/ring-lib: кольцо фокуса ≥ 3 px и ≥ 3:1 (§6.2)', () => {
  it('контраст WCAG: чёрное на белом 21:1, одно и то же — 1:1', () => {
    expect(contrast([0, 0, 0, 1], WHITE)).toBeCloseTo(21, 1);
    expect(contrast(WHITE, WHITE)).toBeCloseTo(1, 5);
  });
  it('кольцо core: outline 2 px белый + тень 5 px тёмная — видимая полоса тени 3 px, годится', () => {
    const f: RingStyle = {
      outlineStyle: 'solid',
      outlineWidth: 2,
      outlineOffset: 0,
      outlineColor: WHITE,
      shadow: 'ink 0 0 0 5px',
      shadows: [{ inset: false, x: 0, y: 0, blur: 0, spread: 5, color: INK }],
    };
    expect(ringBands(f, none).map((b) => [b.kind, b.px])).toEqual([
      ['outline', 2],
      ['shadow', 3],
    ]);
    expect(ringVerdict(f, none, CHALK)).toBeNull();
    // на тёмной поверхности (футер, pine) ink-тень сливается с фоном — видна только белая полоса 2 px: провал (ревью core
    // r1 design; 30 §30.6 обещает «ink 3 px ≥ 3:1 на любом фоне»)
    expect(ringVerdict(f, none, [23, 51, 40, 1])).toMatch(/< 3 px .*outline 2 px \d+\.\d+:1, shadow 3 px 1\.\d+:1/);
    // две полосы, обе заметные на фоне, вместе ≥ 3 px — годится
    const two: RingStyle = { ...f, outlineColor: INK, shadows: [{ ...f.shadows[0], spread: 3.5, color: [120, 30, 30, 1] }] };
    expect(ringVerdict(two, none, CHALK)).toBeNull();
  });
  it('одна полоса 2 px без тени (вкладка, тень перебита своей) — провал', () => {
    const tab = { ...none, outlineStyle: 'solid', outlineWidth: 2, outlineColor: WHITE };
    expect(ringVerdict(tab, none, CHALK)).toMatch(/outline 2 px 1\.\d+:1/);
  });
  it('декоративная тень, которая есть и без фокуса, — не кольцо', () => {
    const card = { ...none, shadow: 'x 0 2px 8px', shadows: [{ inset: false, x: 0, y: 2, blur: 8, spread: 0, color: INK }] };
    expect(ringVerdict(card, card, CHALK)).toMatch(/нет кольца/);
  });
  it('тонкое или бледное кольцо — провал с замером', () => {
    const thin = { ...none, outlineStyle: 'solid', outlineWidth: 2, outlineColor: INK };
    expect(ringVerdict(thin, none, CHALK)).toMatch(/outline 2 px/);
    const pale = { ...none, outlineStyle: 'solid', outlineWidth: 3, outlineColor: [240, 238, 233, 1] as typeof INK };
    expect(ringVerdict(pale, none, CHALK)).toMatch(/< 3:1/);
    // на фото (фон неизвестен) — только толщина
    expect(ringVerdict(pale, none, null)).toBeNull();
  });
  it('размытая тень — не кольцо: blur ≤ 0,5 px ещё полоса, 0,6 px и больше — нет (мутант 0,5 → 50, ревью qa r2 P2-25)', () => {
    const ring = (blur: number): RingStyle => ({
      ...none,
      shadow: `ink 0 0 ${blur}px 4px`,
      shadows: [{ inset: false, x: 0, y: 0, blur, spread: 4, color: INK }],
    });
    expect(ringVerdict(ring(0), none, CHALK)).toBeNull();
    expect(ringVerdict(ring(0.5), none, CHALK)).toBeNull();
    expect(ringVerdict(ring(0.6), none, CHALK)).toMatch(/нет кольца/);
    expect(ringVerdict(ring(8), none, CHALK)).toMatch(/нет кольца/);
  });
  it('внутренняя (inset) тень — не кольцо снаружи', () => {
    const inset = { ...none, shadow: 'inset', shadows: [{ inset: true, x: 0, y: 0, blur: 0, spread: 4, color: INK }] };
    expect(ringVerdict(inset, none, CHALK)).toMatch(/нет кольца/);
  });
});
