// Инварианты каталога (10 §10.10–10.11, §10.21, SPEC §6.6) — load.ts падает на любой ошибке — и эталон легенды
// SPEC §2 для [legend-sync] (сверяет indexes.ts:legendSync, гейт — qa-gates). Схемы файлов — src/types/catalog.ts.
import { outdoorPart, ppmBaseOf } from '../pricing.ts';
import type { Catalog, Unit } from './load.ts';
import type { MortgageProgramsInput, ProjectId } from '../../types/catalog.ts';

const quarterOf = (iso: string) => `${iso.slice(0, 4)}-Q${Math.floor((Number(iso.slice(5, 7)) - 1) / 3) + 1}`;
const DAY = 86_400_000;
const days = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);

/**
 * Акция идёт: start ≤ asOf ≤ end (10 §10.19; последний день — ещё идёт, D83). Одно определение для инвариантов,
 * генератора, проекций и клиентского JSON (indexes.ts реэкспортирует)
 */
export const isActive = (o: { start: string; end: string }, asOf: string): boolean => o.start <= asOf && asOf <= o.end;

/** Подкаталог цены лота: ТХ — townhouse, ДнК — roof, прочие — основной (10 §10.9) */
export const priceSub = (l: Unit): 'main' | 'townhouse' | 'roof' =>
  l.kind === 'townhouse' ? 'townhouse' : l.format === 'roofHouse' ? 'roof' : 'main';

/** Минимум часов солнца в марте у лота (СанПиН 1.2.3685-21: ≥ 2 ч хотя бы в одной комнате) */
export const SUN_MIN_H = 2;

/** Структурные инварианты — на любой эпохе; пустой список — ок */
export function invariants(cat: Catalog): string[] {
  const e: string[] = [];
  const { asOf } = cat;
  const units = cat.lots.filter((l): l is Unit => l.kind !== 'commercial');
  const uniq = (what: string, keys: string[]) => {
    const seen = new Set<string>();
    for (const k of keys) {
      if (seen.has(k)) e.push(`${what}: дубль ${k}`);
      seen.add(k);
    }
  };
  uniq(
    'id лота',
    cat.lots.map((l) => l.id),
  );
  uniq(
    'номер в корпусе',
    cat.lots.map((l) => `${l.buildingId}:${l.kind === 'commercial' ? 'p' : ''}${l.number}`),
  );
  uniq(
    'FloorPlan',
    cat.floorPlans.map((f) => f.id),
  );

  for (const l of cat.lots) {
    if (l.statusDate > asOf) e.push(`${l.id}: statusDate ${l.statusDate} > asOf`);
    if (l.updatedAt > asOf) e.push(`${l.id}: updatedAt ${l.updatedAt} > asOf`);
    if (l.priceOld !== undefined && !(l.priceOld > l.price)) e.push(`${l.id}: priceOld ≤ price`);
    for (const pid of l.promoIds) if (!cat.offers.some((o) => o.id === pid)) e.push(`${l.id}: нет акции ${pid}`);
    // зачёркнутая цена — только при идущей акции лота (10 §10.19: истёкшие исключаются сразу; 38-ФЗ)
    const running = l.promoIds.some((pid) => cat.offers.some((o) => o.id === pid && isActive(o, asOf)));
    if (l.priceOld !== undefined && !running) e.push(`${l.id}: priceOld без идущей акции`);
    // 10 §10.2: площадь — 0,1 м², ppm кратен 100; жильё — price = round(area · ppm) (10 §10.9)
    if (Math.abs(l.area * 10 - Math.round(l.area * 10)) > 1e-6) e.push(`${l.id}: area ${l.area} не кратна 0,1`);
    if (l.ppm % 100 !== 0) e.push(`${l.id}: ppm ${l.ppm} не кратен 100`);
    if (l.kind !== 'commercial' && l.price !== Math.round(l.area * l.ppm)) e.push(`${l.id}: price ${l.price} ≠ round(area · ppm)`);
  }

  // цена: ppm (после акции) в коридоре; min и max priceOld ?? price ЖК (не concept) ± 5 % к бюджету (D3)
  for (const p of cat.projects) {
    const subs = { main: p.pricing, townhouse: p.pricing.townhouse, roof: p.pricing.roof };
    for (const [sub, pr] of Object.entries(subs)) {
      const set = units.filter((l) => l.projectId === p.id && priceSub(l) === sub);
      if (!pr) {
        if (set.length) e.push(`${p.id} ${sub}: лоты без pricing`);
        continue;
      }
      for (const l of set)
        if (l.ppm < pr.corridor[0] || l.ppm > pr.corridor[1]) e.push(`${l.id}: ppm ${l.ppm} вне ${pr.corridor.join('–')}`);
      const site = set.filter((l) => l.saleState !== 'concept').map((l) => l.priceOld ?? l.price);
      if (!site.length) continue;
      const [lo, hi] = [Math.min(...site), Math.max(...site)];
      const [b0, b1] = pr.budget;
      if (Math.abs(lo / b0 - 1) > 0.05 || Math.abs(hi / b1 - 1) > 0.05) e.push(`${p.id} ${sub}: бюджет ${lo}–${hi} вне ±5 % к ${b0}–${b1}`);
    }
  }

  // ppmBase стояка на типовых этажах не убывает (шаблон: typ — одна планировка на pos)
  const tpl = new Map(cat.templates.map((t) => [t.id, t]));
  const typFloors = new Map<string, [number, number]>();
  for (const s of cat.sections) {
    const b = cat.buildings.find((x) => x.id === s.buildingId);
    const t = tpl.get(s.templateId);
    if (b && t) typFloors.set(s.id, [2, t.sb ? b.floors - 2 : b.floors - 1]);
  }
  const risers = new Map<string, Unit[]>();
  for (const l of units)
    if (l.kind === 'apartment') {
      const r = typFloors.get(l.sectionId);
      if (r && l.floor >= r[0] && l.floor <= r[1])
        risers.set(`${l.sectionId}:${l.pos}`, [...(risers.get(`${l.sectionId}:${l.pos}`) ?? []), l]);
    }
  for (const [key, arr] of risers) {
    const s = [...arr].sort((a, b) => a.floor - b.floor);
    for (let i = 1; i < s.length; i++) {
      const prev = s[i - 1];
      const cur = s[i];
      if (prev && cur && ppmBaseOf(cur) < ppmBaseOf(prev)) e.push(`стояк ${key}: ppm эт. ${cur.floor} < эт. ${prev.floor}`);
    }
  }

  // инсоляция (ревью сайта r1, бизнес P1-2): у каждой квартиры и ТХ ≥ 2 ч солнца в марте по модели 10 §10.12
  // (sunHours) — норма СанПиН 1.2.3685-21 для 1–3-комнатных; однобоких северных квартир нет ни в одном ЖК
  for (const l of units)
    if (l.view.sunHoursMarch < SUN_MIN_H) e.push(`${l.id}: ${l.view.sunHoursMarch} ч солнца в марте < ${SUN_MIN_H} ч (СанПиН)`);

  // экспликация лота: Σ комнат + Σ строк наружного (outdoorPart, до сотых) = area (D90, SPEC §6.6)
  for (const l of units)
    if (l.explication) {
      const sum = l.explication.reduce((s, r) => s + r.area, 0) + l.outdoor.reduce((s, o) => s + outdoorPart(o), 0);
      if (Math.abs(sum - l.area) > 0.001) e.push(`${l.id}: экспликация ${sum.toFixed(2)} ≠ ${l.area}`);
    }

  // статусы и гейты очередей (10 §10.11)
  for (const ph of cat.phases) {
    if (ph.readyQuarter < quarterOf(asOf) && ph.state !== 'commissioned')
      e.push(`${ph.id}: ввод ${ph.readyQuarter} прошёл, а state ${ph.state}`);
    if (ph.rve && ph.state !== 'commissioned') e.push(`${ph.id}: РВЭ у несданной очереди`);
    if (ph.state === 'commissioned' && !ph.rve) e.push(`${ph.id}: сдана без РВЭ`);
    if (ph.saleState === 'concept' && ph.declaration) e.push(`${ph.id}: concept с декларацией`);
    if (ph.contract === 'ddu' && !ph.declarationId) e.push(`${ph.id}: ДДУ без декларации`);
    if (ph.saleState !== 'sale' && ph.installment) e.push(`${ph.id}: рассрочка не в sale (D50)`);
    const d = ph.declaration;
    if (
      d &&
      (ph.saleState === 'sale' || ph.saleState === 'presale') &&
      !(d.rns.date <= d.declaration.date && d.declaration.date <= d.zos.date && d.zos.date <= asOf)
    )
      e.push(`${ph.id}: порядок РНС → декларация → ЗОС ≤ asOf нарушен`);
  }
  // аккредитация дома (T18): банк — кредитор mortgage-programs.json, дата — от декларации до asOf
  const creditors = new Set<string>((cat.mortgage ?? MORTGAGE_REF).creditors.map((c) => c.id));
  for (const d of cat.declarations)
    for (const a of d.accreditation) {
      if (!creditors.has(a.bankId)) e.push(`${d.id}: аккредитация — банк ${a.bankId} не кредитор mortgage-programs.json`);
      if (a.date < d.declaration.date || a.date > asOf) e.push(`${d.id}: аккредитация ${a.date} вне «декларация … asOf»`);
    }
  for (const p of cat.projects) {
    const last = new Map<string, number>();
    for (const c of [...p.construction].sort((a, b) => (a.date < b.date ? -1 : 1))) {
      if (c.date > asOf) e.push(`${c.id}: стройка в будущем`);
      for (const pr of c.progress) {
        const b = cat.buildings.find((x) => x.id === pr.buildingId);
        const ph = cat.phases.find((x) => x.id === b?.phaseId);
        if (!ph || ph.state !== 'unfinished' || ph.saleState === 'concept') e.push(`${c.id}: ${pr.buildingId} — не строящийся корпус`);
        const k = `${pr.buildingId}:${pr.stage}`;
        if (pr.pct < (last.get(k) ?? 0)) e.push(`${c.id}: ${k} — процент убывает`);
        last.set(k, pr.pct);
      }
    }
  }
  // активная акция за 7 дней до конца — ошибка PR (70 §70.6.4)
  for (const o of cat.offers) if (isActive(o, asOf) && days(asOf, o.end) < 7) e.push(`${o.id}: до конца акции < 7 дней`);
  return e;
}

/** Эталон легенды SPEC §2.1–2.2 (D6, D82, D100) — [legend-sync] */
export const LEGEND = {
  apartments: 1900,
  townhouses: 58,
  units: { sg: [428, 36], sl: [72, 0], tz: [612, 0], oy: [640, 0], vl: [148, 22] } as Record<ProjectId, [number, number]>,
  site: { vl: [90, 12] } as Partial<Record<ProjectId, [number, number]>>,
  /** свободно / бронь: [квартиры, ТХ] */
  free: { sg: [11, 2], sl: [6, 0], tz: [236, 0], oy: [372, 0], vl: [0, 0] } as Record<ProjectId, [number, number]>,
  reserved: { sg: [3, 1], sl: [2, 0], tz: [18, 0], oy: [19, 0], vl: [0, 0] } as Record<ProjectId, [number, number]>,
  inSale: 627,
  reservedTotal: 43,
  lotPages: 670,
  townhousePages: 3,
  commercial: { tz: [14, 9], oy: [12, 10] } as Partial<Record<ProjectId, [number, number]>>,
  parking: { sg: [430, 24], sl: [144, 8], tz: [490, 290], oy: [450, 200], vl: [222, 128] } as Record<ProjectId, [number, number]>,
  storageFree: { sg: 12, sl: 6, tz: 170, oy: 140, vl: 72 } as Record<ProjectId, number>,
  /** Потолки, м, §2.2 Б: [min, max] лотов на сайте (СЛ «3,4; ПХ 4,2»; ВЛ — vl-1) */
  ceilings: { sg: [3.0, 3.15], sl: [3.4, 4.2], tz: [3.0, 3.15], oy: [2.9, 3.0], vl: [3.3, 3.6] } as Record<ProjectId, [number, number]>,
  /** ₽/м², коридор §2.2 Б: основной · ТХ · ДнК */
  corridor: {
    sg: { main: [330_000, 390_000], townhouse: [330_000, 375_000] },
    sl: { main: [560_000, 790_000] },
    tz: { main: [300_000, 390_000] },
    oy: { main: [255_000, 330_000] },
    vl: { main: [390_000, 560_000], roof: [600_000, 690_000], townhouse: [360_000, 420_000] },
  } as Record<ProjectId, Partial<Record<'main' | 'townhouse' | 'roof', [number, number]>>>,
  /** Статусы free/reserved/closed/sold по очередям (02 §8, 10 §10.10) */
  statuses: {
    'sg-1': [3, 1, 0, 212],
    'sg-2': [8, 2, 0, 202],
    'sg-2:th': [2, 1, 0, 33],
    'sl-1': [6, 2, 0, 64],
    'tz-1': [82, 9, 15, 192],
    'tz-2': [154, 9, 31, 120],
    'oy-1': [140, 9, 10, 141],
    'oy-2': [232, 10, 48, 50],
    'vl-1': [90, 0, 0, 0],
    'vl-1:th': [12, 0, 0, 0],
    'vl-2': [0, 0, 58, 0],
    'vl-2:th': [0, 0, 10, 0],
  } as Record<string, [number, number, number, number]>,
  /** D100: 9 из 9, 1 121, 1 354 — точно; м² — ± 10 % */
  facts: { onTime: 9, total: 9, handedOver: 1121, buildingUnits: 1354, deliveredM2: 102_894, buildingM2: 98_313 },
  early: { queues: 6, units: 610, m2: 48_000 },
  floorPlans: { oy: 11, tz: 13, sg: 9, sl: 6, vl: 11 } as Record<ProjectId, number>,
  documents: 29,
} as const;

/**
 * Эталон mortgage-programs.json (10 §10.17, значения на 01.11.2026): файл ведёт buy, тест programs сверяет его с
 * эталоном. Пока файла нет, familyLimitPrice() и токены program.* берут значения отсюда — расхождение ловит тот же тест.
 */
const DEMO_SOURCE = { title: 'Условия банка-партнёра (демо)', asOf: '2026-11-01', method: 'легенда демо-проекта' };
export const MORTGAGE_REF = {
  v: 1,
  asOf: '2026-11-01',
  creditors: [{ id: 'demo-bank', name: 'АО «Банк-партнёр» (демо)', license: '№ 0000', conditionsUrl: null }],
  insurance: { lifePctYear: 0.5, refusalPenaltyPp: 1 },
  programs: [
    {
      id: 'market',
      status: 'active',
      title: 'Рыночная ипотека',
      creditorId: 'demo-bank',
      rate: 'market',
      minDownPct: 20,
      minTermYears: 3,
      maxTermYears: 30,
      minLoan: 300000,
      feesRub: 0,
      eligibility: { region: 'Москва и МО' },
      source: DEMO_SOURCE,
    },
    {
      id: 'family',
      status: 'active',
      title: 'Семейная ипотека',
      creditorId: 'demo-bank',
      rates: [
        { children: 1, rate: 12, limit: 12_000_000 },
        { children: 2, rate: 10, limit: 15_000_000 },
        { children: 3, rate: 8, limit: 18_000_000 },
        { children: 4, rate: 6, limit: 18_000_000 },
        { children: 5, rate: 4, limit: 18_000_000 },
      ],
      rateDown50: 6,
      subsidyMonths: 180,
      rateAfter: { plusPp: 4, keyPlusPp: 3 },
      minDownPct: 20,
      minTermYears: 3,
      maxTermYears: 30,
      minLoan: 300000,
      maxLoan: 30_000_000,
      feesRub: 0,
      eligibility: { childUnder7OrDisabled: true, onePerFamily: true, region: 'Москва и МО' },
      source: DEMO_SOURCE,
    },
    {
      id: 'it',
      status: 'draft', // P1 (D50)
      title: 'IT-ипотека',
      creditorId: 'demo-bank',
      rate: 6,
      prefLimit: 9_000_000,
      minDownPct: 20,
      minTermYears: 3,
      maxTermYears: 30,
      minLoan: 300000,
      maxLoan: 18_000_000,
      feesRub: 0,
      eligibility: { ageMin: 18, ageMax: 50, incomeMinRub: 150000, region: 'Москва и МО' },
      source: DEMO_SOURCE,
    },
  ],
  combos: [
    { id: 'family+market', structure: 'two-contracts', parts: ['family', 'market'] },
    { id: 'it+market', structure: 'two-contracts', parts: ['it', 'market'] }, // P1
  ],
} as const satisfies MortgageProgramsInput;
