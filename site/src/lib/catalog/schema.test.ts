// Гейты данных — отрицательные тесты (ревью data r2: invariants() → [] и legendSync() → [] проходили все 356 тестов).
// invariants(): таблица «порча копии каталога → ожидаемая ошибка» по каждому правилу SPEC §6.6, 10 §10.10–10.11.
// legendSync(): каждое число эталона SPEC §2 подменяется — гейт обязан назвать расхождение; плюс порча данных.
import { describe, expect, it } from 'vitest';
import { ANCHOR, legendAt } from '../legend.ts';
import { isUnit, loadCatalog, type Catalog, type CatalogLot, type PhaseInfo, type Unit } from './load.ts';
import { LEGEND, invariants, priceSub } from './schema.ts';
import { legendSync } from './indexes.ts';
import { Company, FloorTemplate, GenplanFile, type Project, type ProjectId } from '../../types/catalog.ts';
import { readFileSync } from 'node:fs';
import { company as companyRaw } from '../../data/company.ts';

const cat = loadCatalog(legendAt(ANCHOR));
const units = cat.lots.filter(isUnit);
const DAY = 86_400_000;
const plus = (iso: string, d: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + d * DAY).toISOString().slice(0, 10);

// ── порча копии: каталог не мутируется, каждая строка — свой объект; поля порчи — любые (даты легенды — строками) ──
type Patch = Record<string, unknown>;
const withLots = (f: (l: CatalogLot) => CatalogLot): Catalog => ({ ...cat, lots: cat.lots.map(f) });
const lot = (id: string, patch: Patch): Catalog => withLots((l) => (l.id === id ? ({ ...l, ...patch } as CatalogLot) : l));
const phase = (id: string, patch: Patch): Catalog => ({
  ...cat,
  phases: cat.phases.map((p) => (p.id === id ? ({ ...p, ...patch } as PhaseInfo) : p)),
});
const project = (id: string, f: (p: Project) => Project): Catalog => ({
  ...cat,
  projects: cat.projects.map((p) => (p.id === id ? f(p) : p)),
});
const accredit = (a: { bankId: string; date: string }): Catalog => ({
  ...cat,
  declarations: cat.declarations.map((d) => (d.id === 'tz-decl' ? ({ ...d, accreditation: [a] } as typeof d) : d)),
});

type Apartment = Extract<Unit, { kind: 'apartment' }>;
const flats = units.filter((u): u is Apartment => u.kind === 'apartment');
const A = flats.find((u) => u.id === 'tz-k4-118')!;
const promoLot = units.find((u) => u.priceOld !== undefined)!;
const withEx = units.find((u) => u.explication?.length)!;
/** Стояк типовых этажей: два лота одной секции и позиции на соседних этажах */
const riser = (() => {
  const tz = flats.filter((u) => u.sectionId === A.sectionId && u.pos === A.pos && u.floor >= 2);
  const [lo, hi] = [...tz].sort((a, b) => a.floor - b.floor).slice(1, 3) as [Apartment, Apartment];
  return { lo, hi };
})();
const tz1 = cat.phases.find((p) => p.id === 'tz-1')!;
const sg1 = cat.phases.find((p) => p.id === 'sg-1')!;
const tzDecl = cat.declarations.find((d) => d.id === 'tz-decl')!;
const tzC = cat.projects.find((p) => p.id === 'tz')!.construction;

/** Поломка → фрагмент ошибки (регулярка) */
const INVARIANTS: [rule: string, broken: () => Catalog, error: RegExp][] = [
  ['дубль id лота', () => ({ ...cat, lots: [...cat.lots, cat.lots[0]!] }), /^id лота: дубль /],
  [
    'дубль номера в корпусе',
    () => lot(units.find((u) => u.buildingId === A.buildingId && u.id !== A.id)!.id, { number: A.number }),
    /^номер в корпусе: дубль /,
  ],
  ['дубль FloorPlan', () => ({ ...cat, floorPlans: [...cat.floorPlans, cat.floorPlans[0]!] }), /^FloorPlan: дубль /],
  ['statusDate в будущем', () => lot(A.id, { statusDate: plus(cat.asOf, 1) }), /^tz-k4-118: statusDate .* > asOf$/],
  ['updatedAt в будущем', () => lot(A.id, { updatedAt: plus(cat.asOf, 1) }), /^tz-k4-118: updatedAt .* > asOf$/],
  ['priceOld ≤ price', () => lot(promoLot.id, { priceOld: promoLot.price }), new RegExp(`^${promoLot.id}: priceOld ≤ price$`)],
  ['акция лота не существует', () => lot(A.id, { promoIds: ['nope'] }), /^tz-k4-118: нет акции nope$/],
  ['priceOld без акции', () => lot(A.id, { priceOld: A.price + 500_000 }), /^tz-k4-118: priceOld без идущей акции$/],
  [
    'priceOld при закончившейся акции',
    () => ({ ...cat, offers: cat.offers.map((o) => (o.id === 'tz-terrasy-5' ? { ...o, end: plus(cat.asOf, -1) as typeof o.end } : o)) }),
    new RegExp(`^${promoLot.id}: priceOld без идущей акции$`),
  ],
  [
    'priceOld при акции, что ещё не началась',
    () => ({ ...cat, offers: cat.offers.map((o) => (o.id === 'tz-terrasy-5' ? { ...o, start: plus(cat.asOf, 1) as typeof o.start } : o)) }),
    new RegExp(`^${promoLot.id}: priceOld без идущей акции$`),
  ],
  ['area не кратна 0,1', () => lot(A.id, { area: 48.04, price: Math.round(48.04 * A.ppm) }), /^tz-k4-118: area 48\.04 не кратна 0,1$/],
  ['ppm не кратен 100', () => lot(A.id, { ppm: 348_650, price: Math.round(A.area * 348_650) }), /^tz-k4-118: ppm 348650 не кратен 100$/],
  ['price ≠ round(area · ppm)', () => lot(A.id, { price: A.price + 4_001 }), /^tz-k4-118: price \d+ ≠ round\(area · ppm\)$/],
  [
    'лоты подкаталога без pricing',
    () => project('sg', (p) => ({ ...p, pricing: { ...p.pricing, townhouse: undefined } })),
    /^sg townhouse: лоты без pricing$/,
  ],
  ['ppm вне коридора', () => lot(A.id, { ppm: 400_000 }), /^tz-k4-118: ppm 400000 вне 300000–390000$/],
  [
    'бюджет ЖК вне ± 5 %',
    () => project('tz', (p) => ({ ...p, pricing: { ...p.pricing, budget: [p.pricing.budget[0] * 2, p.pricing.budget[1]] } })),
    /^tz main: бюджет .* вне ±5 %/,
  ],
  ['ppm стояка убывает', () => lot(riser.hi.id, { ppm: riser.lo.ppm - 1_000 }), /^стояк .*: ppm эт\. \d+ < эт\. \d+$/],
  [
    'инсоляция < 2 ч (СанПиН)',
    () => lot(A.id, { view: { ...A.view, sunHoursMarch: 1.9 } }),
    /^tz-k4-118: 1\.9 ч солнца в марте < 2 ч \(СанПиН\)$/,
  ],
  [
    'экспликация ≠ area',
    () => lot(withEx.id, { explication: withEx.explication!.map((r, i) => (i ? r : { ...r, area: r.area + 0.5 })) }),
    new RegExp(`^${withEx.id}: экспликация .* ≠ ${withEx.area}$`),
  ],
  [
    'ввод прошёл, а state не commissioned',
    () => phase('tz-1', { readyQuarter: '2026-Q2' }),
    /^tz-1: ввод 2026-Q2 прошёл, а state unfinished$/,
  ],
  ['РВЭ у несданной очереди', () => phase('tz-1', { rve: sg1.rve }), /^tz-1: РВЭ у несданной очереди$/],
  ['сдана без РВЭ', () => phase('sg-1', { rve: undefined }), /^sg-1: сдана без РВЭ$/],
  ['concept с декларацией', () => phase('vl-2', { declaration: tzDecl }), /^vl-2: concept с декларацией$/],
  ['ДДУ без декларации', () => phase('tz-1', { declarationId: undefined }), /^tz-1: ДДУ без декларации$/],
  [
    'рассрочка не в sale (D50)',
    () => phase('vl-1', { installment: tz1.installment ?? { downMinPct: 30, maxMonths: 12 } }),
    /^vl-1: рассрочка не в sale/,
  ],
  [
    'порядок РНС → декларация → ЗОС ≤ asOf',
    () => phase('tz-1', { declaration: { ...tzDecl, zos: { date: plus(cat.asOf, 1) } } }),
    /^tz-1: порядок РНС → декларация → ЗОС ≤ asOf нарушен$/,
  ],
  [
    'стройка в будущем',
    () => project('tz', (p) => ({ ...p, construction: [...tzC, { ...tzC.at(-1)!, id: 'tz-x', date: plus(cat.asOf, 1) as never }] })),
    /^tz-x: стройка в будущем$/,
  ],
  [
    'ход стройки у не строящегося корпуса',
    () =>
      project('tz', (p) => ({
        ...p,
        construction: tzC.map((c, i) => (i ? c : { ...c, progress: [{ ...c.progress[0]!, buildingId: 'sg-k1' }] })),
      })),
    /: sg-k1 — не строящийся корпус$/,
  ],
  [
    'процент стройки убывает',
    () =>
      project('tz', (p) => ({
        ...p,
        construction: tzC.map((c, i) => (i === tzC.length - 1 ? { ...c, progress: c.progress.map((x) => ({ ...x, pct: 1 })) } : c)),
      })),
    /: tz-k\d:\w+ — процент убывает$/,
  ],
  [
    'акция кончается раньше 7 дней',
    () => ({ ...cat, offers: cat.offers.map((o) => (o.id === 'tz-terrasy-5' ? { ...o, end: plus(cat.asOf, 3) as typeof o.end } : o)) }),
    /^tz-terrasy-5: до конца акции < 7 дней$/,
  ],
  [
    'аккредитация банком не из mortgage-programs.json',
    () => accredit({ bankId: 'nope', date: '2024-04-26' }),
    /^tz-decl: аккредитация — банк nope не кредитор/,
  ],
  [
    'аккредитация раньше декларации',
    () => accredit({ bankId: 'demo-bank', date: '2024-01-01' }),
    /^tz-decl: аккредитация 2024-01-01 вне «декларация … asOf»$/,
  ],
  [
    'аккредитация позже asOf',
    () => accredit({ bankId: 'demo-bank', date: plus(cat.asOf, 1) }),
    /^tz-decl: аккредитация 2026-11-02 вне «декларация … asOf»$/,
  ],
];

describe('invariants(): каждое правило ловит свою поломку', () => {
  it('на якоре — пусто; пробы выбраны верно', () => {
    expect(invariants(cat)).toEqual([]);
    expect([riser.lo.floor + 1, riser.lo.sectionId]).toEqual([riser.hi.floor, riser.hi.sectionId]);
    expect(priceSub(promoLot)).toBe('main');
    expect([promoLot.promoIds, A.priceOld, A.promoIds]).toEqual([['tz-terrasy-5'], undefined, []]);
    // коммерция — area и ppm по 10 §10.2, цена в формулу жилья не обязана (10 §10.15); порча её цены — не ошибка
    const com = cat.lots.find((l) => l.kind === 'commercial')!;
    expect(invariants(lot(com.id, { price: com.price + 1 }))).toEqual([]);
  });
  it.each(INVARIANTS)('%s', (_, broken, error) => {
    const e = invariants(broken());
    expect(e).toContainEqual(expect.stringMatching(error));
  });
  it('зачёркнутая цена в день старта и в последний день акции — законна (isActive: start ≤ asOf ≤ end)', () => {
    const at = (patch: { start?: string; end?: string }) =>
      invariants({ ...cat, offers: cat.offers.map((o) => (o.id === 'tz-terrasy-5' ? ({ ...o, ...patch } as typeof o) : o)) });
    expect(at({ start: cat.asOf })).toEqual([]);
    // последний день: правило «< 7 дней до конца» (70 §70.6.4) срабатывает, «priceOld без идущей акции» — нет
    expect(at({ end: cat.asOf })).toEqual(['tz-terrasy-5: до конца акции < 7 дней']);
  });
});

/** Пути всех чисел эталона: ['free', 'tz', 0] и т. д. */
function leaves(v: unknown, path: (string | number)[] = []): (string | number)[][] {
  if (typeof v === 'number') return [path];
  if (Array.isArray(v)) return v.flatMap((x, i) => leaves(x, [...path, i]));
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => leaves(x, [...path, k]));
  return [];
}
function perturb(path: (string | number)[]): typeof LEGEND {
  const ref = structuredClone(LEGEND) as unknown as Record<string | number, unknown>;
  let at = ref;
  for (const k of path.slice(0, -1)) at = at[k] as Record<string | number, unknown>;
  const k = path.at(-1)!;
  at[k] = (at[k] as number) * 2 + 1; // вне любых допусков (± 10 % у м²)
  return ref as unknown as typeof LEGEND;
}

describe('legendSync(): каждое число SPEC §2 сверяется с данными', () => {
  const paths = leaves(LEGEND);
  it('эталон — 146 чисел; на якоре расхождений нет', () => {
    expect(paths.length).toBe(146);
    expect(legendSync(cat)).toEqual([]);
  });
  it('подмена любого числа эталона — расхождение (гейт не молчит)', () => {
    const silent = paths.filter((p) => legendSync(cat, perturb(p)).length === 0).map((p) => p.join('.'));
    expect(silent).toEqual([]);
  });
  it('порча данных: продан свободный лот, сменился статус очереди, пропал документ', () => {
    const free = units.find((u) => u.projectId === 'oy' && u.status === 'free' && u.hasPage)!;
    const sold = lot(free.id, { status: 'sold', inSale: false, hasPage: false });
    expect(legendSync(sold)).toEqual(
      expect.arrayContaining([
        'oy: свободно: 371, по SPEC §2 — 372',
        'в продаже: 626, по SPEC §2 — 627',
        expect.stringMatching(/^oy-[12]: статусы .* по 02 §8 — /),
      ]),
    );
    expect(legendSync(phase('tz-1', { saleState: 'presale' }))).toContainEqual('tz-1: статус presale, по §2.2 — sale');
    expect(legendSync({ ...cat, documents: cat.documents.slice(1) })).toContainEqual('документов: 28, по SPEC §2 — 29');
  });
  it('потолки §2.2 Б: лоты ЖК и строка classSpec.ceilings (ревью complex r1: ТЗ 3,2 при «3,0–3,15»)', () => {
    const l17 = units.find((u) => u.projectId === 'tz' && u.layoutId === 'L17')!;
    expect(legendSync(lot(l17.id, { ceiling: 3.2 }))).toEqual([
      'tz: потолки лотов 3,0–3,2 м, по SPEC §2 Б — 3,0–3,15',
      'tz: classSpec.ceilings «3,0–3,15 м» ≠ потолкам лотов 3,0–3,2 м',
    ]);
    const text = (ceilings: string) => legendSync(project('sl', (p) => ({ ...p, classSpec: { ...p.classSpec, ceilings } })));
    expect(text('3,4 м')).toEqual(['sl: classSpec.ceilings «3,4 м» ≠ потолкам лотов 3,4–4,2 м']);
    expect(text('3,4 м, в пентхаусах 4,2 м')).toEqual([]);
  });
  it('потолки: строка classSpec.ceilings сверяется числами, а не подстрокой (ревью data r3 adversary P2-1)', () => {
    const spec = (id: ProjectId, ceilings: string) => legendSync(project(id, (p) => ({ ...p, classSpec: { ...p.classSpec, ceilings } })));
    // порча → ошибка: подстроки «2,9» ⊂ «2,95», «3,0» ⊂ «3,05», «3,6» ⊂ «3,65» гейт раньше пропускал
    const table: [ProjectId, string, string][] = [
      ['oy', '2,95–3,05 м', '2,9–3,0'],
      ['sg', '3,05–3,15 м', '3,0–3,15'],
      ['vl', '3,3–3,65 м', '3,3–3,6'],
      ['tz', '3,0–3,15–3,2 м', '3,0–3,15'],
      ['sl', '3,4 м, в пентхаусах 4,25 м', '3,4–4,2'],
      ['sl', '3,35 м, в пентхаусах 4,2 м', '3,4–4,2'],
      ['oy', 'по проекту', '2,9–3,0'],
    ];
    for (const [id, text, lots] of table)
      expect(spec(id, text)).toEqual([`${id}: classSpec.ceilings «${text}» ≠ потолкам лотов ${lots} м`]);
    // данные демо и равные по числу записи — чисто
    for (const [id, text] of [
      ['oy', '2,9–3,0 м'],
      ['oy', '2,90–3 м'],
      ['vl', '3,3–3,6 м'],
      ['sl', 'ПХ 4,2 м, прочие 3,4 м'],
    ] as const)
      expect([id, text, spec(id, text)]).toEqual([id, text, []]);
  });
});

describe('Company.salesOffices[].geo — координаты офиса (prod, 50 §50.6, §50.9 п. 4; в демо нет, D64)', () => {
  const office = companyRaw.salesOffices[0]!;
  const parse = (geo: unknown) => Company.safeParse({ ...companyRaw, salesOffices: [{ ...office, geo }] });
  const without = Company.safeParse({ ...companyRaw, salesOffices: [office] });
  it('поля нет — ок (демо); в данных демо координат нет ни у одного офиса', () => {
    expect(without.success).toBe(true);
    expect(companyRaw.salesOffices.filter((o) => 'geo' in o)).toEqual([]);
  });
  it.each([
    ['в диапазоне', { lat: 55.75, lng: 37.62 }, true],
    ['края диапазона', { lat: -90, lng: 180 }, true],
    ['lat > 90', { lat: 90.0001, lng: 37.62 }, false],
    ['lat < −90', { lat: -91, lng: 37.62 }, false],
    ['lng > 180', { lat: 55.75, lng: 180.5 }, false],
    ['lng < −180', { lat: 55.75, lng: -181 }, false],
    ['лишний ключ', { lat: 55.75, lng: 37.62, alt: 150 }, false],
    ['нет lng', { lat: 55.75 }, false],
    ['строка вместо числа', { lat: '55.75', lng: 37.62 }, false],
  ] as const)('%s', (_, geo, ok) => {
    expect(parse(geo).success).toBe(ok);
  });
});

describe('contracts-v1.1 (D138): GenplanFile.structures и FloorTemplate.statusAs — аддитивно, .strict()', () => {
  const sl = JSON.parse(readFileSync(new URL('../../data/genplan/sl.json', import.meta.url), 'utf8')) as Record<string, unknown>;
  const poly = [
    [10, 10],
    [40, 10],
    [40, 25],
  ];
  it('structures?: {text, poly ≥ 3}[] — флигель СЛ (D141 п. 4); без поля файлы plans — как прежде', () => {
    expect(GenplanFile.safeParse(sl).success).toBe(true);
    expect(GenplanFile.safeParse({ ...sl, structures: [{ text: 'Флигель с бассейном', poly }] }).success).toBe(true);
    expect(GenplanFile.safeParse({ ...sl, structures: [{ text: 'Флигель', poly: poly.slice(0, 2) }] }).success).toBe(false);
    expect(GenplanFile.safeParse({ ...sl, structures: [{ text: 'Флигель', poly, label: [0, 0] }] }).success).toBe(false);
    expect(GenplanFile.safeParse({ ...sl, structures: [{ poly }] }).success).toBe(false);
  });
  it('statusAs?: раскладка продаж по видам этажей (D137 п. 5); лишний ключ и кривая строка — ошибка', () => {
    const t = { id: 'x', first: 'L10T', typ: 'L06BL', top: 'L16T' };
    expect(FloorTemplate.safeParse(t).success).toBe(true);
    expect(FloorTemplate.safeParse({ ...t, statusAs: { typ: 'L06TR' } }).success).toBe(true);
    expect(FloorTemplate.safeParse({ ...t, statusAs: { mid: 'L06TR' } }).success).toBe(false);
    expect(FloorTemplate.safeParse({ ...t, statusAs: { typ: 'L06 TR' } }).success).toBe(false);
  });
});
