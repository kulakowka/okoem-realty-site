// Выборки и проекции (10 §10.26, §7.3 А2): посадочные (снимок §10.8), слаги 50 планировок, «от», факты D100,
// QueueLegal, feedDescription, паспорт вида на реальных лотах (10 §10.12).
import { describe, expect, it } from 'vitest';
import { ANCHOR, legendAt } from '../legend.ts';
import { isUnit, loadCatalog, type Catalog, type PhaseInfo } from './load.ts';
import {
  buildingLine,
  buildingView,
  buildingsOf,
  companyFacts,
  constructionOf,
  documentsOf,
  facetMatch,
  familyLimitPrice,
  aiZhks,
  feedDescription,
  fromLabel,
  activeOffers,
  chipOffers,
  getQueueLegal,
  isActive,
  LANDING_RULES,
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
  bucketsOf,
  quizBuckets,
  quizIssues,
  quizRound,
  sameLayoutOtherFloors,
  similar,
  similarPlans,
  storage,
  zhkFacts,
  zhkView,
} from './indexes.ts';
import { lotSlots, promoChips, slotLotOf, viewLine, zhkStage } from './status.ts';
import { dayMonth } from '../format.ts';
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
  it('ZhkView.salesStart → бейдж «Старт продаж» (30 §30.10): presale; после старта — ещё 30 дней (края 0 / 30 / 31)', () => {
    const day = (n: number) => new Date(Date.parse(`${cat.asOf}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
    const vl = zhkView('vl', cat);
    expect([vl.saleState, vl.salesStart, zhkStage(vl)?.kind]).toEqual(['presale', day(13), 'brand']); // D8: эпоха + 13
    // vl-1 стартовала d дней назад: очередь sale, ЖК sale
    const started = (d: number) =>
      zhkView('vl', {
        ...cat,
        phases: cat.phases.map((ph) => (ph.id === 'vl-1' ? ({ ...ph, saleState: 'sale', salesStart: day(-d) } as PhaseInfo) : ph)),
      });
    for (const [d, want] of [
      [0, day(0)],
      [30, day(-30)],
      [31, null],
    ] as const) {
      const z = started(d);
      expect([d, z.saleState, z.salesStart], `${d}`).toEqual([d, 'sale', want]);
      expect(zhkStage(z)?.kind, `${d}`).toBe(want ? 'brand' : 'neutral');
    }
    expect(zhkStage(started(0))?.text).toBe(`Старт продаж · ${dayMonth(day(0))}`);
    // у ЖК в продаже без недавнего старта и у сданных даты нет
    expect(['sg', 'sl', 'tz', 'oy'].map((z) => zhkView(z as 'sg', cat).salesStart)).toEqual([null, null, null, null]);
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
  const pages = cat.lots.filter(isUnit).filter((u) => u.hasPage);
  const free = cat.lots.filter(isUnit).filter((u) => u.inSale);
  const ids = (xs: readonly { id: string }[]) => xs.map((u) => u.id);
  it('похожие (B20, D90 п. 3, D137 п. 3): ≤ 4 свободных того же вида без самого лота; меньше — сколько нашлось', () => {
    const sizes = pages.map((me) => similar(me, 4, cat));
    expect(sizes.every((s, k) => s.every((u) => u.inSale && u.id !== pages[k]!.id && u.kind === pages[k]!.kind))).toBe(true);
    const hist = sizes.reduce<Record<number, number>>((h, s) => ({ ...h, [s.length]: (h[s.length] ?? 0) + 1 }), {});
    expect(hist).toEqual({ 0: 3, 1: 1, 2: 5, 3: 6, 4: 655 });
    // 0 — блока нет: ТХ СГ без своих ± 15/20 % (других ТХ в продаже нет), 2-комн. СЛ за 60 млн
    expect(ids(pages.filter((_, k) => !sizes[k]!.length))).toEqual(['sg-t2-1', 'sg-t6-4', 'sl-k2-17']);
  });
  it('похожие: ступень 0 — по букве 10 §10.26 (тот же ЖК и вид, ± 15 % площади, ± 20 % цены, ближе по цене) и идёт первой', () => {
    const letter = (me: (typeof pages)[number]) =>
      free
        .filter((u) => u.projectId === me.projectId && u.kind === me.kind && u.id !== me.id)
        .filter((u) => Math.abs(u.area / me.area - 1) <= 0.15 && Math.abs(u.price / me.price - 1) <= 0.2)
        .sort((a, b) => Math.abs(a.price - me.price) - Math.abs(b.price - me.price) || (a.id < b.id ? -1 : 1));
    const bad = pages.filter((me) => {
      const want = ids(letter(me)).slice(0, 8);
      return (
        ids(similar(me, 8, cat))
          .slice(0, want.length)
          .join() !== want.join()
      );
    });
    expect(ids(bad)).toEqual([]);
    // порог не формальность: есть кандидаты с площадью 15–25 % и ценой в пределах 20 % — в ступень 0 не попадают
    expect(pages.some((me) => free.some((u) => u.projectId === me.projectId && Math.abs(u.area / me.area - 1) > 0.15 && Math.abs(u.area / me.area - 1) <= 0.25 && Math.abs(u.price / me.price - 1) <= 0.2))).toBe(true); // prettier-ignore
  });
  it('похожие по D137 п. 3: тот же вид всюду; 0 — свой ЖК ± 15/20 %; 1 — другие ЖК, тот же roomsLegal (ТХ — любой), цена ± 35 %', () => {
    type U = (typeof pages)[number];
    const byPrice = (me: U) => (a: U, b: U) => Math.abs(a.price - me.price) - Math.abs(b.price - me.price) || (a.id < b.id ? -1 : 1);
    // своим расчётом, ступенями по тексту D137 п. 3 (20 §20.10 B20, 10 §10.26), без общей функции ранга
    const letter = (me: U) => {
      const pool = free.filter((u) => u.id !== me.id && u.kind === me.kind);
      const step0 = pool.filter(
        (u) => u.projectId === me.projectId && Math.abs(u.area / me.area - 1) <= 0.15 && Math.abs(u.price / me.price - 1) <= 0.2,
      );
      const step1 = pool.filter(
        (u) =>
          u.projectId !== me.projectId &&
          (me.kind === 'townhouse' || u.roomsLegal === me.roomsLegal) &&
          Math.abs(u.price / me.price - 1) <= 0.35,
      );
      return [...step0.sort(byPrice(me)), ...step1.sort(byPrice(me))].slice(0, 8);
    };
    const bad = pages.filter((me) => ids(similar(me, 8, cat)).join() !== ids(letter(me)).join());
    expect(ids(bad)).toEqual([]);
    const one = (id: string) =>
      ids(
        similar(
          pages.find((u) => u.id === id)!,
          4,
          cat,
        ),
      );
    // ревью data r2: sg-k7-6 (3-комн., 33,0 млн) — после трёх своих ступени 0 добирает 3-комн. другого ЖК (tz-k3-16,
    // 33,2 млн, в ± 35 %), а не 2-комн. своего (sg-k10-5, 28,4 млн)
    expect(one('sg-k7-6')).toEqual(['sg-k10-4', 'sg-k14-6', 'sg-k9-36', 'tz-k3-16']);
    // ТХ — только ТХ: sg-t3-1 → sg-t2-1 (свой ± 15/20 %); квартиры к ТХ и ТХ к квартирам не идут (было — до D137)
    expect(one('sg-t3-1')).toEqual(['sg-t2-1']);
    expect(one('sg-t2-1')).toEqual([]);
    // 5-комн. СЛ (115 млн) — свои; 5-комн. других ЖК в ± 35 % нет, ТХ sg-t2-1 — другой вид
    expect(one('sl-k2-16')).toEqual(['sl-k2-19', 'sl-k1-31']);
    expect(one('tz-k4-118')).toEqual(['tz-k4-124', 'tz-k5-14', 'tz-k6-61', 'tz-k6-67']);
    // предел ± 35 % у ступени 1 — граница включительно: 3-комн. другого ЖК ровно на +35 % — в ступени, на +35,1 % — нет
    const me = pages.find((u) => u.id === 'sg-k7-6')!;
    const at = (price: number) => ({ ...cat, lots: cat.lots.map((l) => (l.id === 'tz-k3-16' ? { ...l, price } : l)) });
    expect(me.price % 100).toBe(0); // 1,35 × и 0,65 × цены — целые рубли
    expect(ids(similar(me, 9999, at((me.price / 100) * 135)))).toContain('tz-k3-16');
    expect(ids(similar(me, 9999, at((me.price / 100) * 135 + 1)))).not.toContain('tz-k3-16');
    expect(ids(similar(me, 9999, at((me.price / 100) * 65)))).toContain('tz-k3-16');
    expect(ids(similar(me, 9999, at((me.price / 100) * 65 - 1)))).not.toContain('tz-k3-16');
    // ТХ другого ЖК — любой комнатности (D137 «у ТХ — любой»): ТХ ВЛ в продаже нет, поэтому синтетика — ТХ СГ в другом ЖК
    const th = pages.find((u) => u.id === 'sg-t3-1')!;
    const moved = {
      ...cat,
      lots: cat.lots.map((l) => (l.id === 'sg-t6-4' ? { ...l, projectId: 'sl' as const, price: th.price * 0.8 } : l)),
    };
    expect(ids(similar(th, 8, moved))).toEqual(['sg-t2-1', 'sg-t6-4']);
    // добор из других ЖК на демо: у 11 лотов, вся четвёрка — тот же вид; у сданных (СГ, СЛ) — и строящиеся (D137)
    const short = pages.filter((x) => similar(x, 4, cat).some((u) => u.projectId !== x.projectId));
    expect(short.length).toBe(11);
    for (const x of short)
      expect(
        similar(x, 4, cat)
          .filter((u) => u.projectId !== x.projectId)
          .every((u) => u.roomsLegal === x.roomsLegal && Math.abs(u.price / x.price - 1) <= 0.35),
        x.id,
      ).toBe(true);
    expect(short.filter((x) => x.saleState === 'built' && similar(x, 4, cat).some((u) => u.saleState !== 'built')).length).toBe(11);
  });
  it('«на других этажах» (20 §20.10 п. 5): та же планировка, этаж ≠ свой, без повторов «№ · этаж», ≤ 8, по этажу', () => {
    let sameFloor = 0;
    for (const me of pages) {
      const o = sameLayoutOtherFloors(me, cat);
      expect(o.length, me.id).toBeLessThanOrEqual(8);
      expect(
        o.every((u) => u.floorPlanId === me.floorPlanId && u.id !== me.id && u.hasPage),
        me.id,
      ).toBe(true);
      sameFloor += o.filter((u) => u.floor === me.floor).length;
      expect(new Set(o.map((u) => `${u.number}·${u.floor}`)).size, me.id).toBe(o.length);
      expect(
        o.map((u) => u.floor),
        me.id,
      ).toEqual(o.map((u) => u.floor).sort((a, b) => a - b));
      // свой стояк (корпус, секция, позиция) — весь, пока влезает в 8
      const riser = pages.filter((u) => u.kind === 'apartment' && me.kind === 'apartment' && u.buildingId === me.buildingId && u.sectionId === me.sectionId && u.pos === me.pos && u.floorPlanId === me.floorPlanId && u.floor !== me.floor); // prettier-ignore
      if (riser.length <= 8)
        expect(
          riser.every((u) => o.includes(u)),
          me.id,
        ).toBe(true);
    }
    expect(sameFloor).toBe(0); // было 1 552 строки «того же этажа» у 271 лота
    const sg = pages.find((u) => u.id === 'sg-k7-3')!;
    expect(sameLayoutOtherFloors(sg, cat).map((u) => [u.id, u.floor])).toEqual([['sg-k11-14', 2]]);
    // tz-k4-118 (эт. 4): свой корпус ближе по этажу — раньше чужих
    const tz = sameLayoutOtherFloors(
      pages.find((u) => u.id === 'tz-k4-118')!,
      cat,
    );
    expect(tz.filter((u) => u.buildingId === 'tz-k4').length).toBe(
      pages.filter((u) => u.buildingId === 'tz-k4' && u.floorPlanId === tz[0]!.floorPlanId && u.floor !== 4).length,
    );
  });
  it('квиз (80 §80.10.2): демо — P20…P80 свободных nearest-rank ∪ {50, 80, 120} млн → [14, 18, 21, 25, 50, 80], VIP — от 80', () => {
    const s = free.map((u) => u.price).sort((a, b) => a - b);
    const rank = (p: number) => s[Math.ceil(p * s.length) - 1]!;
    const round = (v: number) => (v <= 30e6 ? Math.round(v / 1e6) * 1e6 : Math.round(v / 5e6) * 5e6);
    expect([0.2, 0.4, 0.6, 0.8].map((p) => round(rank(p)))).toEqual([14e6, 18e6, 21e6, 25e6]);
    const q = quizBuckets(cat);
    expect(q.edges).toEqual([14e6, 18e6, 21e6, 25e6, 50e6, 80e6]); // 120 > максимума 116,6 — нет
    expect(q.buckets).toEqual([[0, 14e6], [14e6, 18e6], [18e6, 21e6], [21e6, 25e6], [25e6, 50e6], [50e6, 80e6], [80e6, null]]); // prettier-ignore
    expect([q.vip, q.vipFrom]).toEqual([6, 80_000_000]);
    // тест 80: 5–9 корзин, в не-VIP ≥ 3 лотов
    const count = ([lo, hi]: [number, number | null]) => s.filter((p) => p >= lo && (hi === null || p < hi)).length;
    expect(q.buckets.length).toBeGreaterThanOrEqual(5);
    expect(q.buckets.length).toBeLessThanOrEqual(9);
    expect(
      q.buckets
        .slice(0, q.vip)
        .map(count)
        .every((n) => n >= 3),
    ).toBe(true);
    expect(count(q.buckets[q.vip]!)).toBeGreaterThan(0);
  });
  it('квиз: края правил bucketsOf — nearest-rank, шаг 1/5 млн у 30 млн, 1,15 × предыдущей, > максимума, VIP', () => {
    const M = 1e6;
    const edges = (xs: number[], vip = 80) =>
      bucketsOf(
        xs.map((x) => x * M),
        vip * M,
      ).edges.map((e) => e / M);
    // nearest-rank: n = 10, P20 — 2-я цена (floor(p·n) дал бы 3-ю)
    expect(edges([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((x) => x * 10))).toEqual([20, 40, 50, 60, 80]);
    // ≤ 30 млн — до 1 млн: 22,4 → 22 (шаг 5 — 20, ceil — 23), 29,6 → 30 (floor — 29); выше — до 5 млн: 31 → 30 = дубль
    // (ceil дал бы 35), 43 → 45 (floor — 40, шаг 1 — 43)
    expect(edges([10, 22.4, 22.4, 29.6, 29.6, 31, 31, 31, 31, 200])).toEqual([22, 30, 50, 80, 120]);
    // D137 п. 4: {50, 80, 120} важнее квантилей — 45 < 50 / 1,15 выпадает квантиль 45, а не граница 50 (было [20, 45, 80, 120])
    expect(edges([10, 20, 20, 20, 43, 43, 43, 43, 200, 200])).toEqual([20, 50, 80, 120]);
    // и сверху: квантиль 55 < 1,15 × 50 — выпадает он; 90 < 1,15 × 80 — тоже (хотя 120 ≥ 1,15 × 90)
    expect(edges([10, 20, 20, 55, 55, 90, 90, 90, 90, 200])).toEqual([20, 50, 80, 120]);
    // порог VIP важнее {50, 80, 120}: при vipThreshold 75 граница 80 (< 1,15 × 75) выпадает, VIP — ровно с 75
    expect(edges([10, 20, 20, 40, 40, 60, 60, 100, 100, 200], 75)).toEqual([20, 40, 50, 60, 75, 100, 120]);
    expect([30.4, 30.6, 32.4, 32.6].map((x) => quizRound(x * M) / M)).toEqual([30, 30, 30, 35]);
    // < 1,15 × предыдущей — нет: 14 → 15 (< 16,1) выпадает, 17 остаётся; границы > максимума — нет
    expect(edges([10, 14, 14, 15, 15, 17, 17, 18, 18, 19])).toEqual([14, 17]);
    // 1,10 × — меньше 1,15: 22 после 20 выпадает (порог 1,1 её бы оставил)
    expect(edges([18, 20, 20, 22, 22, 30])).toEqual([20]);
    // ровно 1,15 × — остаётся; граница = максимуму — остаётся
    expect(bucketsOf([10, 20, 20, 23, 23, 50].map((x) => x * M), 50 * M)).toEqual({
      edges: [20 * M, 23 * M, 50 * M],
      buckets: [[0, 20 * M], [20 * M, 23 * M], [23 * M, 50 * M], [50 * M, null]],
      vip: 3,
      vipFrom: 50 * M,
    }); // prettier-ignore
    expect(bucketsOf([5 * M, 6 * M], 80 * M).vip).toBe(-1);
    expect(bucketsOf([], 80 * M)).toEqual({ edges: [], buckets: [], vip: -1, vipFrom: 80 * M });
  });
  it('квиз: граница ≤ минимума выпадает; vipThreshold — граница и при < 1,15 × вытесняет квантиль (D52)', () => {
    const M = 1e6;
    // цены 60–250 млн (ревью data r2): по букве 50 давала пустую [0; 50), а 80 < 1,15 × 70 выпадала — лот за 90 млн
    // оказывался вне VIP. Теперь: 50 ≤ минимума — нет, 80 вытесняет 70
    const high = [60, 70, 90, 100, 110, 130, 150, 180, 200, 250].map((x) => x * M);
    const h = bucketsOf(high, 80 * M);
    expect(h.edges).toEqual([80, 100, 120, 180].map((x) => x * M));
    expect([h.vip, h.buckets[h.vip]]).toEqual([1, [80 * M, 100 * M]]);
    // P20 = минимуму — граница там же, корзина под ней пуста: выпадает
    expect(
      bucketsOf(
        [12, 12, 12, 30, 40, 60, 90, 100].map((x) => x * M),
        80 * M,
      ).edges[0],
    ).toBeGreaterThan(12 * M);
    // P80 ≈ 75 млн: по букве 80 < 1,15 × 75 выпадала, VIP — с 120 или нет вовсе (лоты 100 и 115 — не VIP)
    const p80 = bucketsOf(
      [12, 20, 25, 30, 40, 50, 60, 75, 100, 115].map((x) => x * M),
      80 * M,
    );
    expect(p80.edges).toEqual([20, 30, 50, 80].map((x) => x * M));
    expect(p80.buckets[p80.vip]).toEqual([80 * M, null]);
    // порог не из {50, 80, 120} — тоже граница (D52: VIP — «бюджет ≥ vipThreshold»)
    expect(bucketsOf([10, 20, 30, 40, 60, 70, 90, 110, 130, 150].map((x) => x * M), 100 * M).buckets.find(([lo]) => lo >= 100 * M)?.[0]).toBe(100 * M); // prettier-ignore
  });
  it('квиз: самопроверка quizIssues (5–9 корзин, в не-VIP ≥ 3, VIP с vipThreshold) — quizBuckets падает, демо чисто', () => {
    const M = 1e6;
    const prices = free.map((u) => u.price);
    expect(quizIssues(quizBuckets(cat), prices)).toEqual([]);
    expect(
      quizIssues(
        bucketsOf(
          [5, 6].map((x) => x * M),
          80 * M,
        ),
        [5 * M, 6 * M],
      ),
    ).toEqual(['корзин 2, нужно 5–9', '[0; 6) млн — 1 лот, в не-VIP нужно ≥ 3', '[6; ∞) млн — 1 лот, в не-VIP нужно ≥ 3']);
    // 10 корзин bucketsOf не даст (≤ 4 квантиля + {50, 80, 120} + порог), самопроверка держит и верх
    const ten = Array.from({ length: 9 }, (_, i) => (i + 1) * 10 * M);
    const wide = { edges: ten, buckets: [0, ...ten].map((lo, i): [number, number | null] => [lo, ten[i] ?? null]), vip: 9, vipFrom: 90 * M }; // prettier-ignore
    expect(
      quizIssues(
        wide,
        [0, ...ten].flatMap((lo) => [lo, lo + 1, lo + 2].map((x) => x + M)),
      ),
    ).toEqual(['корзин 10, нужно 5–9']);
    const high = [60, 70, 90, 100, 110, 130, 150, 180, 200, 250].map((x) => x * M);
    expect(quizIssues(bucketsOf(high, 80 * M), high)).toEqual(['[0; 80) млн — 2 лота, в не-VIP нужно ≥ 3']);
    // VIP-ветка не с порога: корзины по букве до правки D52
    const letter = { edges: [70, 100, 120, 180].map((x) => x * M), vipFrom: 80 * M, vip: 2, buckets: [[0, 70 * M], [70 * M, 100 * M], [100 * M, 120 * M], [120 * M, 180 * M], [180 * M, null]] as [number, number | null][] }; // prettier-ignore
    expect(quizIssues(letter, high)).toEqual(['[0; 70) млн — 1 лот, в не-VIP нужно ≥ 3', '[70; 100) млн — 2 лота, в не-VIP нужно ≥ 3', 'VIP-ветка не с 80 млн (D52): с 100']); // prettier-ignore
    expect(quizIssues({ ...letter, vip: -1 }, high).at(-1)).toBe('VIP-ветка не с 80 млн (D52): VIP-корзины нет');
    // каталог только из СЛ (6 свободных) — корзин мало: исключение, а не пустой шаг квиза
    const sl = { ...cat, lots: cat.lots.filter((l) => !isUnit(l) || l.projectId === 'sl') };
    expect(() => quizBuckets(sl)).toThrow(/^\[quiz\] корзины бюджета на 2026-11-01 \(80 §80\.10\.2\): корзин \d, нужно 5–9/);
    // ровно одно нарушение — тоже исключение (ревью data r3 adversary, Q6): в [50; 80) млн 2 свободных из 7, квантили те же
    const mid = free.filter((u) => u.price >= 50 * M && u.price < 80 * M).sort((a, b) => a.price - b.price);
    expect(mid.length).toBe(7);
    const drop = new Set(ids(mid.slice(2)));
    const one = { ...cat, lots: cat.lots.map((l) => (isUnit(l) && drop.has(l.id) ? { ...l, inSale: false } : l)) };
    expect(() => quizBuckets(one)).toThrow(
      /^\[quiz\] корзины бюджета на 2026-11-01 \(80 §80\.10\.2\): \[50; 80\) млн — 2 лота, в не-VIP нужно ≥ 3$/,
    );
  });
  it('акции: T20 — при end ≥ asOf − 30 (край: −30 дней — да, −31 — нет)', () => {
    expect(publishedOffers(cat).map((o) => o.id)).toEqual(['vl-pervye-20', 'tz-terrasy-5', 'oy-parking-30']);
    const o = cat.offers[0]!;
    const ended = (end: string) => publishedOffers({ ...cat, offers: [{ ...o, end: end as typeof o.end }] }).length;
    expect([ended('2026-10-02'), ended('2026-10-01')]).toEqual([1, 0]); // asOf 2026-11-01 − 30 = 2026-10-02
  });
});

describe('края спецификации на синтетике (ревью data r2): данных демо на этих краях нет', () => {
  const units = cat.lots.filter(isUnit);
  const day = (n: number) => new Date(Date.parse(`${cat.asOf}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const offer = (id: string, patch: { start?: string; end?: string }): Catalog => ({
    ...cat,
    offers: cat.offers.map((o) => (o.id === id ? ({ ...o, ...patch } as typeof o) : o)),
  });
  const PROMO = 'tz-terrasy-5';
  const promoLot = units.find((u) => u.promoIds.includes(PROMO) && u.priceOld !== undefined)!;
  const ids = (xs: readonly { id: string }[]) => xs.map((x) => x.id);

  it('акция: последний день (asOf = end) и день старта — ещё идёт; end + 1 и start − 1 — нет (10 §10.19, D83)', () => {
    const o = { start: day(-10), end: day(10) };
    expect([day(-11), day(-10), day(0), day(10), day(11)].map((d) => isActive(o, d))).toEqual([false, true, true, true, false]);
    const last = offer(PROMO, { end: cat.asOf });
    const over = offer(PROMO, { end: day(-1) });
    const first = offer(PROMO, { start: cat.asOf });
    const soon = offer(PROMO, { start: day(1) });
    expect([last, first, over, soon].map((c) => ids(activeOffers(c)).includes(PROMO))).toEqual([true, true, false, false]);
    // чипы D83: идущие и будущие — до конца включительно
    expect([last, soon, over].map((c) => ids(chipOffers(c)).includes(PROMO))).toEqual([true, true, false]);
    // проекция лота: в последний день — зачёркнутая цена и чип «до {end}», после — нет
    expect(lotView(promoLot.id, last).promo?.end).toBe(cat.asOf);
    expect(lotView(promoLot.id, over).promo).toBeNull();
  });
  it('эскроу: банк декларации, если задан, иначе company.bank (10 §10.26, 70 §70.3.2)', () => {
    const bank = { name: 'АО «Эскроу-банк» (демо)', license: '№ 0001' };
    const own: Catalog = {
      ...cat,
      phases: cat.phases.map((ph) =>
        ph.id === 'tz-1' ? ({ ...ph, declaration: { ...ph.declaration!, escrowBank: bank } } as PhaseInfo) : ph,
      ),
    };
    expect(getQueueLegal('tz-1', own).escrowBank).toEqual(bank);
    expect(getQueueLegal('tz-2', own).escrowBank).toEqual(cat.company.bank);
    expect(getQueueLegal('tz-1', cat).escrowBank).toEqual(cat.company.bank);
    expect(getQueueLegal('sl-1', own).escrowBank).toBeNull(); // dkp — эскроу нет
  });
  it('подборки 50 §50.4: потолок ≥ 3,3 и цена ≤ порога семейной — края включительно', () => {
    const flat = units.find((u) => u.kind === 'apartment' && u.inSale)!;
    const high = facetMatch('s-vysokimi-potolkami', cat);
    expect([3.29, 3.3, 3.31].map((ceiling) => high({ ...flat, ceiling }))).toEqual([false, true, true]);
    const limit = familyLimitPrice(cat);
    const family = facetMatch('pod-semeynuyu-ipoteku', cat);
    expect([limit - 1, limit, limit + 1].map((price) => family({ ...flat, price }))).toEqual([true, true, false]);
    // ТХ в подборки квартир не попадают и на краю
    const th = units.find((u) => u.kind === 'townhouse')!;
    expect([high({ ...th, ceiling: 3.3 }), family({ ...th, price: limit })]).toEqual([false, false]);
  });
  it('D94: датированная подборка в одном корпусе не проходит (dateBuildings ≥ 2), даже при ≥ 10 лотах', () => {
    const facet = 'sdacha-2027';
    const set = lotsOf({ facet }, cat);
    const per = Map.groupBy(set, (u) => u.buildingId);
    const [top, lots] = [...per].sort((a, b) => b[1].length - a[1].length)[0]!;
    expect(lots.length).toBeGreaterThanOrEqual(LANDING_RULES.dateMin);
    // свободные подборки — только из одного корпуса: остальные лоты подборки сняты
    const one: Catalog = { ...cat, lots: cat.lots.filter((l) => !set.some((u) => u.id === l.id) || l.buildingId === top) };
    const row = landings(one).near.find((n) => n.facet === facet);
    expect(row && [row.count, row.fail.includes('buildings')]).toEqual([lots.length, true]);
    // контроль: в двух корпусах — правила корпусов нет
    const two = [...per]
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 2)
      .map(([b]) => b);
    const pair: Catalog = { ...cat, lots: cat.lots.filter((l) => !set.some((u) => u.id === l.id) || two.includes(l.buildingId)) };
    const both = landings(pair);
    expect(both.pages.some((n) => n.facet === facet) || !both.near.find((n) => n.facet === facet)?.fail.includes('buildings')).toBe(true);
  });
  it('ZhkView.salesStart в sale: два старта за 30 дней — последний, порядок очередей не важен', () => {
    const starts = (a: string, b: string): Catalog => ({
      ...cat,
      phases: cat.phases.map((ph) =>
        ph.id === 'tz-1' ? ({ ...ph, salesStart: a } as PhaseInfo) : ph.id === 'tz-2' ? ({ ...ph, salesStart: b } as PhaseInfo) : ph,
      ),
    });
    expect(zhkView('tz', starts(day(-20), day(-5))).salesStart).toBe(day(-5));
    expect(zhkView('tz', starts(day(-5), day(-20))).salesStart).toBe(day(-5));
    expect(zhkView('tz', starts(day(-31), day(-40))).salesStart).toBeNull();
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
  it('feedDescription (D92, D135, D137 п. 7): даты с «года»; сданные с ИИ-кадрами — «Изображения — визуализация.»', () => {
    const tz = lotView('tz-k4-118', cat);
    expect(sp(feedDescription('oy', {}, cat))).toBe(
      'Застройщик — ООО «СЗ „Окоём Яр“». Проектная декларация — на наш.дом.рф. Изображения — визуализация. Цена на 1 ноября 2026 года, не оферта. Демо-проект: компания вымышленная.',
    );
    expect(sp(feedDescription('sl', { demo: false }, cat))).toBe(
      'Продавец — ООО «СЗ „Окоём Липы“». Дом введён в эксплуатацию 20 ноября 2025 года. Изображения — визуализация.',
    );
    expect(sp(feedDescription('sg', {}, cat))).toBe(
      'Продавец — ООО «СЗ „Окоём Гряда“». Дома введены в эксплуатацию: 1-я очередь — 20 декабря 2022 года; 2-я очередь — 10 сентября 2024 года. Изображения — визуализация. Демо-проект: компания вымышленная.',
    );
    // без ИИ-кадров (фото сданного дома) — концовка D92 без пометки; у строящихся пометка есть всегда
    expect(sp(feedDescription('sl', { demo: false, ai: false }, cat))).toBe(
      'Продавец — ООО «СЗ „Окоём Липы“». Дом введён в эксплуатацию 20 ноября 2025 года.',
    );
    expect(sp(feedDescription('oy', { ai: false }, cat))).toContain('Изображения — визуализация.');
    // признак — из манифеста media: в демо ИИ-кадры у всех пяти ЖК; нет файла — пусто
    expect([...aiZhks()].sort()).toEqual(['oy', 'sg', 'sl', 'tz', 'vl']);
    expect(aiZhks('/нет/media-manifest.json').size).toBe(0);
    // у лота — по его ЖК
    const sl = cat.lots.find((l) => l.id === 'sl-k2-19')!;
    expect(sp(feedDescription(sl as Parameters<typeof feedDescription>[0], { demo: false }, cat))).toMatch(
      /года\. Изображения — визуализация\.$/,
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
  it('PlanView: наружное с `part`; T07 — номинал геометрии (D90 п. 2): Σ + Σ part = areaNominal точно, поправка последней строки ≤ D75', () => {
    const FIXTURES = new Set(['L03', 'L05', 'L13', 'L24', 'L30', 'L31', 'L37', 'L39', 'T04']);
    let fitted = 0;
    const bad = cat.floorPlans.flatMap((fp) => {
      const v = planView(fp.id, cat);
      if (v.outdoor.some((o) => o.part !== outdoorPart(o))) return [`${fp.id}: part ≠ outdoorPart`];
      const raw = cat.derived?.[v.layoutId]?.rooms;
      if (!v.explication || !raw) return v.explication || raw ? [`${fp.id}: экспликация без геометрии`] : [];
      const sum = v.explication.reduce((s, r) => s + r.area, 0) + v.outdoor.reduce((s, o) => s + o.part, 0);
      if (Math.abs(sum - v.areaNominal) > 1e-9) return [`${fp.id}: Σ ${sum.toFixed(2)} ≠ ${v.areaNominal}`];
      // имена и площади геометрии — как есть, кроме последней строки; её поправка — в пределах D75
      const tol = FIXTURES.has(fp.layoutId) ? 0.01 : 0.1;
      const head = v.explication.slice(0, -1);
      if (head.some((r, k) => r.name !== raw[k]!.name || r.area !== Math.round(raw[k]!.area * 100) / 100))
        return [`${fp.id}: строки ≠ геометрии`];
      const fix = Math.abs(v.explication.at(-1)!.area - raw.at(-1)!.area);
      if (fix > 0.005) fitted++;
      return fix <= tol + 1e-9 ? [] : [`${fp.id}: поправка ${fix.toFixed(2)} > ${tol}`];
    });
    expect(bad).toEqual([]);
    expect(fitted).toBeGreaterThan(0); // просьба lot: 25 из 50 расходились на 0,01–0,04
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
    // D141 п. 4: блок ТХ — свой файл генплана `genplan-{zhk}-t{n}.svg` (был null); есть ли он — решает plans
    expect([buildingView('sg-t2', cat).genplanFile, buildingView('sg-t2', cat).chess]).toEqual(['/plans/genplan-sg-t2.svg', null]);
    expect(buildingLine(b)).toBe('Корпус 4: 9 этажей, 3 секции, 68 из 146 в продаже, ввод IV кв. 2027, отделка предчистовая');
    expect(buildingLine(buildingView('sl-k1', cat))).toBe(
      'Корпус 1: 6 этажей, 3 секции, 3 из 45 в продаже, дом введён в эксплуатацию 20 ноября 2025 года, без отделки',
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

// Таблица ожиданий проекций своим расчётом из сырых данных каталога (ревью data r1 10.11: 10 мутаций жили) — как
// feeds.test.ts: поле проекции = формула из 10 §10.26 по очередям, корпусам и лотам, плюс края, где формулы расходятся
describe('проекции: значения = свой расчёт из данных (zhkFacts, zhkView, planView, similarPlans, buildingView, lotSlots)', () => {
  const units = cat.lots.filter(isUnit);
  const ZK = ['sg', 'sl', 'tz', 'oy', 'vl'] as const;
  const siteOf = (z: string) => cat.phases.filter((ph) => ph.projectId === z && ph.saleState !== 'concept');
  const first = (xs: (string | undefined | null)[]) => xs.filter((x): x is string => !!x).sort()[0] ?? null;
  const priceSetOf = (z: string) => {
    const site = units.filter((u) => u.projectId === z && u.saleState !== 'concept');
    const sale = site.filter((u) => u.inSale);
    return sale.length ? sale : site.filter((u) => u.saleState === 'presale' && u.status === 'free');
  };

  it('zhkFacts: ввод — ближайший квартал несданных очередей, builtDates — РВЭ сданных', () => {
    const want = (z: string) => ({
      readyQuarter: first(
        siteOf(z)
          .filter((ph) => ph.state === 'unfinished')
          .map((ph) => ph.readyQuarter),
      ),
      builtDates: siteOf(z).flatMap((ph) => (ph.saleState === 'built' && ph.rve ? [ph.rve.date] : [])),
    });
    expect(ZK.map((z) => [z, zhkFacts(z, cat).readyQuarter, zhkFacts(z, cat).builtDates])).toEqual(
      ZK.map((z) => [z, want(z).readyQuarter, want(z).builtDates]),
    );
    // края: min ≠ max у ТЗ и ОЯ (две очереди с разным вводом), у сданных СГ и СЛ даты РВЭ есть
    expect([zhkFacts('tz', cat).readyQuarter, zhkFacts('oy', cat).readyQuarter]).toEqual(['2027-Q2', '2027-Q4']);
    const max = (z: string) =>
      siteOf(z)
        .filter((ph) => ph.state === 'unfinished')
        .map((ph) => ph.readyQuarter)
        .sort()
        .at(-1);
    expect([max('tz'), max('oy')]).toEqual(['2027-Q4', '2028-Q3']);
    expect([zhkFacts('sg', cat).builtDates.length, zhkFacts('sl', cat).builtDates.length]).toEqual([2, 1]);
  });

  it('дорога до МКАД: дата оценки (70 §70.7, B06) в ZhkView и zhkFacts — из данных ЖК, сдвигается с эпохой (D7)', () => {
    for (const z of ['sg', 'sl', 'tz', 'oy', 'vl'] as const) {
      const v = zhkView(z, cat).minsToMkad;
      expect([z, v.asOf]).toEqual([z, '2026-10-29']); // четверг окна «вт–чт» — не asOf каталога
      expect([z, zhkFacts(z, cat).minsToMkad]).toEqual([z, { am: v.am, pm: v.pm, asOf: v.asOf }]);
    }
    expect(zhkView('tz', loadCatalog(legendAt('2027-01-10'))).minsToMkad.asOf).toBe('2027-01-07'); // Δ 70 дней
  });
  it('zhkView: ключи и ввод — ближайшие; «от — до» и ₽/м² — по набору цены; офис — вид по каталогу офисов', () => {
    const kind = (id: string) => {
      const o = cat.company.salesOffices.find((x) => x.id === id)!;
      return o.showroom ? 'showroom' : id === 'office-main' ? 'office' : 'pavilion';
    };
    for (const z of ZK) {
      const v = zhkView(z, cat);
      const unf = siteOf(z).filter((ph) => ph.state === 'unfinished');
      const set = priceSetOf(z);
      const p = cat.projects.find((x) => x.id === z)!;
      expect(
        {
          readyQuarter: v.readyQuarter,
          keysQuarter: v.keysQuarter,
          priceFrom: v.priceFrom,
          priceTo: v.priceTo,
          ppmFrom: v.ppmFrom,
          office: v.office,
        },
        z,
      ).toEqual({
        readyQuarter: first(unf.map((ph) => ph.readyQuarter)),
        keysQuarter: first(unf.map((ph) => ph.keysByDdu)),
        priceFrom: set.length ? Math.min(...set.map((u) => u.price)) : null,
        priceTo: set.length ? Math.max(...set.map((u) => u.price)) : null,
        ppmFrom: set.length ? Math.min(...set.map((u) => u.ppm)) : null,
        office: { kind: kind(p.salesOfficeId), id: p.salesOfficeId },
      });
    }
    // края: ключи есть у строящихся (бейдж «Строится · ключи с {квартал}», D134 п. 5), «до» > «от», все три вида офиса
    expect(['tz', 'oy', 'vl'].map((z) => zhkView(z as 'tz', cat).keysQuarter !== null)).toEqual([true, true, true]);
    expect(ZK.every((z) => (zhkView(z, cat).priceTo ?? 0) > (zhkView(z, cat).priceFrom ?? 0))).toBe(true);
    expect(ZK.map((z) => zhkView(z, cat).office.kind)).toEqual(['office', 'office', 'pavilion', 'pavilion', 'showroom']);
  });

  it('planView (50 планировок): цена — свободные в продаже, у presale — свободные очереди со старта; этажи, корпуса, счётчики', () => {
    const plans = cat.floorPlans.filter((f) => f.status === 'active');
    let presalePriced = 0;
    for (const fp of plans) {
      const v = planView(fp.id, cat);
      const lots = units.filter((u) => u.floorPlanId === fp.id && u.saleState !== 'concept');
      const free = lots.filter((u) => u.inSale);
      const presale = lots.length > 0 && lots.every((u) => u.saleState === 'presale');
      const priced = presale ? lots.filter((u) => u.status === 'free') : free;
      const fl = (priced.length ? priced : lots).map((u) => u.floor);
      if (presale && priced.length) presalePriced++;
      expect([v.state, v.priceFrom, v.priceTo, v.freeCount, v.lotsCount, v.floors, v.buildings.map((b) => b.id)], fp.id).toEqual([
        presale ? 'presale' : free.length ? 'sale' : 'soldout',
        priced.length ? Math.min(...priced.map((u) => u.price)) : null,
        priced.length ? Math.max(...priced.map((u) => u.price)) : null,
        free.length,
        lots.length,
        fl.length ? [Math.min(...fl), Math.max(...fl)] : null,
        [...new Set(free.map((u) => u.buildingId))].sort(
          (a, b) => cat.buildings.find((x) => x.id === a)!.n - cat.buildings.find((x) => x.id === b)!.n,
        ),
      ]);
    }
    // край: 11 планировок ВЛ в presale — цена со старта продаж есть (PlanCard «Цена со старта продаж от …»), в продаже 0
    expect(presalePriced).toBe(11);
    const vl = plansOf('vl', cat);
    expect([vl.length, vl.every((p) => p.freeCount === 0 && p.priceFrom !== null)]).toEqual([11, true]);
  });

  it('similarPlans: тот же ЖК, ± 1 комната или ± 15 % площади, ближе по площади; правило различимо на демо', () => {
    const rule = (roomsDelta: (d: number) => boolean, share: number) => (fpId: string) => {
      const me = planView(fpId, cat);
      return plansOf(me.zhk.id, cat)
        .filter(
          (v) => v.id !== me.id && (roomsDelta(Math.abs(v.rooms - me.rooms)) || Math.abs(v.areaNominal / me.areaNominal - 1) <= share),
        )
        .sort((a, b) => Math.abs(a.areaNominal - me.areaNominal) - Math.abs(b.areaNominal - me.areaNominal) || (a.id < b.id ? -1 : 1))
        .slice(0, 4)
        .map((v) => v.id)
        .join();
    };
    const all = ZK.flatMap((z) => plansOf(z, cat).map((p) => p.id));
    const want = rule((d) => d <= 1, 0.15);
    expect(
      all.filter(
        (id) =>
          similarPlans(id, 4, cat)
            .map((v) => v.id)
            .join() !== want(id),
      ),
    ).toEqual([]);
    // мутации ревью меняют вывод: «< 1 комнаты» — у 44, порог 25 % — у 4 планировок
    expect(all.filter((id) => rule((d) => d < 1, 0.15)(id) !== want(id)).length).toBe(44);
    expect(all.filter((id) => rule((d) => d <= 1, 0.25)(id) !== want(id)).length).toBe(4);
  });

  it('buildingView: секции — свободные в продаже (inSale), не статус; у ВЛ (presale) свободных в продаже 0', () => {
    const houses = cat.buildings.filter((b) => cat.phases.find((ph) => ph.id === b.phaseId)!.saleState !== 'concept');
    for (const b of houses) {
      const v = buildingView(b.id, cat);
      const mine = units.filter((u) => u.buildingId === b.id);
      const free = mine.filter((u) => u.inSale);
      expect([v.sections, v.counts, v.priceFrom, v.priceTo], b.id).toEqual([
        cat.sections
          .filter((s) => s.buildingId === b.id)
          .map((s) => {
            const sec = mine.filter((u) => u.kind === 'apartment' && u.sectionId === s.id);
            return { id: s.id, n: s.n, total: sec.length, free: sec.filter((u) => u.inSale).length };
          }),
        {
          total: mine.length,
          free: free.length,
          reserved: mine.filter((u) => u.status === 'reserved').length,
          sold: mine.filter((u) => u.status === 'sold').length,
          closed: mine.filter((u) => u.status === 'closed').length,
        },
        free.length ? Math.min(...free.map((u) => u.price)) : null,
        free.length ? Math.max(...free.map((u) => u.price)) : null,
      ]);
    }
    // край: у ВЛ лоты свободны по статусу, но не в продаже — free по статусу дал бы 15 из 15
    const vlSections = buildingsOf('vl', cat).flatMap((b) => b.sections);
    expect(vlSections.length).toBeGreaterThan(0);
    expect(vlSections.every((s) => s.free === 0)).toBe(true);
    expect(units.some((u) => u.projectId === 'vl' && u.status === 'free')).toBe(true);
  });

  it('lotSlots ТХ: участок в сотках — round(м²/10)/10 (не floor): sg-t2-1 «3,1», sg-t6-4 «1,7»', () => {
    const th = units.filter((u) => u.kind === 'townhouse' && u.hasPage);
    for (const u of th) {
      const s = (Math.round((u.kind === 'townhouse' ? u.plotArea : 0) / 10) / 10).toFixed(1).replace('.', ',');
      expect(lotSlots(slotLotOf(lotView(u, cat))).placeShort, u.id).toContain(`участок ${s} сот.`);
    }
    const sot = (id: string) => /участок ([\d,]+)/.exec(lotSlots(slotLotOf(lotView(id, cat))).placeShort)?.[1];
    expect([sot('sg-t2-1'), sot('sg-t6-4')]).toEqual(['3,1', '1,7']);
  });
});
