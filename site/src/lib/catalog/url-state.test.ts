// URL-состояние (20 §20.8.3, 50 §50.2): разбор и нормализация, пресеты, уход с посадочной, группы, carry {path, q}.
import { describe, expect, it } from 'vitest';
import { state } from './filter.ts';
import { activeGroups, carryQuery, clearGroup, fromSearch, leavePreset, presetOf, search } from './url-state.ts';

const FAM = 18_750_000;

describe('query ↔ состояние', () => {
  it('эталон 20 §20.8.3 и T15q', () => {
    const s = fromSearch('?view=far&price=-30&rooms=3,2&zhk=tz,oy');
    expect([s.zhk, s.rooms, s.price, s.view]).toEqual([['tz', 'oy'], [3, 2], { max: 30e6 }, ['far']]);
    expect(search(s)).toBe('zhk=oy,tz&rooms=2,3&price=-30&view=far');
    expect(fromSearch('?zhk=tz&rooms=2')).toMatchObject({ zhk: ['tz'], rooms: [2], sort: 'price-asc' });
  });
  it('идемпотентно; умолчания, мусор и рекламные ключи — прочь', () => {
    const q =
      'price=15.5-30&area=60-&etazh=3-9,not-last&ready=2027,built&feat=two-baths,terrace&sort=price-asc&kind=flat&utm_source=x&foo=1';
    const once = search(fromSearch(q));
    expect(once).toBe('price=15.5-30&area=60-&etazh=3-9,not-last&ready=2027,built&feat=terrace,two-baths');
    expect(search(fromSearch(once))).toBe(once);
    expect(fromSearch('?feat=two-baths').feat).toEqual(['twoBaths']);
    expect(fromSearch('?price=abc&rooms=9').rooms).toEqual([]);
  });
  it('этаж «от» без «до» пишется полным диапазоном грамматики', () => {
    expect(search(state({ floor: { min: 3 } }))).toBe('etazh=3-99');
  });
  it('сортировка страницы по умолчанию не пишется', () => {
    expect(search(state({ sort: 'area-asc' }), { sort: 'area-asc' })).toBe('');
    expect(search(state({ sort: 'area-asc' }))).toBe('sort=area-asc');
  });
  it('пресет посадочной не пишется и восстанавливается из пути', () => {
    const preset = presetOf('2-komnatnye', FAM);
    expect(search(state({ ...preset, korpus: [4] }), { preset })).toBe('korpus=4');
    expect(fromSearch('?korpus=4', { preset }).rooms).toEqual([2]);
    expect(search(state(presetOf('pod-semeynuyu-ipoteku', FAM)), { preset: presetOf('pod-semeynuyu-ipoteku', FAM) })).toBe('');
  });
});

describe('уход с посадочной (20 §20.8.3)', () => {
  const page = {
    preset: presetOf('2-komnatnye', FAM),
    parent: '/zhk/tihiy-zaton/kvartiry/',
    landings: [
      { path: '/zhk/tihiy-zaton/kvartiry/2-komnatnye/', p: presetOf('2-komnatnye', FAM) },
      { path: '/zhk/tihiy-zaton/kvartiry/3-komnatnye/', p: presetOf('3-komnatnye', FAM) },
    ],
    ctx: {},
  };
  it('пресет на месте — остаёмся', () => expect(leavePreset(state({ rooms: [2], korpus: [1] }), page)).toBeNull());
  it('новое значение с посадочной — на неё, прочие фильтры — query', () =>
    expect(leavePreset(state({ rooms: [3], korpus: [1] }), page)).toBe('/zhk/tihiy-zaton/kvartiry/3-komnatnye/?korpus=1'));
  it('без посадочной — к родителю со всем состоянием', () => {
    expect(leavePreset(state({ rooms: [2, 3] }), page)).toBe('/zhk/tihiy-zaton/kvartiry/?rooms=2,3');
    expect(leavePreset(state(), page)).toBe('/zhk/tihiy-zaton/kvartiry/');
  });
});

describe('группы', () => {
  it('активные группы — относительно пресета; сброс группы — до пресета', () => {
    const preset = presetOf('2-komnatnye', FAM);
    const s = state({ ...preset, korpus: [4], notFirst: true });
    expect(activeGroups(s, preset)).toEqual(['korpus', 'floor']);
    expect(clearGroup(s, 'floor', preset).notFirst).toBe(false);
    expect(clearGroup(state({ rooms: [3] }), 'rooms', preset).rooms).toEqual([2]);
  });
});

describe('carry {path, q} (20 §20.21)', () => {
  const at = '/zhk/tihiy-zaton/kvartiry/';
  it('только свой путь; q — строка или объект data-carry; невалидное отброшено', () => {
    expect(carryQuery(JSON.stringify({ path: at, q: 'korpus=4&foo=1&price=-30' }), at)).toEqual({ korpus: '4', price: '-30' });
    expect(carryQuery(JSON.stringify({ path: at, q: { korpus: 4 } }), at)).toEqual({ korpus: '4' });
    expect(carryQuery(JSON.stringify({ path: '/kvartiry/', q: 'korpus=4' }), at)).toBeNull();
    expect(carryQuery(JSON.stringify({ path: at, q: 'rooms=9' }), at)).toBeNull();
  });
  it('мусор и пусто — null', () => {
    expect(carryQuery('не json', at)).toBeNull();
    expect(carryQuery(null, at)).toBeNull();
    expect(carryQuery('{"korpus":"4"}', at)).toBeNull();
  });
});
