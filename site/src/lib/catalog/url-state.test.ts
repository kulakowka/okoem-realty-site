// URL-состояние (20 §20.8.3, 50 §50.2): разбор и нормализация, пресеты, уход с посадочной, подписи, carry.
import { describe, expect, it } from 'vitest';
import { state } from './filter.ts';
import { activeGroups, carryQuery, clearGroup, fromSearch, groupText, leavePreset, presetOf, roomsText, search } from './url-state.ts';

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
      { path: '/zhk/tihiy-zaton/kvartiry/2-komnatnye/', facet: '2-komnatnye' },
      { path: '/zhk/tihiy-zaton/kvartiry/3-komnatnye/', facet: '3-komnatnye' },
    ],
    fam: FAM,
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

describe('подписи и группы', () => {
  it('комнаты', () => {
    expect(roomsText([2, 3])).toBe('2–3 комн.');
    expect(roomsText([0, 1, 3])).toBe('Студия, 1, 3 комн.');
    expect(roomsText([3, 4])).toBe('от 3 комн.');
    expect(roomsText([4])).toBe('4+ комн.');
    expect(roomsText([0])).toBe('Студия');
  });
  it('цена, площадь, этаж', () => {
    expect(groupText(state({ price: { max: 30e6 } }), 'price')).toBe('до 30 млн ₽');
    expect(groupText(state({ price: { min: 15.5e6, max: 30e6 } }), 'price')).toBe('15,5–30 млн ₽');
    expect(groupText(state({ area: { min: 60 } }), 'area')).toBe('от 60 м²');
    expect(groupText(state({ floor: { min: 3, max: 9 }, notLast: true }), 'floor')).toBe('Этаж 3–9, не последний');
    expect(groupText(state({ notFirst: true }), 'floor')).toBe('Не первый');
    expect(groupText(state(), 'price')).toBeNull();
  });
  it('активные группы — относительно пресета; сброс группы — до пресета', () => {
    const preset = presetOf('2-komnatnye', FAM);
    const s = state({ ...preset, korpus: [4], notFirst: true });
    expect(activeGroups(s, preset)).toEqual(['korpus', 'floor']);
    expect(clearGroup(s, 'floor', preset).notFirst).toBe(false);
    expect(clearGroup(state({ rooms: [3] }), 'rooms', preset).rooms).toEqual([2]);
  });
});

describe('carry', () => {
  it('JSON ссылки → валидный query; мусор — пусто', () => {
    expect(carryQuery('{"korpus":"4","foo":"1","price":"-30"}')).toEqual({ korpus: '4', price: '-30' });
    expect(carryQuery('не json')).toEqual({});
    expect(carryQuery(null)).toEqual({});
  });
});
