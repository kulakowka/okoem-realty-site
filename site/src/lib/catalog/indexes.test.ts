// Выборки и проекции (10 §10.26, §7.3 А2): посадочные (снимок §10.8), слаги 50 планировок, «от», факты D100,
// QueueLegal, feedDescription, паспорт вида на реальных лотах (10 §10.12).
import { describe, expect, it } from 'vitest';
import { ANCHOR, legendAt } from '../legend.ts';
import { isUnit, loadCatalog } from './load.ts';
import {
  buildingLine,
  buildingView,
  buildingsOf,
  companyFacts,
  constructionOf,
  documentsOf,
  familyLimitPrice,
  feedDescription,
  fromLabel,
  activeOffers,
  chipOffers,
  getQueueLegal,
  landings,
  lotView,
  lotsOf,
  lotStats,
  parking,
  planView,
  plainText,
  plansOf,
  poiOf,
  premisesOf,
  publishedOffers,
  quizBuckets,
  sameLayoutOtherFloors,
  similar,
  similarPlans,
  storage,
  zhkFacts,
  zhkView,
} from './indexes.ts';
import { promoChips, viewLine } from './status.ts';
import { outdoorPart } from '../pricing.ts';

const cat = loadCatalog(legendAt(ANCHOR));
const sp = (s: string) => s.replace(/[  ]/g, ' ');

describe('посадочные (D94, снимок 10 §10.8) → site/seo/landings.json', () => {
  const { pages, near } = landings(cat);
  it('T05 — 17, T16 — 10, состав и штуки', () => {
    const row = (p: (typeof pages)[number]) => `${p.zhk ? `${p.zhk} ` : ''}${p.facet} ${p.count}`;
    expect(pages.filter((p) => p.t === 'T05').map(row)).toEqual([
      'sg 2-komnatnye 5', 'sg 3-komnatnye 4',
      'tz studii 14', 'tz 1-komnatnye 48', 'tz 2-komnatnye 110', 'tz 3-komnatnye 57', 'tz 4-komnatnye 7', 'tz penthausy 4', 'tz s-terrasoy 32', 'tz s-patio 13',
      'oy studii 38', 'oy 1-komnatnye 117', 'oy 2-komnatnye 113', 'oy 3-komnatnye 75', 'oy 4-komnatnye 29', 'oy s-terrasoy 19', 'oy s-patio 7',
    ]); // prettier-ignore
    expect(pages.filter((p) => p.t === 'T16').map(row)).toEqual([
      'studii 52', '1-komnatnye 166', '2-komnatnye 229', '3-komnatnye 136', '4-komnatnye 42', 's-terrasoy 53', 's-patio 22',
      'gotovye 17', 'sdacha-2027 376', 'pod-semeynuyu-ipoteku 261',
    ]); // prettier-ignore
    expect(pages.every((p) => (p.parentShare ?? 0) <= 0.8 && (p.zhkShare ?? 0) <= 0.8)).toBe(true);
    expect(pages.find((p) => p.facet === 'sdacha-2027')?.path).toBe('/kvartiry/sdacha-2027/');
  });
  it('у порога (≥ 2 лотов): T05 sg s-terrasoy, sg s-otdelkoy, sl 4-komnatnye, oy s-otdelkoy; T16 s-otdelkoy по maxZhkShare', () => {
    const n = (t: string, zhk: string | undefined, facet: string) => near.find((x) => x.t === t && x.zhk === zhk && x.facet === facet);
    expect(n('T05', 'sg', 's-terrasoy')).toMatchObject({ count: 2, fail: ['count'] });
    expect(n('T05', 'sg', 's-otdelkoy')).toMatchObject({ count: 11, parentShare: 0.846, fail: ['parentShare'] });
    expect(n('T05', 'sl', '4-komnatnye')).toMatchObject({ count: 5, parentShare: 0.833 });
    expect(n('T05', 'oy', 's-otdelkoy')).toMatchObject({ count: 372, parentShare: 1 });
    expect(n('T16', undefined, 's-otdelkoy')).toMatchObject({ count: 383, fail: ['zhkShare'] });
    expect(n('T16', undefined, 'sdacha-2028')?.fail).toContain('zhks');
    expect(near.some((x) => x.facet === 'dvuhurovnevye')).toBe(false); // 0 лотов — не у порога
  });
});

describe('планировки (D20, D21)', () => {
  it('50 FloorPlan: ОЯ 11, ТЗ 13, СГ 9, СЛ 6, ВЛ 11 — снимок слагов', () => {
    const by = (zk: string) => cat.floorPlans.filter((f) => f.projectId === zk).map((f) => f.slug);
    expect(by('oy')).toEqual([
      'studiya-34m',
      '2e-44m',
      '2e-48m',
      '3e-62m',
      '3e-68m',
      '4e-78m',
      '4e-86m',
      '5e-104m',
      '3e-64m',
      '4e-92m',
      '5e-118m',
    ]);
    expect(by('tz')).toEqual([
      'studiya-36m', '2e-44m', '2e-48m', '3e-62m', '3e-68m', '4e-86m', '5e-104m', '3e-64m', '3e-72m', '4e-98m', '3e-76m', '4e-110m', 'penthaus-186m',
    ]); // prettier-ignore
    expect(by('sg')).toEqual(['2e-46m', '3e-64m', '4e-96m', '4k-112m', '3e-80m', '4e-104m', '5e-148m', 'taunhaus-172m', 'taunhaus-236m']);
    expect(by('sl')).toEqual(['3e-92m', '4k-146m', '5k-182m', '4k-156m', 'penthaus-248m', 'penthaus-318m']);
    expect(by('vl')).toEqual([
      '3e-64m', '3e-82m', '4e-108m', '4e-126m', '5e-168m', '5e-246m', 'siti-villa-240m', 'dom-na-kryshe-204m', 'dom-na-kryshe-316m', 'taunhaus-196m', 'taunhaus-284m',
    ]); // prettier-ignore
  });
  it('PlanView: sale «от» по свободным, presale — со старта, soldout — без цены', () => {
    const p = planView('oy-2e-44m', cat);
    expect([p.state, p.title, p.roomsLegal, p.euro]).toEqual(['sale', '1-комнатная (евро-2) · 43,8 м²', 1, true]);
    expect(p.priceFrom).toBe(Math.min(...lotsOf({ floorPlanId: 'oy-2e-44m' }, cat).map((l) => l.price)));
    expect(planView('vl-dom-na-kryshe-316m', cat)).toMatchObject({ state: 'presale', freeCount: 0, lotsCount: 1 });
    const sold = plansOf('sl', cat).filter((x) => x.state === 'soldout');
    expect(sold.every((x) => x.priceFrom === null && x.freeCount === 0)).toBe(true);
    expect(plansOf('vl', cat)).toHaveLength(11);
  });
});

describe('цены и счётчики — одна правда', () => {
  it('«от» на сайте: СГ 15,8 · СЛ 60,2 · ТЗ 11,8 · ОЯ 9,8 млн ₽ (10 §10.9)', () => {
    const from = (zk: 'sg' | 'sl' | 'tz' | 'oy') => sp(fromLabel(lotStats(lotsOf({ projectId: zk }, cat), cat).min ?? 0));
    expect([from('sg'), from('sl'), from('tz'), from('oy')]).toEqual(['от 15,8 млн ₽', 'от 60,2 млн ₽', 'от 11,8 млн ₽', 'от 9,8 млн ₽']);
  });
  it('ZhkView и zhkFacts ВЛ — только vl-1 (D82)', () => {
    const v = zhkView('vl', cat);
    expect([v.saleState, v.queues, v.conceptQueues, v.counts.units, v.counts.townhouses, v.salesStart]).toEqual([
      'presale',
      ['vl-1'],
      ['vl-2'],
      90,
      12,
      '2026-11-14',
    ]);
    expect(v.office).toEqual({ kind: 'showroom', id: 'office-vl' });
    const f = zhkFacts('vl', cat);
    expect([f.buildings, f.units, f.townhouses, f.roofHouses, f.cityVillas, f.free]).toEqual([3, 90, 12, 4, 2, 0]);
    expect(zhkView('tz', cat)).toMatchObject({
      saleState: 'sale',
      format: 'midrise',
      gates: { chess: true, hod: true },
      counts: { free: 236, reserved: 18 },
    });
    expect(zhkView('sg', cat)).toMatchObject({
      saleState: 'built',
      gates: { chess: false, hod: false },
      counts: { free: 13, freeTownhouses: 2 },
    });
  });
  it('факты компании D100: более 100 000 м², 9 из 9, 1 121 передано, ≈ 95 000 м² и 1 354 строится', () => {
    expect(companyFacts(cat)).toMatchObject({
      deliveredM2: 102_894,
      deliveredM2Floor: 100_000,
      keys: { onTime: 9, total: 9 },
      handedOver: 1121,
      buildingM2: 98_313,
      buildingM2Floor: 95_000,
      buildingUnits: 1354,
      floorsMax: 9,
      landHa: 46,
      team: 400,
    });
  });
  it('паркинг и кладовые — агрегаты очередей без concept', () => {
    expect(parking('tz', cat)).toEqual({ count: 490, free: 290, priceFrom: 1_700_000, priceTo: 2_400_000 });
    expect(storage('vl', cat)).toMatchObject({ count: 72, free: 72 });
    expect(parking('vl', cat).count).toBe(128);
  });
  it('похожие и «на других этажах» — ≤ 8, без самого лота', () => {
    const l = cat.lots.find((x) => x.id === 'tz-k4-118');
    if (!l || !isUnit(l)) throw new Error('нет tz-k4-118');
    const s = similar(l, 4, cat);
    expect(s.length).toBeLessThanOrEqual(4);
    expect(s.every((x) => x.id !== l.id && x.projectId === 'tz' && x.hasPage)).toBe(true);
    const o = sameLayoutOtherFloors(l, cat);
    expect(o.length).toBeLessThanOrEqual(8);
    expect(o.every((x) => x.floorPlanId === l.floorPlanId && x.id !== l.id)).toBe(true);
  });
  it('похожие (T08 блок 6): своим расчётом у всех лотов со страницей — ± 15 % площади, ± 20 % цены, ближе по цене', () => {
    const pages = cat.lots.filter(isUnit).filter((u) => u.hasPage);
    const want = (me: (typeof pages)[number]) =>
      pages
        .filter((u) => u.projectId === me.projectId && u.id !== me.id)
        .filter((u) => Math.abs(u.area / me.area - 1) <= 0.15 && Math.abs(u.price / me.price - 1) <= 0.2)
        .sort((a, b) => Math.abs(a.price - me.price) - Math.abs(b.price - me.price) || (a.id < b.id ? -1 : 1))
        .slice(0, 8)
        .map((u) => u.id);
    const bad = pages
      .filter(
        (me) =>
          similar(me, 8, cat)
            .map((u) => u.id)
            .join() !== want(me).join(),
      )
      .map((u) => u.id);
    expect(bad).toEqual([]);
    // проба: есть лоты, у которых кандидат за порогом площади (15–25 %) прошёл бы по цене — порог не формальность
    const edge = pages.some((me) =>
      pages.some(
        (u) =>
          u.projectId === me.projectId &&
          Math.abs(u.area / me.area - 1) > 0.15 &&
          Math.abs(u.area / me.area - 1) <= 0.25 &&
          Math.abs(u.price / me.price - 1) <= 0.2,
      ),
    );
    expect(edge).toBe(true);
  });
  it('квиз (80): границы цен — P20, P40, P60, P80 свободных, до 20 млн — шаг 1 млн, дальше 5 млн', () => {
    const prices = lotsOf({}, cat)
      .map((u) => u.price)
      .sort((a, b) => a - b);
    const at = (p: number) => prices[Math.floor(p * prices.length)]!;
    const step = (v: number) => (v < 20e6 ? Math.round(v / 1e6) * 1e6 : Math.round(v / 5e6) * 5e6);
    const { edges, vipFrom } = quizBuckets(cat);
    expect(edges).toEqual([...new Set([0.2, 0.4, 0.6, 0.8].map((p) => step(at(p))))]);
    expect(edges).toEqual([...edges].sort((a, b) => a - b));
    expect(vipFrom).toBe(80_000_000);
    // на данных демо P20 и P25 округляются в один миллион — проба на ровной сетке цен 5…25 млн, где они различимы
    let i = 0;
    const flat = { ...cat, lots: cat.lots.map((l) => (isUnit(l) && l.inSale ? { ...l, price: 5e6 + 32_000 * i++ } : l)) };
    expect(i).toBe(627);
    expect(quizBuckets(flat).edges).toEqual([9e6, 13e6, 17e6, 20e6]); // P20 9,0 · P40 13,0 · P60 17,03 · P80 21,03 → 20 (шаг 5 млн); P25 дал бы 10
  });
  it('акции: T20 — при end ≥ asOf − 30 (край: −30 дней — да, −31 — нет)', () => {
    expect(publishedOffers(cat).map((o) => o.id)).toEqual(['vl-pervye-20', 'tz-terrasy-5', 'oy-parking-30']);
    const o = cat.offers[0]!;
    const ended = (end: string) => publishedOffers({ ...cat, offers: [{ ...o, end: end as typeof o.end }] }).length;
    expect([ended('2026-10-02'), ended('2026-10-01')]).toEqual([1, 0]); // asOf 2026-11-01 − 30 = 2026-10-02
  });
});

describe('проекции §7.3 А2', () => {
  it('LotView oy-k1-26: URL, название D21, план, вид', () => {
    const v = lotView('oy-k1-26', cat);
    expect(v.url).toBe('/zhk/olhovyy-yar/kvartira/k1-26/');
    expect(v.title).toBe('1-комнатная (евро-2) · 43,9 м²');
    expect(v.plan).toMatchObject({ floorPlanId: 'oy-2e-44m', url: '/zhk/olhovyy-yar/planirovki/2e-44m/', svg: '/plans/oy-2e-44m.svg' });
    expect(v.view).toEqual({
      side: 'ravine',
      band: 'mid',
      horizonKm: 1.5,
      openSectorDeg: 120,
      sunHoursMarch: 9.4,
      note: null,
      asOf: '2026-11-01',
    });
    expect([v.keysByDdu, v.readyQuarter, v.queue.saleState]).toEqual(['2028-Q1', '2027-Q4', 'sale']);
  });
  it('LotView под акцией: priceOld, чип «−5 % · до 01.03.2027» (70 §70.6.2, {end:date})', () => {
    const l = cat.lots.find((x) => x.promoIds.length);
    const v = lotView(l?.id ?? '', cat);
    expect(v.priceOld).toBeGreaterThan(v.price);
    expect(v.promo && { ...v.promo, chip: sp(v.promo.chip) }).toEqual({
      slug: 'tz-terrasy-5',
      chip: '−5 % · до 01.03.2027',
      end: '2027-03-01',
    });
  });
  it('ТХ: URL t{блок}-{номер}, участок, уровни', () => {
    const th = cat.lots.find((x) => x.kind === 'townhouse' && x.inSale);
    const v = lotView(th?.id ?? '', cat);
    expect(v.url).toMatch(/^\/zhk\/sosnovaya-gryada\/taunhaus\/t\d-\d\/$/);
    expect([v.kind, v.levels >= 2, (v.plotArea ?? 0) >= 150]).toEqual(['townhouse', true, true]);
  });
  it('QueueLegal: ddu — поля ч. 7 ст. 28, dkp — РВЭ; concept — ошибка (D10)', () => {
    expect(getQueueLegal('vl-1', cat)).toMatchObject({
      saleState: 'presale',
      developerName: 'ООО «СЗ „Окоём Луг“»',
      commercialName: 'Высокий луг',
      rns: { number: '50-00-000003-2026', date: '2026-10-02' },
      zos: { date: '2026-10-27' },
      contract: 'ddu',
      escrowBank: { name: 'АО «Банк-партнёр» (демо)', license: '№ 0000' },
      accreditation: [{ bankId: 'demo-bank', name: 'АО «Банк-партнёр» (демо)', date: '2026-10-30' }],
    });
    expect(getQueueLegal('sl-1', cat)).toMatchObject({
      contract: 'dkp',
      rns: null,
      escrowBank: null,
      accreditation: [],
      rve: { number: '50-00-000103-2025' },
    });
    expect(() => getQueueLegal('vl-2', cat)).toThrow();
  });
  it('QueueLegal.accreditation (T18 «{bank} — дом аккредитован {date}»): у ddu-очередей, дата сдвигается с эпохой', () => {
    for (const id of ['tz-1', 'tz-2', 'oy-1', 'oy-2', 'vl-1']) {
      const q = getQueueLegal(id, cat);
      expect(q.accreditation.length, id).toBeGreaterThan(0);
      for (const a of q.accreditation) expect(q.declaration!.date <= a.date && a.date <= cat.asOf, id).toBe(true);
    }
    expect(getQueueLegal('tz-1', cat).accreditation.map((a) => a.date)).toEqual(['2024-04-26']);
    const later = loadCatalog(legendAt('2027-02-01'));
    expect(getQueueLegal('tz-1', later).accreditation.map((a) => a.date)).toEqual(['2024-07-27']); // + 92 дня
  });
  it('chipOffers (D83): идущие и будущие акции, у каждой — пара чипов «с {start}» / «до {end}»', () => {
    const pair = (o: Parameters<typeof promoChips>[0]) => {
      const c = promoChips(o);
      return [sp(c.before), sp(c.after), c.start];
    };
    expect(activeOffers(cat).map((o) => o.id)).toEqual(['tz-terrasy-5', 'oy-parking-30']);
    expect(chipOffers(cat).map((o) => o.id)).toEqual(['vl-pervye-20', 'tz-terrasy-5', 'oy-parking-30']);
    expect(chipOffers(cat).map(pair)).toEqual([
      ['−3 % · с 14.11.2026', '−3 % · до 15.12.2026', '2026-11-14'],
      ['−5 % · с 01.11.2026', '−5 % · до 01.03.2027', '2026-11-01'],
      ['−30 % на машино-место · с 01.11.2026', '−30 % на машино-место · до 31.03.2027', '2026-11-01'],
    ]);
    const ended = { ...cat, offers: cat.offers.map((o) => (o.id === 'tz-terrasy-5' ? { ...o, end: '2026-10-31' as typeof o.end } : o)) };
    expect(chipOffers(ended).map((o) => o.id)).toEqual(['vl-pervye-20', 'oy-parking-30']); // закончившаяся — без чипа
    expect(() => promoChips({ id: 'x', chip: '−3 %', start: '2026-11-01', end: '2026-12-01' })).toThrow(/до \{end:date\}/);
  });
  it('feedDescription (D92): строящиеся, сданные (дата — как в Dz сайта), демо', () => {
    const tz = lotView('tz-k4-118', cat);
    expect(sp(feedDescription('oy', {}, cat))).toBe(
      'Застройщик — ООО «СЗ „Окоём Яр“». Проектная декларация — на наш.дом.рф. Изображения — визуализация. Цена на 1 ноября 2026, не оферта. Демо-проект: компания вымышленная.',
    );
    expect(sp(feedDescription('sl', { demo: false }, cat))).toBe(
      'Продавец — ООО «СЗ „Окоём Липы“». Дом введён в эксплуатацию 20 ноября 2025.',
    );
    expect(sp(feedDescription('sg', {}, cat))).toBe(
      'Продавец — ООО «СЗ „Окоём Гряда“». Дома введены в эксплуатацию: 1-я очередь — 20 декабря 2022; 2-я очередь — 10 сентября 2024. Демо-проект: компания вымышленная.',
    );
    expect(tz.queue.id).toBe('tz-2');
  });
});

describe('паспорт вида на лотах каталога (10 §10.12)', () => {
  const units = cat.lots.filter(isUnit);
  it('ОЯ к1 эт. 7, фасад T (160°) → high, 3 км, 150°, 9,9 ч, «Вид на 3 км»', () => {
    const l = units.find((u) => u.buildingId === 'oy-k1' && u.floor === 7 && u.at === 'T');
    expect(l?.view).toMatchObject({ side: 'ravine', band: 'high', horizonKm: 3, openSectorDeg: 150, sunHoursMarch: 9.9 });
    expect(sp(viewLine(l!.view))).toBe('Вид на 3 км');
  });
  it('ВЛ эт. 4, долина → «Вид на 12 км»; ДнК — roof, 14 км', () => {
    const l = units.find((u) => u.projectId === 'vl' && u.floor === 4 && u.view.side === 'valley');
    expect(sp(viewLine(l!.view))).toBe('Вид на 12 км');
    const roof = units.find((u) => u.format === 'roofHouse');
    expect(roof?.view).toMatchObject({ side: 'valley', band: 'roof', horizonKm: 14, openSectorDeg: 220 });
  });
  it('СГ эт. 1, лес → low, «Сосны в 40 метрах», «Окна на лес»', () => {
    const l = units.find((u) => u.projectId === 'sg' && u.kind === 'apartment' && u.floor === 1 && u.view.side === 'forest');
    expect(l?.view).toMatchObject({ band: 'low', horizonKm: 0.04, note: 'Сосны в 40 метрах' });
    expect(viewLine(l!.view)).toBe('Окна на лес');
  });
  it('задний ряд ТЗ видит воду с 7-го этажа', () => {
    const l6 = units.find((u) => u.buildingId === 'tz-k4' && u.floor === 6 && u.at === 'T');
    const l7 = units.find((u) => u.buildingId === 'tz-k4' && u.floor === 7 && u.at === 'T');
    expect([l6?.views, l7?.views]).toEqual([['yard'], ['water']]);
  });
});

describe('проекции фазы 1 (20 §20.4, §20.9–20.12, 50 §50.13): потребители не читают сырые данные', () => {
  it('LotView: секция, стояк и экспликация (Σ = area, D90); у ТХ — null', () => {
    const v = lotView('tz-k4-118', cat);
    expect([v.sectionId, v.pos, v.section]).toEqual(['tz-k4-s3', 5, 3]);
    const th = lotView('sg-t2-1', cat);
    expect([th.sectionId, th.pos, th.section]).toEqual([null, null, null]);
    // все лоты с геометрией: Σ строк таблицы T08 (комнаты + наружное до сотых) = area до копейки площади
    const withEx = cat.lots.filter(isUnit).filter((u) => u.explication);
    expect(withEx.length).toBeGreaterThan(0);
    const cents = (x: number) => Math.round(x * 100);
    const bad = withEx.flatMap((u) => {
      const v = lotView(u.id, cat);
      // строка наружного — `part` проекции (потребитель не пересчитывает), = outdoorPart() сырых area и k
      expect(v.outdoor.map((o) => o.part)).toEqual(u.outdoor.map(outdoorPart));
      const rows = [...v.explication!.map((r) => r.area), ...v.outdoor.map((o) => o.part)];
      expect(rows.every((a) => cents(a) === a * 100 || Math.abs(cents(a) - a * 100) < 1e-6)).toBe(true); // до сотых
      return rows.reduce((s, a) => s + cents(a), 0) === cents(v.area) ? [] : [`${u.id}: ${rows.join(' + ')} ≠ ${v.area}`];
    });
    expect(bad).toEqual([]);
    // лоджия 2,01 × 0,5 — строка 1,01 (половина вверх), а не двоичное 1,00; сетка — pricing.test.ts
    expect(outdoorPart({ area: 2.01, k: 0.5 })).toBe(1.01);
    expect(outdoorPart({ area: 12.5, k: 0.3 })).toBe(3.75);
    // у лотов без наружного — пустой список, у ТХ — сад со своим k
    expect(lotView('sg-t2-1', cat).outdoor.every((o) => o.part === outdoorPart(o))).toBe(true);
  });
  it('PlanView: наружное с `part`; T07 — номинал геометрии (D90 п. 2): Σ + Σ part = areaNominal ± 0,01 у фикстур, ± 0,1 у прочих (D75)', () => {
    const FIXTURES = new Set(['L03', 'L05', 'L13', 'L24', 'L30', 'L31', 'L37', 'L39', 'T04']);
    const bad = cat.floorPlans.flatMap((fp) => {
      const v = planView(fp.id, cat);
      if (v.outdoor.some((o) => o.part !== outdoorPart(o))) return [`${fp.id}: part ≠ outdoorPart`];
      if (!v.explication) return [];
      const sum = v.explication.reduce((s, r) => s + r.area, 0) + v.outdoor.reduce((s, o) => s + o.part, 0);
      const tol = FIXTURES.has(fp.layoutId) ? 0.01 : 0.1;
      return Math.abs(sum - v.areaNominal) <= tol + 1e-9 ? [] : [`${fp.id}: Σ ${sum.toFixed(2)} ≠ ${v.areaNominal} ± ${tol}`];
    });
    expect(bad).toEqual([]);
  });
  it('PlanView: «от — до», этажи, площади, очереди, корпуса со свободными; presale — старт продаж', () => {
    expect(planView('tz-3e-72m', cat)).toMatchObject({
      state: 'sale',
      priceFrom: 22_849_820,
      priceTo: 23_392_800,
      freeCount: 30,
      lotsCount: 51,
      floors: [2, 5],
      area: [71.8, 72.2],
      queues: ['tz-2'],
      buildings: [
        { id: 'tz-k4', n: 4 },
        { id: 'tz-k5', n: 5 },
        { id: 'tz-k6', n: 6 },
      ],
      salesStart: null,
    });
    expect(planView('vl-3e-64m', cat)).toMatchObject({ state: 'presale', freeCount: 0, buildings: [], salesStart: '2026-11-14' });
    for (const v of plansOf('oy', cat)) {
      if (v.state === 'soldout') expect([v.priceFrom, v.priceTo]).toEqual([null, null]);
      else expect(v.priceFrom! <= v.priceTo!).toBe(true);
    }
  });
  it('похожие планировки: тот же ЖК, ± 1 комната или ± 15 % площади, ≤ 4', () => {
    const me = planView('tz-3e-72m', cat);
    const sim = similarPlans(me.id, 4, cat);
    expect(sim.map((x) => x.id)).toEqual(['tz-3e-68m', 'tz-3e-76m', 'tz-3e-64m', 'tz-3e-62m']);
    expect(sim.every((x) => x.zhk.id === 'tz' && x.id !== me.id)).toBe(true);
  });
  it('BuildingView ТЗ К4 и строка «О корпусе» T09 (50 §50.13)', () => {
    const b = buildingView('tz-k4', cat);
    expect(b).toMatchObject({
      name: 'Корпус 4',
      floors: 9,
      queue: { id: 'tz-2', n: 2, saleState: 'sale' },
      counts: { total: 146, free: 68, reserved: 3, sold: 60, closed: 15 },
      chess: '/zhk/tihiy-zaton/shahmatka/k4/',
      genplanFile: '/plans/genplan-tz-k4.svg',
      builtDate: null,
    });
    expect(b.sections.map((s) => [s.n, s.total, s.free])).toEqual([
      [1, 49, 21],
      [2, 49, 24],
      [3, 48, 23],
    ]);
    expect(b.sections.reduce((s, x) => s + x.free, 0)).toBe(b.counts.free);
    expect(buildingLine(b)).toBe('Корпус 4: 9 этажей, 3 секции, 68 из 146 в продаже, ввод IV кв. 2027, отделка предчистовая');
    expect(buildingLine(buildingView('sl-k1', cat))).toBe(
      'Корпус 1: 6 этажей, 3 секции, 3 из 45 в продаже, дом введён в эксплуатацию 20 ноября 2025, без отделки',
    );
  });
  it('корпуса ЖК без concept (D82): ВЛ — только vl-1; шахматка — по гейту D44', () => {
    expect(buildingsOf('vl', cat).map((b) => b.id)).toEqual(['vl-k1', 'vl-k2', 'vl-k3', 'vl-t1', 'vl-t2', 'vl-t3']);
    expect(buildingsOf('vl', cat).every((b) => b.chess === null && b.counts.free === 0)).toBe(true);
    expect(() => buildingView(cat.buildings.find((b) => b.phaseId === 'vl-2')!.id, cat)).toThrow(/concept/);
    expect(buildingsOf('sg', cat).every((b) => b.chess === null)).toBe(true); // СГ — club, шахматки нет
    expect(buildingsOf('tz', cat).filter((b) => b.chess).length).toBe(6);
  });
  it('коммерция T25: 19 в продаже из 26, цена с НДС 22 %', () => {
    const all = premisesOf({ all: true }, cat);
    const sale = premisesOf({}, cat);
    expect([all.length, sale.length]).toEqual([26, 19]);
    for (const p of sale) expect(Math.round(p.price / (1 + p.vatRate))).toBe(p.priceExVat);
  });
  it('ход строительства: ТЗ и ОЯ × 4 месяца, новые сверху, проценты — из projects.yaml (D47)', () => {
    expect(constructionOf('tz', cat).map((c) => c.id)).toEqual(['tz-2026-10', 'tz-2026-09', 'tz-2026-08', 'tz-2026-07']);
    expect(constructionOf(undefined, cat)).toHaveLength(8);
    expect(constructionOf('oy', cat)[0]?.progress[0]).toEqual({
      building: { id: 'oy-k1', n: 1, name: 'Корпус 1' },
      stage: 'roof',
      pct: 56,
      floorsDone: null,
    });
    expect(constructionOf('sg', cat)).toEqual([]);
  });
  it('документы, POI, агрегат паркинга очереди', () => {
    expect(documentsOf({ projectId: 'tz' }, cat)).toHaveLength(7);
    expect(documentsOf({ projectId: null }, cat).map((d) => d.type)).toEqual([
      'uk-contract',
      'acceptance',
      'booking-sample',
      'transfer-act',
    ]);
    expect(documentsOf({ phaseId: 'vl-1' }, cat)).toHaveLength(6);
    expect(documentsOf({ projectId: 'sg', types: ['rve'] }, cat)).toHaveLength(2);
    expect(poiOf('tz', cat)).toHaveLength(6);
    expect(parking({ phaseId: 'tz-1' }, cat)).toEqual({ count: 240, free: 130, priceFrom: 1_700_000, priceTo: 2_400_000 });
  });
  it('факты: «Потолки — от» (70 §70.14.2); порог семейной — из программы (18 750 000)', () => {
    expect(companyFacts(cat).ceilingsMin).toBe(2.9);
    expect(familyLimitPrice(cat)).toBe(18_750_000);
  });
  it('feedDescription — простой текст без U+00A0, U+202F (50 §50.7)', () => {
    for (const z of ['sg', 'sl', 'tz', 'oy'] as const) expect(feedDescription(z, {}, cat)).not.toMatch(/[\u00a0\u202f\u2011\u2060]/u);
    expect(plainText('19\u202f450\u00a0₽ 152\u2011ФЗ')).toBe('19 450 ₽ 152-ФЗ');
  });
});
