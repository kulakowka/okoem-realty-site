// Данные витрин complex: порядок портфеля, паспорт вида по полосам, факты карточки, подборки, «Паспорт».
import { describe, expect, test } from 'vitest';
import { NBSP, quarterText } from '~/lib/format';
import { heroStage } from './overview';
import { chipOffers, zhkView } from '~/lib/catalog/indexes';
import { getCatalog } from '~/lib/catalog/load';
import { locationPins } from '~/lib/plan/location';
import {
  builtYears,
  geoRows,
  houseForms,
  SEP,
  bandLine,
  byHighway,
  cardModel,
  ceilingText,
  chipStarts,
  finishWith,
  floorsLabel,
  heroChips,
  horizonOf,
  mapsHref,
  namePrep,
  natureFact,
  offerEnds,
  pageDated,
  passportOf,
  portfolio,
  portfolioOrder,
  quartersText,
  queueReady,
  readyByQueue,
  saleArea,
  salesStarts,
  tiles,
  whereLine,
  zhkChip,
  zhkHorizon,
  type HorizonView,
} from './data';
import { focusX, focusY, videoOf } from './media';

const nb = (s: string) => s.replaceAll(NBSP, ' ');
const view = (side: HorizonView['side'], band: HorizonView['band'], horizonKm: number, note: string | null = null): HorizonView => ({
  side,
  band,
  horizonKm,
  openSectorDeg: 90,
  sunHoursMarch: 8,
  note,
  asOf: '2026-11-01',
});

describe('portfolioOrder', () => {
  test('presale → sale (класс ↓) → built (новее первым): vl, tz, oy, sl, sg', () => {
    expect(portfolio().map((z) => z.id)).toEqual(['vl', 'tz', 'oy', 'sl', 'sg']);
  });
  test('сданные — по дате ввода, при равенстве — по id', () => {
    const list = [
      { id: 'sg', saleState: 'built', class: 'business_plus' },
      { id: 'sl', saleState: 'built', class: 'premium' },
    ] as const;
    expect(portfolioOrder(list, (id) => (id === 'sg' ? '2027-01-01' : '2025-01-01')).map((z) => z.id)).toEqual(['sg', 'sl']);
    expect(portfolioOrder(list, () => '').map((z) => z.id)).toEqual(['sg', 'sl']);
  });
});

describe('паспорт вида ЖК', () => {
  test('главная сторона — природная с наибольшим горизонтом high, полосы по порядку', () => {
    const h = horizonOf([
      { floor: 1, view: view('meadow', 'low', 0.4, 'Луг в 400 метрах') },
      { floor: 4, view: view('meadow', 'high', 1.2) },
      { floor: 2, view: view('valley', 'low', 8) },
      { floor: 1, view: view('valley', 'low', 8) },
      { floor: 3, view: view('valley', 'high', 12) },
      { floor: 4, view: view('valley', 'high', 12) },
      { floor: 5, view: view('valley', 'roof', 14) },
      { floor: 4, view: view('yard', 'high', 0.06, 'Окна во двор') },
    ]);
    expect(h.side).toBe('valley');
    expect(h.main.horizonKm).toBe(12);
    expect(h.bands.map((b) => [b.band, nb(b.floors), b.view.horizonKm])).toEqual([
      ['low', '1–2 эт.', 8],
      ['high', '3–4 эт.', 12],
      ['roof', 'крыша', 14],
    ]);
  });
  test('без природной стороны — ошибка', () => {
    expect(() => horizonOf([{ floor: 1, view: view('yard', 'low', 0.05, 'Окна во двор') }])).toThrow();
  });
  test('ВЛ по данным: долина 8 · 12 · 14 км (D48), строки полос', () => {
    const h = zhkHorizon('vl');
    expect(h.side).toBe('valley');
    expect(h.bands.map((b) => nb(bandLine(b)))).toEqual(['1–2 эт. · 8 км', '3–4 эт. · 12 км', 'крыша · 14 км']);
  });
  test('СГ: лес ближе 1 км — строка note', () => {
    const h = zhkHorizon('sg');
    expect(h.side).toBe('forest');
    expect(h.main.horizonKm).toBeLessThan(1);
    expect(nb(bandLine(h.bands[0]!))).toBe('1–2 эт. · Сосны в 40 метрах');
  });
  test('floorsLabel', () => {
    expect(nb(floorsLabel('low', [1, 3, 2]))).toBe('1–3 эт.');
    expect(nb(floorsLabel('high', [4]))).toBe('4 эт.');
    expect(floorsLabel('roof', [5])).toBe('крыша');
  });
});

describe('cardModel', () => {
  test('presale: цена со старта, квартиры и ТХ со старта, CTA «Планировки и цены» → T06', () => {
    const z = zhkView('vl');
    const m = cardModel(z);
    expect(m.queues).toBe('vl-1');
    expect(m.queuesLine).toBe('1-я очередь'); // vl-2 в concept — вне строки (D82)
    expect(m.facts[0]!.lead).toBe('Цена со старта продаж'); // вне [data-price]: цена — одной строкой
    expect(nb(m.facts[0]!.text)).toMatch(/^от \d+,\d млн ₽$/);
    expect(m.facts[0]!.price).toBe(z.priceFrom);
    expect({ ...m.facts[1], text: nb(m.facts[1]!.text) }).toEqual({ text: '90 квартир и 12 таунхаусов в 1-й очереди', count: 102 });
    expect(m.cta).toEqual({ label: 'Планировки и цены', href: '/zhk/vysokiy-lug/planirovki/' });
  });
  test('sale: площади · от … · N в продаже, CTA → T04, очереди блока', () => {
    const z = zhkView('tz');
    const m = cardModel(z);
    expect(m.queues).toBe('tz-1 tz-2');
    expect(m.facts.map((f) => nb(f.text))).toEqual([
      expect.stringMatching(/^\d+,\d–\d+,\d м²$/),
      expect.stringMatching(/^от \d+,\d млн ₽$/),
      `${z.counts.free} в продаже`,
    ]);
    expect(m.facts[2]!.count).toBe(z.counts.free);
    expect(m.cta.href).toBe('/zhk/tihiy-zaton/kvartiry/');
  });
  test('built с одной очередью — без строки очередей', () => {
    expect(cardModel(zhkView('sl')).queuesLine).toBeUndefined();
  });
  test('площади — свободных лотов (как B03 и «N в продаже»), не всех лотов сайта (50 §50.13, ревью r1 spec P1-2)', () => {
    for (const id of ['tz', 'sl', 'sg', 'oy'] as const) {
      const z = zhkView(id);
      expect(cardModel(z).facts[0]!.text).toBe(saleArea(z));
    }
    // СЛ: проданные 318,1 м² в карточку не попадают
    expect(nb(saleArea(zhkView('sl')) ?? '')).not.toMatch(/318/);
  });
});

describe('типографика строк фактов', () => {
  test('SEP — U+00A0 перед «·», перенос после: строка не начинается с «·» (ревью r1 design P1-12)', () => {
    expect(SEP).toBe(`${NBSP}· `);
    expect(whereLine(zhkView('sl'))).toBe(`Рублёво-Успенское шоссе${NBSP}· 14${NBSP}км`);
    // по любому обычному пробелу строки фактов «·» не окажется в начале следующей строки
    for (const z of portfolio()) for (const part of whereLine(z).split(' ').slice(1)) expect(part.startsWith('·')).toBe(false);
  });
  test('шоссе в дательном, отделка в творительном (ревью r1 spec P2-4)', () => {
    expect(byHighway('Дмитровское шоссе')).toBe(`по${NBSP}Дмитровскому шоссе`);
    expect(byHighway('Рублёво-Успенское шоссе')).toBe(`по${NBSP}Рублёво-Успенскому шоссе`);
    for (const z of portfolio()) expect(byHighway(z.highway)).toMatch(/ому шоссе$/);
    expect(() => byHighway('МКАД')).toThrow(/дательного/u);
    expect(finishWith('prefinish')).toBe(`с${NBSP}предчистовой отделкой`);
    expect(finishWith('final')).toBe(`с${NBSP}чистовой отделкой`);
    expect(finishWith('none')).toBe('без отделки');
  });
  test('потолки — одним форматом (паспорт и T02)', () => {
    expect(nb(ceilingText([3, 3.2]))).toBe('3,0–3,2 м');
    expect(nb(ceilingText([3.15, 3.15]))).toBe('3,15 м');
  });
});

describe('подборки и ссылки', () => {
  test('чипы hero — опубликованные T16 по комнатам', () => {
    expect(heroChips().map((c) => c.href)).toEqual([
      '/kvartiry/studii/',
      '/kvartiry/1-komnatnye/',
      '/kvartiry/2-komnatnye/',
      '/kvartiry/3-komnatnye/',
    ]);
  });
  test('плитки — ≤ 6 опубликованных T16 без чисел в подписи', () => {
    const t = tiles();
    expect(t.length).toBeGreaterThanOrEqual(4);
    expect(t.length).toBeLessThanOrEqual(6);
    for (const x of t) {
      expect(x.href).toMatch(/^\/kvartiry\/[a-z0-9-]+\/$/);
      expect(x.note ?? '').not.toMatch(/\d/);
    }
  });
  test('Яндекс Карты — направление, не точка (D64)', () => {
    expect(mapsHref({ highway: 'Дмитровское шоссе', km: 26 })).toBe(
      `https://yandex.ru/maps/?text=${encodeURIComponent('Дмитровское шоссе, 26 км')}`,
    );
  });
  test('даты предохранителя: старт продаж ВЛ, старты и концы чипов портфеля', () => {
    expect(salesStarts()).toEqual([zhkView('vl').salesStart]);
    for (const d of [...offerEnds(), ...chipStarts()]) expect(d).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const z of portfolio()) {
      const c = zhkChip(z.id);
      if (!c) continue;
      expect(offerEnds()).toContain(c.end);
      if (c.before) expect(chipStarts()).toContain(c.start);
    }
  });
  test('пара D83 и чип — только на T01, T02, T03: их Base dates несут даты карточек (D138, [fuse])', () => {
    for (const p of ['/', '/zhk/', '/zhk/tihiy-zaton/', '/zhk/vysokiy-lug/']) expect(pageDated(p), p).toBe(true);
    for (const p of ['/zhk/tihiy-zaton/galereya/', '/novosti/', '/o-kompanii/', '/kvartiry/', '/hod-stroitelstva/'])
      expect(pageDated(p), p).toBe(false);
  });
  test('чип акции (D83, 70 §70.6.4 п. 2): идущая — «до …», не начавшаяся — пара «с …» / «до …»', () => {
    const asOf = getCatalog().asOf;
    for (const z of portfolio()) {
      const c = zhkChip(z.id);
      const mine = chipOffers().filter((o) => o.appliesTo.projectIds.includes(z.id));
      if (!mine.length) {
        expect(c).toBeUndefined();
        continue;
      }
      expect(c).toBeDefined();
      expect(c!.after).toMatch(/· до \d{2}\.\d{2}\.\d{4}$/);
      if (mine.some((o) => o.start <= asOf)) {
        expect(c!.start <= asOf).toBe(true);
        expect(c!.before).toBeUndefined();
      } else {
        expect(c!.before).toMatch(/· с \d{2}\.\d{2}\.\d{4}$/);
      }
    }
    // ВЛ (presale): «−3 % · с 14.11.2026» до старта — та же дата, что старт продаж
    const vl = zhkChip('vl');
    expect(vl?.before).toBeDefined();
    expect(vl?.start).toBe(zhkView('vl').salesStart);
  });
});

describe('«Паспорт»', () => {
  test('природный факт из «Фишки»', () => {
    expect(natureFact('Набережная 900 м')).toEqual({ value: `900${NBSP}м`, label: 'набережная' });
    expect(natureFact('Лесной овраг 14 га с ручьём')).toEqual({ value: `14${NBSP}га`, label: 'лесной овраг с ручьём' });
  });
  test('ТЗ: 6 корпусов, квартир по данным, ввод — сроки обеих очередей по декларации; ВЛ — только vl-1', () => {
    const tz = passportOf(zhkView('tz'));
    expect(tz.facts).toHaveLength(6);
    expect(tz.facts[0]).toEqual({ value: '6', label: 'корпусов' });
    expect(nb(tz.rows[2]!.dd)).toBe('по проектной декларации: 1-я очередь — II кв. 2027, 2-я — IV кв. 2027');
    const vl = passportOf(zhkView('vl'));
    expect(vl.facts[2]).toEqual({ value: '90 + 12', label: 'квартир и таунхаусов' });
    expect(nb(vl.rows[2]!.dd)).toMatch(/^I{1,3}V? кв\. 20\d{2} по проектной декларации$/);
    // СГ: дома 1–8 — 2022, остальные — 2024; все годы, как T24 (ревью r3 spec P2-5)
    expect(passportOf(zhkView('sg')).rows[2]!.dd).toBe('Сдан в 2022 и 2024');
    expect(builtYears('sg')).toBe('2022 и 2024');
    expect(builtYears('tz')).toBe('');
  });
  test('«корпус» или «дом» — по имени Building, не по формату (ревью r3 spec P2-9б)', () => {
    expect(houseForms('sl')).toEqual(['корпус', 'корпуса', 'корпусов']);
    expect(houseForms('tz')[0]).toBe('корпус');
    expect(houseForms('sg')[0]).toBe('дом');
    expect(houseForms('vl')[0]).toBe('дом');
    expect(passportOf(zhkView('sl')).facts[0]).toEqual({ value: '2', label: 'корпуса' });
    expect(passportOf(zhkView('sg')).facts[0]!.label).toBe('домов');
  });
  test('срок ввода ЖК из ≥ 2 очередей: паспорт и hero называют кварталы всех очередей (70 §70.7, ревью r2 spec P1-2)', () => {
    for (const z of portfolio().filter((x) => x.saleState === 'sale' && x.queues.length > 1)) {
      const qs = queueReady(z);
      expect(qs.length).toBeGreaterThan(1);
      const dd = nb(passportOf(z).rows[2]!.dd);
      const hero = nb(heroStage(z).text);
      for (const q of qs) {
        expect(dd).toContain(`${q.n}-я`);
        expect(dd).toContain(nb(quarterText(q.quarter)));
        const [roman, , year] = nb(quarterText(q.quarter)).split(' ');
        expect(hero).toMatch(new RegExp(`[ —]${roman}[ ,]`));
        expect(hero).toContain(String(year));
      }
    }
    expect(nb(heroStage(zhkView('tz')).text)).toBe('Ввод — II и IV кв. 2027');
    expect(nb(heroStage(zhkView('oy')).text)).toBe('Ввод — IV кв. 2027 и III кв. 2028');
  });
  test('кварталы словами: один год — «II и IV кв.», разные годы — каждый со своим, повторы — один раз', () => {
    expect(nb(quartersText(['2027-Q4', '2027-Q2', '2027-Q2']))).toBe('II и IV кв. 2027');
    expect(nb(quartersText(['2028-Q3', '2027-Q4']))).toBe('IV кв. 2027 и III кв. 2028');
    expect(nb(quartersText(['2027-Q1']))).toBe('I кв. 2027');
    expect(nb(readyByQueue(zhkView('oy')))).toBe('1-я очередь — IV кв. 2027, 2-я — III кв. 2028');
    expect(nb(readyByQueue(zhkView('vl')))).toMatch(/^I{1,3}V? кв\. 20\d{2}$/);
  });
});

describe('«Где мы строим»: номер пина (ревью r3 spec P2-7)', () => {
  test('строки — по номеру пина 1…5, номер = пин ЖК на схеме портфеля', () => {
    const rows = geoRows();
    // строки — по номеру пина, все ЖК портфеля по разу (ревью final design P2-1)
    expect(rows.map((r) => r.zhk.id).toSorted()).toEqual(
      portfolio()
        .map((z) => z.id)
        .toSorted(),
    );
    expect(rows.map((r) => r.n)).toEqual([1, 2, 3, 4, 5]);
    const pins = new Map(locationPins('portfolio').flatMap((p) => (p.zhk ? [[p.zhk, p.n]] : [])));
    for (const r of rows) expect(r.n, r.zhk.id).toBe(pins.get(r.zhk.id));
    expect(rows.map((r) => r.n).toSorted()).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('media', () => {
  test('focusY — шаг 25 %', () => {
    expect(focusY('68% 55%')).toBe(50);
    expect(focusY('50% 10%')).toBe(0);
    expect(focusY('50% 90%')).toBe(100);
    expect(focusY(undefined)).toBe(50);
    // формат media (90 §90.15.2): доли [x, y]
    expect(focusY([0.68, 0.55])).toBe(50);
    expect(focusY([0.5, 0.12])).toBe(0);
    expect(focusY([0.5, 0.9])).toBe(100);
    expect(focusY([0.5, Number.NaN])).toBe(50);
  });
  test('focusY floor — вниз (hero 37.5–64em: кровля в боксе шире кропа)', () => {
    expect(focusY([0.58, 0.45], true)).toBe(25);
    expect(focusY([0.5, 0.5], true)).toBe(50);
    expect(focusY([0.5, 0.24], true)).toBe(0);
    expect(focusY(undefined, true)).toBe(50);
  });
  test('focusX — горизонталь тем же шагом', () => {
    expect(focusX('68% 55%')).toBe(75);
    expect(focusX([0.12, 0.5])).toBe(0);
    expect(focusX([0.9, 0.5])).toBe(100);
    expect(focusX(undefined)).toBe(50);
  });
  test('videoOf — только запись kind video с двумя файлами', () => {
    expect(videoOf({})).toBeUndefined();
    expect(videoOf({ V1: { kind: 'video', poster: 'vl-EXT', w: 1920, h: 1080, av1: '/video/a.mp4' } })).toBeUndefined();
    const v = { kind: 'video', poster: 'vl-EXT', w: 1920, h: 1080, av1: '/video/a.mp4', h264: '/video/b.mp4' };
    expect(videoOf({ V1: v })).toEqual(v);
  });
});

describe('namePrep — предложный падеж имени ЖК из данных (20 §20.5 блок 3)', () => {
  test('все ЖК портфеля', () => {
    const got = Object.fromEntries(portfolio().map((z) => [z.name, namePrep(z.name)]));
    expect(got).toEqual({
      'Высокий луг': 'Высоком луге',
      'Тихий затон': 'Тихом затоне',
      'Ольховый яр': 'Ольховом яре',
      'Старые липы': 'Старых липах',
      'Сосновая гряда': 'Сосновой гряде',
    });
  });
  test('не «прилагательное существительное» — ошибка сборки, а не неверный падеж', () => {
    expect(() => namePrep('Окоём')).toThrow(/namePrep|прилагательное/u);
    expect(() => namePrep('Синь мысь')).toThrow(/правила/u);
  });
});
