// Фасеты (20 §20.8.2): счётчик значения — без своей группы, значения — только из данных, ослабления пустой выдачи.
import { describe, expect, it } from 'vitest';
import { ANCHOR, legendAt } from '../legend.ts';
import { clientCatalog } from '../../../scripts/catalog/client-json.ts';
import { loadCatalog } from './load.ts';
import { counts, options, relax } from './facets.ts';
import { select, state } from './filter.ts';
import { decode } from './view.ts';

const c = clientCatalog(loadCatalog(legendAt(ANCHOR)));
const items = decode(c);
const promos = c.dict.pm.map((p) => p[0]);
const tz = items.filter((it) => it.zhk === 'tz');
const ORDER = ['tz', 'oy', 'sg', 'sl'] as const;

describe('counts', () => {
  it('без фильтра: сумма по комнатам = найдено; total = select()', () => {
    const k = counts(items, state(), promos);
    expect(k.total).toBe(select(items, state(), promos).length);
    expect([...k.by.rooms.values()].reduce((a, b) => a + b, 0)).toBe(k.total);
    expect([...k.by.zhk.values()].reduce((a, b) => a + b, 0)).toBe(k.total);
  });
  it('счётчик значения = выдача, если выбрать только его (группа не сужает сама себя)', () => {
    const s = state({ rooms: [2], price: { max: 25e6 } });
    const k = counts(tz, s, promos);
    for (const [v, n] of k.by.rooms) expect(n, `rooms ${v}`).toBe(select(tz, { ...s, rooms: [Number(v)] }, promos).length);
    for (const [v, n] of k.by.korpus) expect(n, `korpus ${v}`).toBe(select(tz, { ...s, korpus: [Number(v)] }, promos).length);
    expect(k.total).toBe(select(tz, s, promos).length);
  });
  it('флаги — с включённым флагом', () => {
    const k = counts(tz, state(), promos);
    expect(k.flags.reserved).toBe(tz.length);
    expect(k.flags.notFirst).toBe(select(tz, state({ notFirst: true }), promos).length);
    expect(k.flags.euro).toBe(select(tz, state({ euro: true }), promos).length);
  });
});

describe('options', () => {
  it('значения области из данных: ТЗ — 6 корпусов, без «Сдан», вода и улица в виде', () => {
    const o = options(tz, promos, ORDER);
    expect(o.zhk).toEqual(['tz']);
    expect(o.korpus).toEqual([1, 2, 3, 4, 5, 6]);
    expect(o.ready).not.toContain('built');
    expect(o.view).toEqual(expect.arrayContaining(['water', 'street']));
    expect(o.view).not.toContain('ravine');
    expect(o.promo.every((p) => p.startsWith('tz-'))).toBe(true);
  });
  it('каталог: ЖК по порядку каркаса, «Сдан» первым', () => {
    const o = options(items, promos, ORDER);
    expect(o.zhk).toEqual(['tz', 'oy', 'sg', 'sl']);
    expect(o.ready[0]).toBe('built');
    expect(o.rooms).toEqual([0, 1, 2, 3, 4]);
  });
  it('пустая область — ошибка сборки', () => expect(() => options([], promos, ORDER)).toThrow());
});

describe('relax', () => {
  it('пустая выдача: ≤ 3 ослабления, сильнейшее первым, каждое даёт лоты', () => {
    const s = state({ rooms: [4], price: { max: 12e6 } });
    expect(select(tz, s, promos)).toHaveLength(0);
    const r = relax(tz, s, promos, ['rooms', 'price']);
    expect(r.map((x) => x.group).sort()).toEqual(['price', 'rooms']);
    expect(r.every((x) => x.n === select(tz, { ...s, ...(x.group === 'rooms' ? { rooms: [] } : { price: {} }) }, promos).length)).toBe(
      true,
    );
    for (let i = 1; i < r.length; i++) expect(r[i - 1]!.n).toBeGreaterThanOrEqual(r[i]!.n);
  });
});
