// Акции T19, T20 (20 §20.16, 70 §70.6, D54, D83): состояние, порядок, даты предохранителя, строки <dl>, участники
import { describe, expect, it } from 'vitest';
import { getCatalog } from '~/lib/catalog/load';
import { lotsOf } from '~/lib/catalog/indexes';
import {
  chipText,
  listedOffers,
  offerCover,
  offersOf,
  offerDates,
  offersLastEnd,
  offerList,
  offerLots,
  offerPlans,
  offerUnits,
  offerRows,
  offerScope,
  offerState,
  sortOffers,
} from './offers';

const cat = getCatalog();
const byId = (id: string) => cat.offers.find((o) => o.id === id)!;
const P = (id: string, start: string, end: string) => ({ id, start, end });

describe('состояние и порядок', () => {
  it('идёт · скоро · завершена — по датам включительно', () => {
    expect(offerState(P('a', '2026-11-01', '2026-11-30'), '2026-11-01')).toBe('active');
    expect(offerState(P('a', '2026-11-01', '2026-11-30'), '2026-11-30')).toBe('active');
    expect(offerState(P('a', '2026-11-14', '2026-12-15'), '2026-11-13')).toBe('soon');
    expect(offerState(P('a', '2026-10-01', '2026-10-31'), '2026-11-01')).toBe('ended');
  });
  it('идут (раньше кончаются) → скоро (раньше начнутся) → завершены (свежие первыми)', () => {
    const list = [
      P('ended-old', '2026-09-01', '2026-10-05'),
      P('soon-late', '2026-12-01', '2027-01-01'),
      P('active-late', '2026-10-01', '2027-03-31'),
      P('ended-new', '2026-09-01', '2026-10-25'),
      P('soon-early', '2026-11-14', '2026-12-15'),
      P('active-early', '2026-10-01', '2027-03-01'),
    ];
    expect(sortOffers(list, '2026-11-01').map((o) => o.id)).toEqual([
      'active-early',
      'active-late',
      'soon-early',
      'soon-late',
      'ended-new',
      'ended-old',
    ]);
  });
  it('на эпоху 01.11.2026: tz и oy идут, vl — скоро; завершённых нет', () => {
    const { live, ended } = listedOffers(cat);
    expect(live.map((o) => o.id)).toEqual(['tz-terrasy-5', 'oy-parking-30', 'vl-pervye-20']);
    expect(ended).toEqual([]);
  });
});

describe('B15', () => {
  it('без ЖК — все идущие и будущие, с ЖК — только его; не больше limit', () => {
    expect(offersOf(undefined, 3, cat).map((o) => o.id)).toEqual(['tz-terrasy-5', 'oy-parking-30', 'vl-pervye-20']);
    expect(offersOf('tz', 3, cat).map((o) => o.id)).toEqual(['tz-terrasy-5']);
    expect(offersOf('sl', 3, cat)).toEqual([]);
    expect(offersOf(undefined, 1, cat)).toHaveLength(1);
  });
});

describe('обложка OfferCard (90 «Обложки акций», ревью сайта r1 desktop P1-6)', () => {
  it('кадр по теме акции; вне таблицы — {zhk}-EXT', () => {
    expect(['vl-pervye-20', 'tz-terrasy-5', 'oy-parking-30'].map((id) => offerCover(byId(id)))).toEqual(['vl-EXT', 'tz-INT1', 'G-PARK']);
    expect(offerCover({ id: 'x', appliesTo: { projectIds: ['sg'] } })).toBe('sg-EXT');
  });
});

describe('предохранитель дат (D83)', () => {
  it('start — только будущие старты, end — концы идущих и будущих', () => {
    expect(offerDates(cat.offers, '2026-11-01')).toEqual({
      start: ['2026-11-14'],
      end: ['2026-12-15', '2027-03-01', '2027-03-31'],
    });
  });
  it('B15: конец последней показанной акции — для data-end / data-before секции; акций нет — undefined', () => {
    expect(offersLastEnd(undefined, 3, cat)).toBe('2027-03-31');
    expect(offersLastEnd('vl', 3, cat)).toBe('2026-12-15');
    expect(offersLastEnd('sl', 3, cat)).toBeUndefined();
    // дата — в Base dates.end страницы (offerDates тех же акций): иначе предохранитель её не знает
    expect(offerDates(offersOf('vl', 3, cat), cat.asOf).end).toContain(offersLastEnd('vl', 3, cat));
  });
  it('завершённые на сборке дат не дают', () => {
    expect(offerDates([P('tz', '2026-09-01', '2026-10-20')], '2026-11-01')).toEqual({ start: [], end: [] });
  });
  it('чип: после старта — «до {end}», до старта — «с {start}»', () => {
    const vl = byId('vl-pervye-20');
    expect(chipText(vl, 'after')).toBe('−3 % · до 15.12.2026');
    expect(chipText(vl, 'before')).toBe('−3 % · с 14.11.2026');
    expect(chipText(byId('oy-parking-30'), 'after')).toBe('−30 % на машино-место · до 31.03.2027');
  });
});

describe('T20: условия <dl> (70 §70.6.3)', () => {
  it('размер — первой строкой, затем срок, на что, как получить, ограничения, организатор', () => {
    const rows = offerRows(byId('tz-terrasy-5'), cat);
    expect(rows.map((r) => r.dt)).toEqual(['Размер', 'Срок', 'На что', 'Как получить', 'Ограничения', 'Организатор']);
    expect(rows[0]!.dd).toBe('5 % от цены квартиры');
    expect(rows[1]!.dd.replace(/\s/g, ' ')).toBe('С 1 ноября 2026 года по 1 марта 2027 года включительно');
    expect(rows[2]!.dd).toBe('Квартиры с террасой в ЖК «Тихий затон»');
  });
  it('паркинг — «от цены машино-места»; лимит — «Количество — 20 квартир»', () => {
    expect(offerRows(byId('oy-parking-30'), cat)[0]!.dd).toBe('30 % от цены машино-места');
    const vl = offerRows(byId('vl-pervye-20'), cat);
    expect(vl[2]!.dd).toBe('20 квартир 1-й очереди ЖК «Высокий луг» из списка акции');
    expect(vl[4]!.dd).toMatch(/Количество — 20 квартир\.$/);
  });
  it('организатор — юрлицо застройщика ЖК', () => {
    for (const o of cat.offers) {
      const dev = cat.developers.find((d) => d.id === o.organizer)!;
      expect(offerRows(o, cat).at(-1)!.dd).toBe(dev.legalName);
    }
  });
});

describe('T20: участники', () => {
  it('tz — квартиры с террасой: 8 дешёвых свободных, у каждой акция', () => {
    const o = byId('tz-terrasy-5');
    expect(offerScope(o, cat)).toEqual({ kind: 'lots', zhk: 'tz' });
    const lots = offerLots(o, 8, cat);
    const all = lotsOf({ projectId: 'tz' }, cat).filter((u) => u.promoIds.includes(o.id));
    expect(lots).toHaveLength(Math.min(8, all.length));
    expect(lots.length).toBeGreaterThan(0);
    expect(lots.every((l) => l.promo?.slug === 'tz-terrasy-5' && l.outdoor.some((x) => x.type === 'terrace'))).toBe(true);
    expect(lots.map((l) => l.price)).toEqual([...lots.map((l) => l.price)].sort((a, b) => a - b));
  });
  it('vl — presale: планировки без цен со скидкой; oy — паркинг', () => {
    expect(offerScope(byId('vl-pervye-20'), cat)).toEqual({ kind: 'plans', zhk: 'vl' });
    expect(offerPlans(byId('vl-pervye-20'), 6, cat).every((p) => p.state === 'presale')).toBe(true);
    expect(offerScope(byId('oy-parking-30'), cat)).toEqual({ kind: 'parking', zhk: 'oy' });
  });
  it('vl — список акции (10 §10.19): 20 квартир vl-1 flat, первые по цене и id; таблица «дом × этаж»', () => {
    const o = byId('vl-pervye-20');
    const units = offerUnits(o, cat);
    expect(units).toHaveLength(20);
    expect(units.every((u) => u.projectId === 'vl' && u.phaseId === 'vl-1' && u.kind === 'apartment' && u.format === 'flat')).toBe(true);
    const rest = lotsOf({ projectId: 'vl', phaseId: 'vl-1', kind: 'apartment', scope: 'all' }, cat).filter(
      (u) => u.format === 'flat' && !units.includes(u),
    );
    expect(Math.min(...rest.map((u) => u.price))).toBeGreaterThanOrEqual(Math.max(...units.map((u) => u.price)));
    const l = offerList(o, cat)!;
    expect(l.rows.flatMap((r) => r.cells.flat())).toHaveLength(20);
    expect(l.floors).toEqual([...new Set(units.map((u) => u.floor))].sort((a, b) => a - b));
    expect(l.lede).toMatch(/^В акции 20 квартир по планировке «.+» на \d+–\d+ этажах домов [\d, и]+\.$/u);
    expect(l.plans.length).toBeGreaterThan(0);
  });
  it('без limit — списка нет (участники — LotCard по promoIds)', () => {
    expect(offerList(byId('tz-terrasy-5'), cat)).toBeNull();
    expect(offerUnits(byId('oy-parking-30'), cat)).toEqual([]);
  });
});
