// Фильтр выдачи (20 §20.8.2, D21, D66, D91): умолчание, пресеты посадочных = landings.json, диапазоны, сортировка.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ANCHOR, legendAt } from '../legend.ts';
import { clientCatalog } from '../../../scripts/catalog/client-json.ts';
import { lotsOf } from './indexes.ts';
import { loadCatalog } from './load.ts';
import { STEP, compare, down, roundRobin, select, state, up, type FilterState } from './filter.ts';
import { presetOf } from './url-state.ts';
import { decode, type Item } from './view.ts';
import type { ProjectId } from '../../types/catalog.ts';

const cat = loadCatalog(legendAt(ANCHOR));
const c = clientCatalog(cat);
const items = decode(c);
const promos = c.dict.pm.map((p) => p[0]);
const run = (s: Partial<FilterState>, scope: readonly Item[] = items) => select(scope, state(s), promos);
const of = (zhk: ProjectId) => items.filter((it) => it.zhk === zhk);

describe('умолчание', () => {
  it('свободные квартиры (без ТХ и брони) = lotsOf() по ЖК', () => {
    for (const z of ['sg', 'sl', 'tz', 'oy'] as const)
      expect(
        run({}, of(z))
          .map((it) => it.id)
          .sort(),
      ).toEqual(
        lotsOf({ projectId: z, kind: 'apartment' }, cat)
          .map((u) => u.id)
          .sort(),
      );
  });
  it('kind=townhouse — только ТХ; status=reserved — бронь в конце', () => {
    expect(run({ kind: 'townhouse' }).every((it) => it.kind === 'townhouse')).toBe(true);
    const all = run({ reserved: true }, of('tz'));
    const k = all.findIndex((it) => it.reserved);
    expect(k).toBeGreaterThan(0);
    expect(all.slice(k).every((it) => it.reserved)).toBe(true);
    expect(all).toHaveLength(of('tz').length);
  });
});

describe('пресеты посадочных = seo/landings.json (D94)', () => {
  const landings = JSON.parse(readFileSync(new URL('../../../seo/landings.json', import.meta.url), 'utf8')) as {
    pages: { path: string; zhk?: ProjectId; facet: string; count: number }[];
  };
  it.each(landings.pages.map((p) => [p.path, p] as const))('%s', (_, p) => {
    const scope = p.zhk ? of(p.zhk) : items;
    expect(run(presetOf(p.facet, c.fam), scope)).toHaveLength(p.count);
  });
});

describe('группы', () => {
  it('комнаты по roomsLegal, «4+», евро', () => {
    expect(run({ rooms: [4] }).every((it) => it.rooms >= 4)).toBe(true);
    expect(run({ rooms: [0] }).every((it) => it.rooms === 0)).toBe(true);
    const euro = run({ rooms: [1], euro: true });
    expect(euro.length).toBeGreaterThan(0);
    expect(euro.every((it) => it.euro && it.rooms === 1)).toBe(true);
  });
  it('спальни (квиз, 80 §80.10): по спальням планировки, «4+» = 4 и больше; = Item.bedrooms строки JSON', () => {
    const two = run({ bedrooms: [2] });
    expect(two.length).toBeGreaterThan(0);
    expect(two.every((it) => it.bedrooms === 2)).toBe(true);
    expect(run({ bedrooms: [4] }).every((it) => it.bedrooms >= 4)).toBe(true);
    const k = c.cols.indexOf('fp');
    for (const it of items) expect(it.bedrooms).toBe(c.dict.fp[c.rows[it.i]?.[k] ?? -1]?.[4]);
  });
  it('шаг грамматики: «от» — вниз, «до» — вверх', () => {
    expect([down(12_350_000, STEP.price), up(18_750_000, STEP.price), down(45.5, STEP.area), up(60.2, STEP.area)]).toEqual([
      12_300_000, 18_800_000, 45, 61,
    ]);
    expect([down(12_300_000, STEP.price), up(12_300_000, STEP.price)]).toEqual([12_300_000, 12_300_000]);
  });
  it('цена, площадь, этаж — границы включительно; не первый, не последний', () => {
    const r = run({ price: { min: 15e6, max: 30e6 }, area: { min: 60 } });
    expect(r.every((it) => it.price >= 15e6 && it.price <= 30e6 && it.area >= 60)).toBe(true);
    const f = run({ floor: { min: 3, max: 9 }, notFirst: true, notLast: true });
    expect(f.every((it) => it.floor >= 3 && it.floor <= 9 && it.top < it.floors)).toBe(true);
    expect(run({ notFirst: true }).some((it) => it.floor === 1)).toBe(false);
  });
  it('отделка: своя или опция ЖК; вид «дальше 5 км»; признаки — ИЛИ', () => {
    expect(run({ finish: ['final'] }, of('tz')).length).toBe(run({}, of('tz')).length); // чистовая у ТЗ — опция
    expect(run({ finish: ['final'] }, of('sl'))).toHaveLength(0);
    expect(run({ view: ['far'] }).every((it) => it.hz > 50)).toBe(true);
    const union = new Set([...run({ feat: ['terrace'] }), ...run({ feat: ['garden'] })].map((it) => it.id));
    expect(run({ feat: ['terrace', 'garden'] })).toHaveLength(union.size);
  });
  it('срок: «Сдан» и год ввода строящейся', () => {
    expect(run({ ready: ['built'] }).every((it) => it.built)).toBe(true);
    expect(run({ ready: ['2028'] }).every((it) => !it.built && it.ready.startsWith('2028'))).toBe(true);
  });
  it('акция — по биту dict.pm; неизвестная — пусто', () => {
    const pm = promos.find((p) => p.startsWith('tz-'));
    expect(pm).toBeDefined();
    expect(run({ promo: pm ?? null }).length).toBeGreaterThan(0);
    expect(run({ promo: 'net-takoy' })).toHaveLength(0);
  });
});

describe('сортировка', () => {
  it.each(['price-asc', 'price-desc', 'area-asc', 'area-desc', 'ppm-asc', 'etazh-desc', 'ready-asc'] as const)('%s — монотонно', (sort) => {
    const r = run({ sort });
    const cmp = compare(sort);
    for (let k = 1; k < r.length; k++) expect(cmp(r[k - 1] as Item, r[k] as Item)).toBeLessThan(0);
  });
  it('T15 без query: 6 самых дешёвых из каждого ЖК по кругу tz, oy, sg, sl', () => {
    const rr = roundRobin(run({}), ['tz', 'oy', 'sg', 'sl'], 6);
    expect(rr).toHaveLength(24);
    expect(rr.slice(0, 4).map((it) => it.zhk)).toEqual(['tz', 'oy', 'sg', 'sl']);
    expect(rr.filter((it) => it.zhk === 'tz').map((it) => it.id)).toEqual(
      run({}, of('tz'))
        .slice(0, 6)
        .map((it) => it.id),
    );
  });
});
