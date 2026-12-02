// Статусы, паспорт вида и строка вида (10 §10.11–10.12, D48, D66), названия и слаги (D20, D21), слоты карточки.
import { describe, expect, it } from 'vitest';
import {
  bandOf,
  feedBuildingState,
  floorsRange,
  hasPage,
  horizonOf,
  inSale,
  lotSlots,
  noteOf,
  placement,
  planSlug,
  promoChip,
  projectSaleState,
  rumb,
  saleState,
  sectorOf,
  sunHours,
  typo,
  unitName,
  viewLine,
  viewLineKind,
  type SlotLot,
} from './status.ts';
import { readFileSync } from 'node:fs';
import { LAYOUTS } from '../../data/catalog.config.ts';

/** Неразрывные пробелы (U+00A0, U+202F) → обычный: сравниваем текст, набор проверяет format.test (core) */
const sp = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');
const decl = (d: string) => ({ rns: { date: d }, declaration: { date: d }, zos: { date: d }, land: { date: d } });

describe('статусы очередей (10 §10.11)', () => {
  it('saleState: commissioned → built; без декларации → concept; до старта → presale; иначе sale', () => {
    expect(saleState({ state: 'commissioned' }, undefined, '2026-11-01')).toBe('built');
    expect(saleState({ state: 'unfinished' }, undefined, '2026-11-01')).toBe('concept');
    expect(saleState({ state: 'unfinished', salesStart: '2026-11-14' }, decl('2026-10-27'), '2026-11-01')).toBe('presale');
    expect(saleState({ state: 'unfinished', salesStart: '2026-11-14' }, decl('2026-10-27'), '2026-11-14')).toBe('sale');
    expect(saleState({ state: 'unfinished', salesStart: '2024-04-20' }, decl('2026-11-02'), '2026-11-01')).toBe('concept');
  });
  it('статус ЖК — лучший из очередей (D8)', () => {
    expect(projectSaleState(['presale', 'concept'])).toBe('presale');
    expect(projectSaleState(['built', 'built'])).toBe('built');
    expect(projectSaleState(['built', 'sale'])).toBe('sale');
  });
  it('страница лота и «в продаже»: только sale/built, не коммерция', () => {
    expect(hasPage({ kind: 'apartment', status: 'reserved' }, 'built')).toBe(true);
    expect(hasPage({ kind: 'apartment', status: 'free' }, 'presale')).toBe(false);
    expect(hasPage({ kind: 'commercial', status: 'free' }, 'sale')).toBe(false);
    expect(inSale({ status: 'reserved' }, 'sale')).toBe(false);
    expect(inSale({ status: 'free' }, 'sale')).toBe(true);
    expect(feedBuildingState('commissioned')).toBe('hand-over');
  });
  it('feedBuildingState (50 §50.10, D137 п. 7): hand-over — только при РВЭ, квартал ввода не в счёт', () => {
    expect(feedBuildingState('unfinished')).toBe('unfinished');
    expect(feedBuildingState('constructed')).toBe('built');
    expect(feedBuildingState('commissioned')).toBe('hand-over');
    // прошедший квартал ввода без РВЭ — не «сдан» (было hand-over со следующего дня после квартала)
    const late = feedBuildingState as (s: Parameters<typeof feedBuildingState>[0], ...rest: unknown[]) => string;
    expect(late('unfinished', '2026-Q4', '2027-01-01')).toBe('unfinished');
    expect(late('constructed', '2027-Q2', '2027-07-01')).toBe('built');
  });
  it('floorsRange (50 §50.10, D140 п. 2): от нижнего этажа до этаж + уровни − 1 верхнего; одна функция с feeds-assert', () => {
    expect(floorsRange([{ floor: 7, levels: 1 }])).toBe('7');
    expect(
      floorsRange([
        { floor: 3, levels: 1 },
        { floor: 9, levels: 1 },
        { floor: 5, levels: 1 },
      ]),
    ).toBe('3–9');
    expect(floorsRange([{ floor: 1, levels: 3 }])).toBe('1–3'); // ТХ в 3 уровня
    expect(
      floorsRange([
        { floor: 2, levels: 1 },
        { floor: 8, levels: 2 },
      ]),
    ).toBe('2–9'); // двухуровневый пентхаус на 8-м
    expect(floorsRange([{ floor: 4, levels: 0 }, { floor: 4 }])).toBe('4'); // уровней нет — один этаж
    expect(floorsRange([])).toBe('');
  });
  it('promoChip (70 §70.6.2): {end:date} и {start:date} — «01.03.2027»', () => {
    const p = { start: '2026-11-01', end: '2027-03-01' };
    expect(sp(promoChip('−5 % · до {end:date}', p))).toBe('−5 % · до 01.03.2027');
    expect(sp(promoChip('−3 % · с {start:date}', p))).toBe('−3 % · с 01.11.2026');
  });
});

describe('позиция и румбы (10 §10.5)', () => {
  it('placement: первая пара (зеркало, поворот), иначе null', () => {
    expect(placement('T', 'T')).toEqual({ mirrored: false, rotationDeg: 0 });
    expect(placement('TR', 'TL')).toEqual({ mirrored: true, rotationDeg: 0 });
    expect(placement('T', 'B')).toEqual({ mirrored: false, rotationDeg: 180 });
    expect(placement('TRB', 'RBL')).toEqual({ mirrored: false, rotationDeg: 90 });
    expect(placement('TB', 'TB')).toEqual({ mirrored: false, rotationDeg: 0 });
    expect(placement('TR', 'TB')).toBeNull();
  });
  it('rumb', () => {
    expect([rumb(160), rumb(340), rumb(250), rumb(-30), rumb(90)]).toEqual(['Ю', 'С', 'З', 'СЗ', 'В']);
  });
});

describe('паспорт вида (10 §10.12)', () => {
  it('полосы D48: n ≤ 6 — половины, n ≥ 7 — трети, ДнК и ПХ — roof', () => {
    expect([1, 2, 3, 4].map((f) => bandOf(f, 4))).toEqual(['low', 'low', 'high', 'high']);
    expect([1, 2, 3, 4, 5].map((f) => bandOf(f, 5))).toEqual(['low', 'low', 'high', 'high', 'high']);
    expect([1, 3, 4, 6, 7, 9].map((f) => bandOf(f, 9))).toEqual(['low', 'low', 'mid', 'mid', 'high', 'high']);
    expect([2, 3, 5, 6].map((f) => bandOf(f, 7))).toEqual(['low', 'mid', 'mid', 'high']);
    expect(bandOf(5, 4, true)).toBe('roof');
  });
  it('дальность по полосе; нет roof → high', () => {
    expect(horizonOf([1.4, 4, 7], 'mid', { hasMid: true, hasRoof: false })).toBe(4);
    expect(horizonOf([1.4, 4, 7], 'roof', { hasMid: true, hasRoof: false })).toBe(7);
    expect(horizonOf([8, 12, 14], 'roof', { hasMid: false, hasRoof: true })).toBe(14);
    expect(horizonOf([0.05, 0.06], 'roof', { hasMid: false, hasRoof: true })).toBe(0.06);
    expect(() => horizonOf([1], 'high', { hasMid: false, hasRoof: false })).toThrow();
  });
  it('сектор: природа — по полосе, шаг 5°; двор 45, улица 70', () => {
    expect(sectorOf('ravine', 'high', 9, [90, 150])).toBe(150);
    expect(sectorOf('ravine', 'mid', 9, [90, 150])).toBe(120);
    expect(sectorOf('valley', 'roof', 4, [150, 220])).toBe(220);
    expect(sectorOf('forest', 'low', 5, [60, 90])).toBe(60);
    expect(sectorOf('yard', 'high', 9, [90, 150])).toBe(45);
    expect(sectorOf('street', 'low', 9, [90, 150])).toBe(70);
  });
  it('солнце 21 марта (полоса high): Ю 10,8 · ЮВ 8,3 · В 5,4 · Ю + З 10,8; тень low −1,5, mid −0,5', () => {
    expect(sunHours([180], 'high')).toBe(10.8);
    expect(sunHours([135], 'high')).toBe(8.3);
    expect(sunHours([90], 'high')).toBe(5.4);
    expect(sunHours([180, 270], 'high')).toBe(10.8);
    expect(sunHours([160], 'high')).toBe(9.9);
    expect(sunHours([160], 'mid')).toBe(9.4);
    expect(sunHours([340], 'low')).toBe(0);
    expect(sunHours([330], 'high')).toBe(sunHours([330 - 360], 'high'));
  });
  it('note — только при horizonKm < 1', () => {
    const near = { forest: 'Сосны в {m} метрах' };
    expect(noteOf('forest', 0.04, near)).toBe('Сосны в 40 метрах');
    expect(noteOf('yard', 0.05, near)).toBe('Окна во двор');
    expect(noteOf('street', 0.3, near)).toBe('Окна на улицу');
    expect(noteOf('forest', 2.5, near)).toBeNull();
    expect(() => noteOf('park', 0.5, near)).toThrow();
  });
  it('viewLine — эталон на каждой стороне (D66)', () => {
    const v = (side: Parameters<typeof viewLine>[0]['side'], horizonKm: number) => sp(viewLine({ side, horizonKm, sunHoursMarch: 9.4 }));
    expect(v('valley', 12)).toBe('Вид на 12 км');
    expect(v('water', 4)).toBe('Вид на 4 км');
    expect(v('ravine', 3)).toBe('Вид на 3 км');
    expect(v('forest', 0.04)).toBe('Окна на лес');
    expect(v('park', 1.8)).toBe('Окна на парк');
    expect(v('water', 1.4)).toBe('Окна на воду');
    expect(v('ravine', 1.5)).toBe('Окна на овраг');
    expect(v('meadow', 0.4)).toBe('Окна на луг');
    expect(v('valley', 1)).toBe('Окна на долину');
    expect(v('yard', 0.05)).toBe('9,4 ч солнца в марте');
    expect(v('street', 0.8)).toBe('9,4 ч солнца в марте');
    expect(viewLineKind({ side: 'yard', horizonKm: 0.05, sunHoursMarch: 0 })).toBe('sun');
    // D134 п. 12: < 0,5 — «Без прямого солнца в марте», [0,5; 1) — «Меньше 1 ч …», от 1 ч — «{h} ч …»; ветка та же
    const sun = (h: number) => sp(viewLine({ side: 'street', horizonKm: 0.3, sunHoursMarch: h }));
    expect(sun(0)).toBe('Без прямого солнца в марте');
    expect(sun(0.4)).toBe('Без прямого солнца в марте');
    expect(sun(0.5)).toBe('Меньше 1 ч солнца в марте');
    expect(sun(0.9)).toBe('Меньше 1 ч солнца в марте');
    expect(sun(1)).toBe('1 ч солнца в марте');
    expect(sun(1.1)).toBe('1,1 ч солнца в марте');
    expect(viewLine({ side: 'yard', horizonKm: 0.05, sunHoursMarch: 0.6 })).toBe('Меньше 1\u00a0ч солнца в марте');
    expect(viewLineKind({ side: 'street', horizonKm: 0.3, sunHoursMarch: 0.2 })).toBe('sun');
  });
});

describe('названия и слаги (D20, D21)', () => {
  const L = (id: string) => LAYOUTS[id] ?? LAYOUTS.L01!;
  it('название по roomsLegal, евро в скобках', () => {
    expect(unitName(L('L03'))).toBe('1-комнатная (евро-2)');
    expect(unitName(L('L03'), true)).toBe('1-комн. (евро-2)');
    expect(unitName(L('L21'))).toBe('4-комнатная');
    expect(unitName(L('L01'))).toBe('Студия');
    expect(unitName(L('L17'))).toBe('Пентхаус');
    expect(unitName(L('L39'))).toBe('Дом на крыше');
    expect(unitName(L('L37'))).toBe('Сити-вилла');
    expect(unitName(L('T01'))).toBe('Таунхаус');
  });
  it('слаг: {префикс}-{площадь}m', () => {
    expect(planSlug(L('L03'))).toBe('2e-44m');
    expect(planSlug(L('L21'))).toBe('4k-112m');
    expect(planSlug(L('L39'))).toBe('dom-na-kryshe-316m');
    expect(planSlug(L('L01'))).toBe('studiya-34m');
    expect(planSlug(L('L27'))).toBe('5k-182m');
    expect(planSlug(L('T04'))).toBe('taunhaus-284m');
  });
  it('typo: неразрывный дефис и пробел перед м²', () => {
    expect(typo('1-комнатная (евро-2) · 43,8 м²')).toBe('1\u2011комнатная (евро\u20112) · 43,8\u00a0м²');
  });
});

describe('lotSlots', () => {
  const base: SlotLot = {
    kind: 'apartment',
    zhk: { slug: 'tihiy-zaton', name: 'Тихий затон' },
    korpus: 1,
    floors: 9,
    number: 118,
    floor: 5,
    floorTo: null,
    levels: 1,
    area: 64.8,
    plotArea: null,
    price: 19_452_300,
    priceOld: null,
    status: 'reserved',
    saleState: 'sale',
    keysByDdu: '2027-Q3',
    studio: false,
    euro: true,
    rooms: 3,
    roomsLegal: 2,
    format: 'flat',
    planFile: 'tz-3e-64m-m',
    view: { side: 'water', horizonKm: 4, sunHoursMarch: 9.9 },
    finishOption: true,
    promo: null,
  };
  it('строки карточки 30 §30.9.2', () => {
    const s = Object.fromEntries(Object.entries(lotSlots(base)).map(([k, v]) => [k, sp(v)]));
    expect(s.href).toBe('/zhk/tihiy-zaton/kvartira/k1-118/');
    expect(s.title).toBe('2\u2011комнатная (евро\u20113) · 64,8 м²');
    expect(s.titleShort).toBe('2\u2011комн. (евро\u20113) · 64,8 м²');
    expect(s.price).toBe('19 452 300 ₽');
    expect(s.ppm).toBe('300 тыс. ₽/м²');
    expect(s.place).toBe('Тихий затон · корп. 1 · эт. 5/9');
    expect(s.placeRow).toBe('Тихий затон · эт. 5/9');
    expect(s.view).toBe('Вид на 4 км');
    expect(s.keys).toBe('Ключи — III кв. 2027');
    expect([s.status, s.finish, s.promo, s.plan]).toEqual(['Бронь', 'Отделка — опция', '', '/plans/tz-3e-64m-m.svg']);
  });
  it('ТХ: блок, уровни и участок вместо этажа; сданный дом', () => {
    const s = lotSlots({
      ...base,
      kind: 'townhouse',
      korpus: 2,
      levels: 3,
      plotArea: 304,
      format: 'townhouse',
      saleState: 'built',
      keysByDdu: null,
    });
    expect(s.href).toBe('/zhk/tihiy-zaton/taunhaus/t2-118/');
    expect(sp(s.place)).toBe('Тихий затон · блок 2 · 3 уровня · участок 3 сот.');
    expect(s.keys).toBe('Дом сдан');
  });
  it('href и promoHref — буква routes.ts (lotPath, url.offer) на всех лотах и акциях: status.ts routes не импортирует', async () => {
    const { lotPath, url } = await import('../routes.ts');
    const { getCatalog, isUnit } = await import('./load.ts');
    const cat = getCatalog();
    const units = cat.lots.filter(isUnit);
    expect(units.length).toBeGreaterThan(1900);
    for (const u of units) {
      const zhk = cat.projects.find((p) => p.id === u.projectId)!;
      const ref = { zhk: zhk.slug, kind: u.kind, korpus: cat.buildings.find((b) => b.id === u.buildingId)!.n, number: u.number };
      expect(lotSlots({ ...base, ...ref, zhk: { slug: zhk.slug, name: zhk.name } }).href, u.id).toBe(lotPath(ref));
    }
    expect(cat.offers.length).toBeGreaterThan(0);
    for (const o of cat.offers) {
      const promo = { slug: o.id, chip: 'x', end: o.end }; // slug акции = id (lotView)
      expect(lotSlots({ ...base, promo }).promoHref, o.id).toBe(url.offer(o.id));
    }
    expect(readFileSync(new URL('./status.ts', import.meta.url), 'utf8')).not.toMatch(/from '\.\.\/routes/);
  });
});

describe('badgesFor (30 §30.10): ≤ 2, порядок и виды', async () => {
  const { badgesFor, zhkStage } = await import('./status.ts');
  const { dayMonth, quarterText } = await import('../format.ts');
  const lot = (o: Partial<Parameters<typeof badgesFor>[0]['lot'] & object> = {}) => ({
    status: 'free' as const,
    promo: null,
    finish: 'prefinish' as const,
    outdoor: [] as { type: 'loggia' | 'balcony' | 'terrace' | 'garden'; area: number; k: 0 | 0.3 | 0.5 }[],
    ...o,
  });
  it('ЖК: стадия с иконкой → акция', () => {
    expect(badgesFor({ zhk: { saleState: 'built', salesStart: null, keysQuarter: null } }, { promoChip: '−5 % · до 30.11' })).toEqual([
      { kind: 'ok', text: 'Сдан · ключи сразу', icon: 'key-round' },
      { kind: 'promo', text: '−5 % · до 30.11' },
    ]);
    expect(zhkStage({ saleState: 'sale', salesStart: null, keysQuarter: '2027-Q3' })).toEqual({
      kind: 'neutral',
      text: `Строится · ключи с ${quarterText('2027-Q3')}`, // D134 п. 5
      icon: 'hard-hat',
    });
    expect(zhkStage({ saleState: 'presale', salesStart: '2026-11-14', keysQuarter: null })?.kind).toBe('brand');
    // sale со стартом (ZhkView держит его 30 дней) — тот же brand с датой для data-before/after
    expect(zhkStage({ saleState: 'sale', salesStart: '2026-10-20', keysQuarter: '2027-Q3' })).toEqual({
      kind: 'brand',
      text: `Старт продаж · ${dayMonth('2026-10-20')}`, // «20 октября» с неразрывным пробелом
      date: '2026-10-20',
    });
    expect(zhkStage({ saleState: 'built', salesStart: '2026-10-20', keysQuarter: null })?.kind).toBe('ok');
    expect(zhkStage({ saleState: 'concept', salesStart: null, keysQuarter: null })).toBeNull();
  });
  it('лот: бронь — единственный warn; не больше двух; терраса раньше сада', () => {
    const promo = { slug: 'tz-terrasy-5', chip: '−5 % · до 30.11', end: '2026-11-30' };
    const terrace = [{ type: 'terrace' as const, area: 12, k: 0.3 as const }];
    expect(badgesFor({ lot: lot({ status: 'reserved', promo, outdoor: terrace }) })).toEqual([
      { kind: 'warn', text: 'Бронь', icon: 'lock' },
      { kind: 'promo', text: '−5 % · до 30.11' },
    ]);
    expect(badgesFor({ lot: lot({ finish: 'final', outdoor: terrace }) }, { baseFinish: 'prefinish' }).map((b) => b.text)).toEqual([
      'С отделкой',
      'Терраса',
    ]);
    expect(badgesFor({ lot: lot({ finish: 'final' }) }, { baseFinish: 'final' })).toEqual([]);
    expect(badgesFor({ lot: lot() }).every((b) => b.kind !== 'warn')).toBe(true);
  });
});
