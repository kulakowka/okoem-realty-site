import { describe, expect, it } from 'vitest';
import { plansOf } from '../../lib/catalog/indexes.ts';
import { PROJECT_IDS } from '../../types/catalog.ts';
import { LOTS_MAX, SIMILAR_N, planPage } from './plan-page.ts';

const all = PROJECT_IDS.flatMap((z) => plansOf(z));

describe('planPage (T07, 20 §20.9)', () => {
  it('50 планировок сайта, у каждой модель собирается', () => {
    expect(all).toHaveLength(50);
    for (const p of all) expect(planPage(p.id).plan.id).toBe(p.id);
  });

  it('sale: свободные по цене, затем бронь; «от» = минимум свободных = PlanView.priceFrom', () => {
    const m = planPage('tz-3e-72m');
    expect(m.plan.state).toBe('sale');
    const free = m.lots.filter((v) => v.status === 'free');
    expect(free.length).toBe(m.free);
    expect(free.map((v) => v.price)).toEqual([...free.map((v) => v.price)].sort((a, b) => a - b));
    expect(m.lots.slice(free.length).every((v) => v.status === 'reserved')).toBe(true);
    expect(m.price?.min).toBe(m.plan.priceFrom);
    expect(m.price?.min).toBe(Math.min(...free.map((v) => v.price)));
    expect(m.price?.max).toBe(Math.max(...free.map((v) => v.price)));
    expect(m.shown.length).toBe(Math.min(LOTS_MAX, m.lots.length));
    expect(m.raschet?.price).toBe(m.price?.min);
  });

  it('больше 24 квартир — шахматки корпусов (только опубликованные)', () => {
    const m = planPage('oy-2e-48m');
    expect(m.lots.length).toBeGreaterThan(LOTS_MAX);
    expect(m.chess.length).toBeGreaterThan(0);
    for (const c of m.chess) expect(c.href).toMatch(/^\/zhk\/olhovyy-yar\/shahmatka\/(k\d+\/)?$/);
  });

  it('presale: квартир и брони нет, цена со старта и расчёт есть', () => {
    const m = planPage('vl-3e-64m');
    expect(m.plan.state).toBe('presale');
    expect(m.lots).toEqual([]);
    expect(m.price?.min).toBe(m.plan.priceFrom);
    expect(m.raschet?.queue).toBe('vl-1');
    expect(m.raschet?.installment).toBe(false); // presale — без рассрочки (70 §70.3.1)
    expect(m.queues).toEqual(['vl-1']);
  });

  it('soldout: нет цены и расчёта; B20 — до 4 похожих квартир в продаже (D137 п. 3: меньше — сколько нашлось)', () => {
    for (const id of ['sg-4k-112m', 'sl-penthaus-248m', 'sl-penthaus-318m']) {
      const m = planPage(id);
      expect(m.plan.state).toBe('soldout');
      expect(m.price).toBeNull();
      expect(m.raschet).toBeNull();
      expect(m.similarLots.length, id).toBeLessThanOrEqual(SIMILAR_N);
      expect(m.similarLots.every((v) => v.inSale)).toBe(true);
    }
    expect(planPage('sg-4k-112m').similarLots.length + planPage('sl-penthaus-248m').similarLots.length).toBeGreaterThan(0);
  });

  it('похожие: квартиры — свой ЖК; таунхаусы — все ТХ сайта (50 §50.12), сначала свой ЖК', () => {
    const th = all.filter((p) => p.format === 'townhouse');
    expect(th.length).toBeGreaterThan(2);
    for (const p of th) {
      const s = planPage(p.id).similar;
      expect(s.length, p.id).toBe(Math.min(SIMILAR_N, th.length - 1));
      expect(s.every((x) => x.format === 'townhouse' && x.id !== p.id)).toBe(true);
      const own = s.map((x) => x.zhk.id === p.zhk.id);
      expect(own, p.id).toEqual([...own].sort((a, b) => Number(b) - Number(a)));
    }
    for (const p of all.filter((x) => x.format !== 'townhouse'))
      expect(planPage(p.id).similar.every((x) => x.zhk.id === p.zhk.id && x.format !== 'townhouse')).toBe(true);
  });

  it('этажи и уровни', () => {
    const th = planPage('sg-taunhaus-172m');
    expect(th.levels).toEqual([1, 2]);
    const m = planPage('tz-3e-72m');
    expect(m.floors && m.floors.from <= m.floors.to).toBe(true);
    expect(m.similar.length).toBe(SIMILAR_N);
    expect(m.similar.some((p) => p.id === m.plan.id)).toBe(false);
  });
});
