import { describe, expect, it } from 'vitest';
import {
  gridArea,
  isRectilinear,
  largestRect,
  makeGrid,
  pointInPoly,
  polyInside,
  polysOverlap,
  rectPoly,
  round2,
  shoelace,
  traceGrid,
  type XY,
} from './geometry.ts';

const L: XY[] = [
  [0, 0],
  [4000, 0],
  [4000, 1000],
  [1000, 1000],
  [1000, 3000],
  [0, 3000],
];

describe('geometry', () => {
  it('шнурование: прямоугольник и Г-образный полигон, мм → м²', () => {
    expect(shoelace(rectPoly({ x0: 250, y0: 250, x1: 5050, y1: 3750 }))).toBe(16.8);
    expect(shoelace(L)).toBe(6);
    expect(round2(43.795)).toBe(43.8);
    expect(round2(12.255)).toBe(12.26);
  });

  it('прямые углы и точка внутри', () => {
    expect(isRectilinear(L)).toBe(true);
    expect(
      isRectilinear([
        [0, 0],
        [10, 5],
        [0, 10],
      ]),
    ).toBe(false);
    expect(pointInPoly([500, 2000], L)).toBe(true);
    expect(pointInPoly([2000, 2000], L)).toBe(false);
  });

  it('пересечение и вложенность: касание по ребру — не пересечение', () => {
    const a = rectPoly({ x0: 0, y0: 0, x1: 100, y1: 100 });
    const b = rectPoly({ x0: 100, y0: 0, x1: 200, y1: 100 });
    const c = rectPoly({ x0: 50, y0: 50, x1: 150, y1: 150 });
    expect(polysOverlap(a, b)).toBe(false);
    expect(polysOverlap(a, c)).toBe(true);
    expect(polyInside(rectPoly({ x0: 100, y0: 100, x1: 900, y1: 900 }), L)).toBe(true);
    expect(polyInside(rectPoly({ x0: 900, y0: 900, x1: 1500, y1: 1500 }), L)).toBe(false);
  });

  it('наибольший прямоугольник Г-образного помещения', () => {
    expect(largestRect(L)).toEqual({ x0: 0, y0: 0, x1: 4000, y1: 1000 });
  });

  it('контуры сжатой сетки: рамка с дырой — два контура, площадь = разность', () => {
    const outer = rectPoly({ x0: 0, y0: 0, x1: 1000, y1: 1000 });
    const hole = rectPoly({ x0: 250, y0: 250, x1: 750, y1: 750 });
    const g = makeGrid([0, 250, 750, 1000], [0, 250, 750, 1000], (c) => pointInPoly(c, outer) && !pointInPoly(c, hole));
    expect(gridArea(g)).toBe(0.75);
    const loops = traceGrid(g);
    expect(loops).toHaveLength(2);
    expect(loops.map((l) => l.length).sort()).toEqual([4, 4]);
    expect(loops.map((l) => shoelace(l)).sort()).toEqual([0.25, 1]);
  });
});
