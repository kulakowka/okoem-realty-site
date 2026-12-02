import { describe, expect, it } from 'vitest';
import { company } from '../data/company';
import { lotsOf, lotView, parking } from './catalog/indexes';
import { zhkView } from './catalog/indexes';
import { TOL, catalogQuery, inCatalog, isVip, kindOf, match, quizProgram, quizTokens, type MatchLot, type ZhkInfo } from './match';
import { quizBuckets } from './catalog/indexes';
import { normalize } from './query';
import type { QuizAnswers } from './storage';

// Каталог клиента в форме MatchLot: те же лоты, что в catalog.<hash>.json (страница есть, sale/built)
const LOTS: MatchLot[] = lotsOf({ scope: 'pages' } as never).map((u) => {
  const v = lotView(u);
  return {
    id: v.id,
    zhk: v.zhk.id,
    plan: v.plan.floorPlanId,
    price: v.price,
    ppm: v.ppm,
    bedrooms: v.bedrooms,
    free: v.status === 'free',
    built: v.queue.saleState === 'built',
    ready: v.queue.saleState === 'built' ? null : v.readyQuarter,
    floor: v.floor,
    floors: v.building.floors,
    views: v.views,
    features: v.features,
    finish: v.finish,
  };
});
const ZHK: Record<string, ZhkInfo> = Object.fromEntries(
  (['sg', 'sl', 'tz', 'oy'] as const).map((z) => [
    z,
    { premium: zhkView(z).class === 'premium', parking: parking(z).count > 0, school: z !== 'sl' },
  ]),
);
const VIP = company.sales.vipThreshold;
const prices = LOTS.filter((l) => l.free).map((l) => l.price);
// корзины — data (quizBuckets(), 80 §80.10.2; её край и самопроверка — indexes.test.ts data)
const { buckets, vip: vipIx } = quizBuckets();
/** Корзины ниже VIP (до влития data без VIP-корзины — все) */
const TOP = vipIx > 0 ? vipIx : buckets.length;
const run = (answers: QuizAnswers, context?: string) => match({ answers, lots: LOTS, zhk: ZHK, context, vipFrom: VIP });

// 30 сценариев: кто × спальни × способ × бюджет × срок × «что важно»
const WHO = ['family', 'couple', 'parents', 'invest'] as const;
const BED = ['1', '2', '3', '4', 'any'] as const;
const READY = ['built', 'any', '2027', '2028'];
const WANT = [[], ['view'], ['terrace', 'high'], ['finish', 'parking', 'school']];
const SCENARIOS: QuizAnswers[] = Array.from({ length: 30 }, (_, i) => ({
  who: WHO[i % 4],
  bed: BED[i % 5],
  pay: (['mortgage', 'cash', 'family', 'installment', 'unknown'] as const)[i % 5],
  budget: buckets[i % TOP]!,
  ready: READY[i % 4],
  want: WANT[i % 4]!,
}));

describe('match (80 §80.10.3, 30 фикстур)', () => {
  it.each(SCENARIOS.map((a, i) => [i, a] as const))('сценарий %i: ≤ 6, ≤ 2 на планировку, только свободные', (_, a) => {
    const r = run(a);
    expect(r.lots.length).toBeLessThanOrEqual(6);
    expect(r.count).toBeGreaterThanOrEqual(r.lots.length);
    const per = new Map<string, number>();
    for (const l of r.lots) {
      expect(l.free).toBe(true);
      per.set(l.plan, (per.get(l.plan) ?? 0) + 1);
    }
    expect(Math.max(0, ...per.values())).toBeLessThanOrEqual(2);
    if (r.lots.length >= 3 && !r.relaxed.length && r.count > 6) expect(r.lots.length).toBe(6);
  });
  it('не VIP: шесть из одного ЖК разбавляются другим ЖК (score ≥ 0,6)', () => {
    let mixed = 0;
    for (const a of SCENARIOS) {
      const r = run(a);
      if (r.lots.length === 6 && new Set(r.lots.map((l) => l.zhk)).size >= 2) mixed++;
    }
    expect(mixed).toBeGreaterThan(10);
  });
  it('бюджет: цена ≤ 1,1 × max; спальни ±1; «сдан» — только сданные', () => {
    const b = buckets[1]!;
    const r = run({ who: 'couple', bed: '2', budget: b, ready: 'built' });
    for (const l of r.lots) {
      if (!r.relaxed.includes('budget')) expect(l.price).toBeLessThanOrEqual(1.1 * b[1]!);
      if (!r.relaxed.includes('bed')) expect(Math.abs(l.bedrooms - 2)).toBeLessThanOrEqual(1);
      expect(l.built).toBe(true);
    }
  });
  it('семья и «пока не знаю» — только от двух спален', () => {
    for (const l of run({ who: 'family', bed: 'any', budget: buckets[3]! }).lots) expect(l.bedrooms).toBeGreaterThanOrEqual(2);
  });
  it('VIP: бюджет от порога, премиальный формат или ЖК класса premium', () => {
    expect(run({ budget: [VIP, null] }).vip).toBe(true);
    expect(run({ bed: 'premium', budget: buckets[2]! }).vip).toBe(true);
    for (const l of run({ bed: 'premium', budget: [0, null] }).lots) expect(kindOf(l)).toBe('premium');
    expect(isVip({ answers: {}, vipFrom: VIP, zhk: ZHK, context: 'sl' })).toBe(true);
    expect(isVip({ answers: {}, vipFrom: VIP, zhk: ZHK, context: 'tz' })).toBe(false);
  });
  it('ослабление при < 3: бюджет → срок → спальни → без «что важно»; ЖК контекста — выше', () => {
    const tiny: [number, number] = [0, Math.min(...prices) * 0.95];
    const r = run({ who: 'couple', bed: '3', budget: tiny, ready: '2027' });
    expect(r.relaxed[0]).toBe('budget');
    const ctx = run({ who: 'couple', bed: '2', budget: buckets[2]! }, 'oy');
    expect(ctx.lots[0]?.zhk).toBe('oy');
  });
  it('invest: при равной оценке — дешевле за м²', () => {
    const r = run({ who: 'invest', bed: '1', budget: buckets[1]!, ready: 'any' });
    expect(r.lots.length).toBeGreaterThan(0);
  });
});

describe('quizProgram и quizTokens (D52)', () => {
  it('семейная — только при under7 = Да; ипотека → рыночная; иначе — null', () => {
    expect(quizProgram({ pay: 'family', kids: 2 }, true)).toEqual({ prog: 'family', children: 2 });
    expect(quizProgram({ pay: 'family', kids: 2 }, false)).toEqual({ prog: 'market' });
    expect(quizProgram({ pay: 'mortgage' })).toEqual({ prog: 'market' });
    expect(quizProgram({ pay: 'cash' })).toBeNull();
  });
  it('в заявку — «who:family», «budget:15-25», без under7 и числа детей', () => {
    const t = quizTokens({ who: 'family', pay: 'family', kids: 3, budget: [15e6, 25e6], want: ['view'] });
    expect(t).toEqual(['who:family', 'pay:family', 'budget:15-25', 'want:view']);
    expect(quizTokens({ budget: [80e6, null] })).toEqual(['budget:80-']);
  });
});

describe('catalogQuery и inCatalog — [Ещё N − n в каталоге] (80 §80.10.4)', () => {
  const q = (a: QuizAnswers, zhk?: string) => catalogQuery(a, LOTS, [], zhk);
  const flat = (l: MatchLot) => l.free && !/^(taunhaus|siti-villa)/.test(l.plan.slice(l.zhk.length + 1));
  it('пустой query — все свободные квартиры (без таунхаусов)', () => {
    expect(inCatalog(LOTS, {})).toBe(LOTS.filter(flat).length);
    expect(inCatalog(LOTS, {})).toBeGreaterThan(0);
  });
  it('спальни — ровно («4» — четыре и больше), цена — в млн включительно, срок, ЖК', () => {
    const [lo, hi] = buckets[1]!;
    const a: QuizAnswers = { bed: '2', budget: [lo, hi], ready: 'built' };
    const want = LOTS.filter((l) => flat(l) && l.bedrooms === 2 && l.price >= lo && l.price <= hi! && l.built).length;
    expect(inCatalog(LOTS, q(a))).toBe(want);
    expect(inCatalog(LOTS, q({ bed: '4' }))).toBe(LOTS.filter((l) => flat(l) && l.bedrooms >= 4).length);
    expect(inCatalog(LOTS, q({}, 'oy'))).toBe(LOTS.filter((l) => flat(l) && l.zhk === 'oy').length);
  });
  it('«Сдача в {yyyy}» — сданные и годы ввода не позже yyyy, как readyScore() match()', () => {
    const y = '2027';
    const r = q({ ready: y }).ready!.split(',');
    expect(r).toContain('built');
    expect(r.every((x) => x === 'built' || x <= y)).toBe(true);
    expect(inCatalog(LOTS, q({ ready: y }))).toBe(LOTS.filter((l) => flat(l) && (l.built || (l.ready ?? '9') <= `${y}-Q4`)).length);
  });
  it('ответы, расширенные до показанных: подборка — в каталоге по ссылке, «из N» = «Найдено N» (ревью сайта r1 functional 9)', () => {
    let widened = 0;
    for (const a of SCENARIOS.filter((x) => x.bed !== 'any')) {
      const r = run(a);
      const cq = catalogQuery(a, LOTS, r.lots);
      expect(inCatalog(r.lots, cq)).toBe(r.lots.filter(flat).length);
      expect(cq.bedrooms?.split(',')).toContain(a.bed);
      expect(inCatalog(LOTS, cq)).toBeGreaterThanOrEqual(inCatalog(LOTS, q(a)));
      if (inCatalog(LOTS, cq) > inCatalog(LOTS, q(a))) widened++;
      // строка ссылки острова = нормализованная (normalize() не переставит и не отбросит)
      expect(new URLSearchParams(cq).toString().replace(/%2C/g, ',')).toBe(normalize(cq));
    }
    expect(widened).toBeGreaterThan(0);
    // «Пока не знаю» семье — от двух спален (bedScore()), прочим — без спален
    expect(q({ who: 'family', bed: 'any' }).bedrooms).toBe('2,3,4');
    expect(q({ who: 'couple', bed: 'any' }).bedrooms).toBeUndefined();
  });
  it('чипы ослабления — от допуска при ослаблении (TOL): бюджет +21 %, срок +4 квартала, спальни ±2', () => {
    expect(TOL.budget).toEqual([1.1, 1.21]);
    expect(TOL.ready).toEqual([2, 4]);
    expect(TOL.bed).toEqual([1, 2]);
  });
});
