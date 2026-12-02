import { describe, expect, it } from 'vitest';
import { plansOf, zhkView } from '../../lib/catalog/indexes.ts';
import { finishLabel } from '../../lib/catalog/load.ts';
import { PROJECT_IDS, type PlanView } from '../../types/catalog.ts';
import {
  compositionText,
  areaNote,
  dotNb,
  faqRefs,
  finishText,
  freeText,
  groupsOf,
  lotNo,
  lotsWhat,
  placesText,
  planFeatures,
  plansMix,
  plansText,
  roomGroup,
  similarPlans,
  sortPlans,
  surfaceAt,
  typeHero,
  typeLanding,
  typeset,
  wordCount,
} from './plans.ts';

const plan = (o: Partial<PlanView>): PlanView =>
  ({
    id: 'tz-x',
    studio: false,
    roomsLegal: 2,
    format: 'flat',
    state: 'sale',
    areaNominal: 60,
    euro: false,
    features: [],
    outdoor: [],
    bathrooms: 1,
    bedrooms: 2,
    levels: 1,
    priceFrom: 1e7,
    freeCount: 1,
    ...o,
  }) as PlanView;

describe('группы комнат (D21)', () => {
  it('студия, комнаты по roomsLegal, 4+ и таунхаусы', () => {
    expect(roomGroup(plan({ studio: true, roomsLegal: null }))).toBe('st');
    expect(roomGroup(plan({ roomsLegal: 1 }))).toBe('r1');
    expect(roomGroup(plan({ roomsLegal: 5 }))).toBe('r4');
    expect(roomGroup(plan({ format: 'penthouse', roomsLegal: 3 }))).toBe('r3');
    expect(roomGroup(plan({ format: 'townhouse', roomsLegal: 4 }))).toBe('th');
  });
  it('groupsOf: порядок и счётчики, пустых нет', () => {
    const g = groupsOf([plan({ roomsLegal: 3 }), plan({ roomsLegal: 1 }), plan({ roomsLegal: 3 })]);
    expect(g.map((x) => [x.group, x.count])).toEqual([
      ['r1', 1],
      ['r3', 2],
    ]);
  });
});

describe('порядок T06 и похожие', () => {
  it('по комнатам и площади, soldout — в конце', () => {
    const s = sortPlans([
      plan({ id: 'a', roomsLegal: 3, areaNominal: 90 }),
      plan({ id: 'b', roomsLegal: 1, areaNominal: 44, state: 'soldout' }),
      plan({ id: 'c', roomsLegal: 1, areaNominal: 48 }),
      plan({ id: 'd', studio: true, roomsLegal: null, areaNominal: 30 }),
    ]);
    expect(s.map((p) => p.id)).toEqual(['d', 'c', 'a', 'b']);
  });
  it('±1 комната или ±15 % площади, без себя, в продаже раньше; не хватает — ближайшие по площади', () => {
    const me = plan({ id: 'me', roomsLegal: 2, areaNominal: 64 });
    const all = [
      me,
      plan({ id: 'far', roomsLegal: 4, areaNominal: 110 }),
      plan({ id: 'r3', roomsLegal: 3, areaNominal: 86 }),
      plan({ id: 'sold', roomsLegal: 2, areaNominal: 62, state: 'soldout' }),
      plan({ id: 'big5', roomsLegal: 5, areaNominal: 70 }),
      plan({ id: 'th', format: 'townhouse', roomsLegal: 2, areaNominal: 64 }),
    ];
    expect(similarPlans(me, all).map((p) => p.id)).toEqual(['big5', 'r3', 'sold', 'far']);
  });
  it('у каждой планировки сайта — до 4 похожих того же вида (квартира или таунхаус)', () => {
    for (const z of PROJECT_IDS) {
      const ps = plansOf(z);
      for (const p of ps) {
        const same = ps.filter((x) => x.id !== p.id && (x.format === 'townhouse') === (p.format === 'townhouse'));
        expect(similarPlans(p, ps).length, p.id).toBe(Math.min(4, same.length));
      }
    }
  });
});

describe('особенности (20 §20.9 блок 3)', () => {
  it('у каждой планировки сайта — от 3 до 6 пунктов без повторов', () => {
    for (const z of PROJECT_IDS)
      for (const p of plansOf(z)) {
        const f = planFeatures(p);
        expect(f.length, p.id).toBeGreaterThanOrEqual(3);
        expect(f.length, p.id).toBeLessThanOrEqual(6);
        expect(new Set(f.map((x) => x.title)).size).toBe(f.length);
      }
  });
  it('признак «двухуровневая» у трёх уровней — «Три уровня»', () => {
    const t = (levels: 1 | 2 | 3) => planFeatures(plan({ features: ['twoLevel'], levels }))[0]?.title;
    expect([t(2), t(3)]).toEqual(['Два уровня', 'Три уровня']);
  });
  it('терраса — с площадью, евроформат — кухня-гостиная, лоджия — с коэффициентом', () => {
    const f = planFeatures(
      plan({
        euro: true,
        features: ['terrace'],
        outdoor: [
          { type: 'terrace', area: 12, k: 0.3, part: 3.6 },
          { type: 'loggia', area: 5.2, k: 0.5, part: 2.6 },
        ],
      }),
    ).map((x) => x.title);
    expect(f).toEqual(['Терраса 12\u00a0м²', 'Лоджия 5,2\u00a0м²', 'Кухня-гостиная', '2\u00a0спальни']);
  });
  it('сад квартиры — «Сад у квартиры», не в общей площади; у таунхауса — «Сад у дома» (ревью r1 business P1-4)', () => {
    const g = planFeatures(plan({ features: ['garden'], outdoor: [{ type: 'garden', area: 30, k: 0, part: 0 }] }))[0];
    expect(g).toEqual({ title: 'Сад у квартиры 30\u00a0м²', text: 'Выход из гостиной; в общую площадь сад не входит' });
    expect(planFeatures(plan({ features: ['garden'], format: 'townhouse', outdoor: [] }))[0]?.title).toBe('Сад у дома');
    for (const z of PROJECT_IDS)
      for (const p of plansOf(z)) for (const f of planFeatures(p)) expect(f.title, p.id).not.toMatch(/^Свой сад/);
  });
});

describe('текст T06 (D94 п. 5)', () => {
  it('состав выдачи словами', () => {
    expect(
      plansMix([plan({ studio: true, roomsLegal: null }), plan({ roomsLegal: 1 }), plan({ roomsLegal: 3 }), plan({ format: 'penthouse' })]),
    ).toBe('студии, 1- и 3-комнатные квартиры и пентхаусы');
  });
  it('у каждого ЖК ≥ 120 слов, цены — отдельными частями, без дат и чисел кредита', () => {
    for (const z of PROJECT_IDS) {
      const v = zhkView(z);
      if (v.saleState === 'concept') continue;
      const paras = plansText({ ...v, finishLabel: finishLabel(v.finish) }, plansOf(z));
      expect(wordCount(paras), z).toBeGreaterThanOrEqual(120);
      const text = paras
        .flat()
        .filter((p): p is string => typeof p === 'string')
        .join(' ');
      expect(text, z).not.toMatch(/₽|%|\d{2}\.\d{2}\.\d{4}|январ|феврал|март|апрел|июн|июл|август|сентябр|октябр|ноябр|декабр/);
      expect(paras.flat().some((p) => typeof p !== 'string')).toBe(true);
    }
  });
});

describe('сад в общей площади (ревью r1 business P1-4)', () => {
  it('B19 T06: сад с коэфф. 0 — «не входит в общую площадь», терраса — с понижающим коэффициентом', () => {
    for (const z of PROJECT_IDS) {
      const v = zhkView(z);
      if (v.saleState === 'concept') continue;
      const text = plansText({ ...v, finishLabel: finishLabel(v.finish) }, plansOf(z))
        .flat()
        .filter((p): p is string => typeof p === 'string')
        .join(' ');
      expect(text, z).not.toMatch(/сада входит в общую|[Сс]вой сад/);
      const gar0 = plansOf(z).some((p) => p.outdoor.some((o) => o.type === 'garden' && o.k === 0));
      expect(/Сад квартиры в общую площадь не входит/.test(text), z).toBe(gar0);
    }
  });
});

describe('тексты presale и срок старта (D83, ревью lot r2 spec P1-1)', () => {
  const ONCE = /стартуют|ещё не открыт|начнём бронировать|откроются/;
  it('B19 T06 ВЛ: фраза о старте — только парой до / после, после даты — «открыты»', () => {
    const v = zhkView('vl');
    const paras = plansText({ ...v, finishLabel: finishLabel(v.finish) }, plansOf('vl'));
    const parts = paras.flat();
    expect(parts.filter((p): p is string => typeof p === 'string').join(' ')).not.toMatch(ONCE);
    const dated = parts.filter((p) => typeof p !== 'string' && 'date' in p);
    expect(dated).toHaveLength(1);
    expect(dated[0]).toMatchObject({ date: v.salesStart, after: expect.stringMatching(/открыты/) });
    expect((dated[0] as { after: string }).after).not.toMatch(ONCE);
  });
});

describe('тексты по стадии: отделка B04 и площадь B19 (70 §70.7, ревью lot r3 spec P1-1)', () => {
  const MOVE = /заезжать после сделки/;
  const PROJECTED = /по проекту|пересчита|после ввода/;
  it('ОЯ строится: отделка — после ввода и акта приёмки, площадь — по проекту с пересчётом', () => {
    const v = zhkView('oy');
    expect(v.saleState).not.toBe('built');
    expect(finishText(v.finish, false)).not.toMatch(MOVE);
    expect(finishText(v.finish, false)).toMatch(/акта приёмки/);
    const text = plansText({ ...v, finishLabel: finishLabel(v.finish) }, plansOf('oy'))
      .flat()
      .filter((p) => typeof p === 'string')
      .join(' ');
    expect(text).toMatch(PROJECTED);
  });
  it('СГ и СЛ сданы: «заезжать после сделки» можно, площадь — по обмерам, без «проектная» и пересчёта', () => {
    for (const z of ['sg', 'sl'] as const) {
      const v = zhkView(z);
      expect(v.saleState, z).toBe('built');
      const text = plansText({ ...v, finishLabel: finishLabel(v.finish) }, plansOf(z))
        .flat()
        .filter((p) => typeof p === 'string')
        .join(' ');
      expect(text, z).not.toMatch(PROJECTED);
      expect(text, z).toMatch(/по обмерам/);
      // [built] (70 §70.3.6): в блоках сданного нет «эскроу», «проектная декларация», «срок ввода»
      expect(text, z).not.toMatch(/эскроу|проектная декларация|срок ввода/i);
    }
    expect(finishText('final', true)).toMatch(MOVE);
    expect(finishText(zhkView('sl').finish, true)).not.toMatch(/сдаются/);
  });
  it('B19 СГ: свободные таунхаусы — не «квартиры»; «Без отделки» — не «в цене квартиры» (ревью lot final spec P2-1, P2-2)', () => {
    const text = (z: 'sg' | 'sl') =>
      plansText({ ...zhkView(z), finishLabel: finishLabel(zhkView(z).finish) }, plansOf(z))
        .flat()
        .filter((p) => typeof p === 'string')
        .join(' ');
    const th = plansOf('sg')
      .filter((p) => p.format === 'townhouse')
      .reduce((s, p) => s + p.freeCount, 0);
    expect(th).toBeGreaterThan(0);
    expect(text('sg')).toMatch(new RegExp(`в продаже \\d+\\sквартир\\S* и\\s${th}\\sтаунхаус`));
    for (const z of ['sg', 'sl'] as const) expect(text(z)).not.toMatch(/Без отделки — в цене/);
    if (zhkView('sl').finish === 'none') expect(text('sl')).toMatch(/передаются без отделки/);
    // у сданной чистовой выбирать палитру нечего
    expect(finishText('final', true)).not.toMatch(/Палитр/);
  });
  it('B13 по стадии: у сданных нет q22 «до ввода» и q23 «по ДДУ» (ревью lot final spec P1-2), presale T07 — q40 вместо q3', () => {
    for (const t of ['T06', 'T07', 'T08'] as const) {
      expect(faqRefs(t, 'built'), t).not.toEqual(expect.arrayContaining([22]));
      expect(faqRefs(t, 'built'), t).not.toEqual(expect.arrayContaining([23]));
      expect(faqRefs(t, 'built'), t).toContain(24);
      expect(faqRefs(t, 'built').length, t).toBe(faqRefs(t, 'sale').length);
    }
    // буква 20 §20.9, §20.10.2 — у строящихся
    expect(faqRefs('T06', 'sale')).toEqual([20, 22, 23]);
    expect(faqRefs('T07', 'sale')).toEqual([3, 22, 23]);
    expect(faqRefs('T08', 'sale')).toEqual([3, 4, 12, 23]);
    expect(faqRefs('T07', 'presale')).toEqual([40, 22, 23]);
  });
  it('у строящегося и presale — по проекту', () => {
    expect(areaNote('sale')).toMatch(PROJECTED);
    expect(areaNote('presale')).toMatch(PROJECTED);
    expect(areaNote('built')).not.toMatch(PROJECTED);
  });
});

describe('фоны блоков (20 §20.0)', () => {
  it('hero — base, дальше alt/base; tint и dark — на месте', () => {
    expect([0, 1, 2, 3, 4].map((i) => surfaceAt(i, i === 3 ? 'tint' : undefined))).toEqual(['base', 'alt', 'base', 'tint', 'base']);
    expect(surfaceAt(5, 'dark')).toBe('dark');
  });
});

describe('typeset (B19)', () => {
  it('цены остаются частями, пробелы вокруг — на месте', async () => {
    const { tp } = await import('../../lib/typograf.ts');
    const out = typeset(['Цены — ', { price: 'от 12 млн ₽' }, '. Дальше текст'], tp);
    expect(out[1]).toEqual({ price: 'от 12 млн ₽' });
    expect(String(out[0]).endsWith(' ')).toBe(true);
    expect(String(out[2]).startsWith('.')).toBe(true);
  });
  it('после запятой перед числом — обычный пробел (D135): строка о корпусе переносится на 320', async () => {
    const { tp } = await import('../../lib/typograf.ts');
    const [out] = typeset(['Корпус 4: 9 этажей, 3 секции, 68 из 146 в продаже, ввод IV кв. 2027.'], tp);
    expect(out).toMatch(/этажей, 3/);
    expect(out).toMatch(/секции, 68/);
  });
  it('пара до / после старта — частью, типограф — внутри каждой версии', async () => {
    const { tp } = await import('../../lib/typograf.ts');
    const out = typeset([{ before: 'Старт — 14 ноября', after: 'Продажи открыты', date: '2026-11-14' }, ' и текст'], tp);
    expect(out[0]).toEqual({ before: tp('Старт — 14 ноября'), after: 'Продажи открыты', date: '2026-11-14' });
    expect(out[1]).toMatch(/^\sи\sтекст$/);
  });
});

describe('строка состава «Особенностей» T07 (uniqueness планировок ≥ 0,4)', () => {
  it('compositionText: число помещений, крупные по площади, наружное — с коэффициентом', () => {
    const t = compositionText({
      levels: [
        {
          level: 1,
          rows: [
            { name: 'Спальня', area: 12.3 },
            { name: 'Кухня-гостиная', area: 18.74 },
            { name: 'Санузел', area: 4 },
            { name: 'Прихожая', area: 8.2 },
          ],
        },
      ],
      outdoor: [{ name: 'Терраса', area: 12, k: 0.3 }],
    });
    expect(t).toBe(
      '4\u00a0помещения, в том числе кухня-гостиная 18,7\u00a0м², спальня 12,3\u00a0м², прихожая 8,2\u00a0м² и санузел 4\u00a0м². Терраса 12\u00a0м² — в общей площади с понижающим коэффициентом.',
    );
    // сад с коэфф. 0 в общую площадь не входит (ревью r1 business P1-4)
    const sad = compositionText({
      levels: [{ level: 1, rows: [{ name: 'Спальня', area: 12 }] }],
      outdoor: [{ name: 'Сад', area: 30, k: 0 }],
    });
    expect(sad).toBe(
      '1\u00a0помещение, в том числе спальня 12\u00a0м². Сад 30\u00a0м² не входит в общую площадь: он в пользовании владельца квартиры.',
    );
    expect(sad).not.toMatch(/в общей площади/);
    expect(compositionText(null)).toBeNull();
    const two = compositionText({
      levels: [
        { level: 1, rows: [5, 30, 8, 12, 3].map((area, i) => ({ name: `П${i}`, area })) },
        { level: 2, rows: [{ name: 'Спальня', area: 16 }] },
      ],
      outdoor: [],
    });
    expect(two).toBe('6 помещений на 2 уровнях: на 1-м — п1 30 м², п3 12 м², п2 8 м² и п0 5 м²; на 2-м — спальня 16 м².');
  });
  it('placesText: дома и этажи квартир, у таунхаусов — блоки без этажей; стороны света по кругу', () => {
    expect(placesText({ townhouse: false, houses: [3, 1, 1], dom: true, floors: [3, 2], rumbs: ['З', 'С'] })).toBe(
      'Квартиры этой планировки — в домах 1 и 3, на 2–3 этажах; окна — на север и запад.',
    );
    expect(placesText({ townhouse: true, houses: [2], dom: false, floors: [1], rumbs: [] })).toBe(
      'Таунхаусы этой планировки — в блоке Т2.',
    );
    expect(placesText({ townhouse: false, houses: [], dom: false, floors: [], rumbs: [] })).toBeNull();
  });
});

describe('тексты списков и карточек (ревью lot r1)', () => {
  const NB = ' ';
  const all = PROJECT_IDS.flatMap((z) => plansOf(z));
  it('freeText: склонение, как T10; таунхаус — «свободный дом» ([count-sync]: «N свободн…», §7.3 Г)', () => {
    expect(freeText(1)).toBe(`1${NB}свободна`);
    expect(freeText(3)).toBe(`3${NB}свободны`);
    expect(freeText(5)).toBe(`5${NB}свободно`);
    expect(freeText(21)).toBe(`21${NB}свободна`);
    expect(freeText(1, true)).toBe(`1${NB}свободный дом`);
    expect(freeText(2, true)).toBe(`2${NB}свободных дома`);
    for (const n of [1, 2, 5, 21]) for (const th of [false, true]) expect(freeText(n, th)).toMatch(/^\d+\sсвободн\p{L}*/u);
  });

  it('lotsWhat: квартиры и таунхаусы раздельно (70 §70.7)', () => {
    expect(lotsWhat(236, 0)).toBe(`236${NB}квартир`);
    expect(lotsWhat(11, 2)).toBe(`11${NB}квартир и${NB}2${NB}таунхауса`);
    expect(lotsWhat(0, 2)).toBe(`2${NB}таунхауса`);
  });

  it('dotNb: «·» не начинает строку — U+00A0 перед разделителем', () => {
    expect(dotNb('№ 7 · PDF, 2 стр. · Образец')).toBe(`№ 7${NB}· PDF, 2 стр.${NB}· Образец`);
  });

  it('lotNo: «Кв. 55», из нескольких корпусов — «К5 · кв. 55», ТХ — «Т2 · ТХ 1»', () => {
    const v = (kind: 'apartment' | 'townhouse', n: number) => ({ kind, number: 55, building: { id: 'b', n, name: '' } }) as never;
    expect(lotNo(v('apartment', 5), false)).toBe(`Кв.${NB}55`);
    expect(lotNo(v('apartment', 5), true)).toBe(`К5${NB}· кв.${NB}55`);
    expect(lotNo(v('townhouse', 2), true)).toBe(`Т2${NB}· ТХ${NB}55`);
  });

  it('typeHero: таунхаус без T05t — «N таунхаусов в ЖК» на T04, не «квартир» (ревью lot final design P2-2)', () => {
    const sg = zhkView('sg');
    const thPlan = all.find((p) => p.zhk.id === 'sg' && p.format === 'townhouse')!;
    const r = typeHero(thPlan, sg, (tip) => (tip === 'townhouse' ? 2 : tip ? 5 : 11));
    expect(r?.text).toBe(`2${NB}таунхауса в ЖК`);
    expect(r?.href).toBe('/zhk/sosnovaya-gryada/kvartiry/');
  });

  it('typeLanding: T05 типа планировки (50 §50.12) — только опубликованная посадочная', () => {
    const tz = zhkView('tz');
    const two = all.find((p) => p.zhk.id === 'tz' && !p.studio && p.roomsLegal === 2 && p.format !== 'townhouse');
    expect(two && typeLanding(two, tz)).toEqual({
      href: '/zhk/tihiy-zaton/kvartiry/2-komnatnye/',
      text: 'Все 2-комнатные в ЖК «Тихий затон»',
    });
    // ВЛ до старта продаж — посадочных квартир нет (70 §70.3.6 [presale])
    const vl = zhkView('vl');
    for (const p of all.filter((x) => x.zhk.id === 'vl')) expect(typeLanding(p, vl)).toBeNull();
  });
});
