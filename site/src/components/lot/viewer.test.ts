import { describe, expect, it } from 'vitest';
import { MAX, STEP, ZERO, bound, fit, pan, pinch, tap2, wheelK, zoomAt, zoomText } from './viewer.ts';

const f = fit(400, 300, 4 / 3); // план 400 × 300 во весь холст 400 × 300

describe('вьюер плана (40 §40.7.3)', () => {
  it('contain: широкий и высокий план', () => {
    expect(fit(400, 300, 2)).toEqual({ W: 400, H: 300, w: 400, h: 200 });
    expect(fit(400, 300, 0.5)).toEqual({ W: 400, H: 300, w: 150, h: 300 });
  });

  it('масштаб вокруг точки держит точку на месте, s ∈ [1, 4]', () => {
    const z = zoomAt(ZERO, 2, 100, 50);
    expect(z).toEqual({ s: 2, x: -100, y: -50 });
    // точка плана под курсором: (P − t)/s одинакова до и после
    expect((100 - z.x) / z.s).toBe(100);
    expect(zoomAt(z, 10).s).toBe(MAX);
    expect(zoomAt(ZERO, 0.2).s).toBe(1);
  });

  it('кнопки: k = 1,5 и 1/1,5 вокруг центра возвращают в исходное', () => {
    const z = zoomAt(zoomAt(ZERO, STEP), 1 / STEP);
    expect(z.s).toBeCloseTo(1);
    expect(z.x).toBeCloseTo(0);
  });

  it('границы: при s = 1 сдвига нет, при s = 2 — не дальше половины излишка', () => {
    expect(bound(pan(ZERO, 50, -30), f)).toEqual(ZERO);
    expect(bound({ s: 2, x: 900, y: -900 }, f)).toEqual({ s: 2, x: 200, y: -150 });
    expect(bound({ s: 2, x: 10, y: 0 }, fit(400, 300, 0.5))).toEqual({ s: 2, x: 0, y: 0 }); // 2·150 − 400 < 0
  });

  it('двойной тап: к 2,5× в точке, повторный — сброс', () => {
    const z = tap2(ZERO, 40, 0);
    expect(z.s).toBe(2.5);
    expect(z.x).toBe(40 - 40 * 2.5);
    expect(tap2(z, 0, 0)).toEqual(ZERO);
  });

  it('колесо: вниз — меньше, вверх — больше', () => {
    expect(wheelK(100)).toBeLessThan(1);
    expect(wheelK(-100)).toBeGreaterThan(1);
    expect(wheelK(0)).toBe(1);
  });

  it('пинч: пальцы разошлись вдвое — 2×, середина сдвинулась — план за ней', () => {
    const z = pinch(ZERO, { x: -10, y: 0 }, { x: 10, y: 0 }, { x: -20, y: 5 }, { x: 20, y: 5 });
    expect(z.s).toBe(2);
    expect(z.y).toBe(5);
  });

  it('подпись масштаба', () => {
    expect(zoomText(1.5)).toBe('Масштаб 150 %');
  });
});
