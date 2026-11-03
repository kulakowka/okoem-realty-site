// Словари токенов текстов (70 §70.18, D96, D100): компания, ЖК, набор лотов посадочной. Значения — только из
// проекций data (companyFacts, zhkFacts, zhkView, queuesOf, lotsOf → lotView); ВЛ — только vl-1 (D82).
// Голый Node (тесты): относительные импорты с .ts, без алиасов и astro:*.
import { area as areaText, areaRange, formatNumber, hoursText, km, NDASH, quarterText, rub } from '../../lib/format.ts';
import { getCatalog } from '../../lib/catalog/load.ts';
import { companyFacts, familyLimitPrice, lotView, lotsOf, parking, queuesOf, zhkFacts, zhkView } from '../../lib/catalog/indexes.ts';
import type { LotView, ProjectId } from '../../types/catalog.ts';
import { n, t, type Dict, type Token } from './tokens.ts';

/** Число без разрядов (годы): 2011 → «2011» */
const year = (v: number): Token => ({ text: String(v), n: v });
/** Диапазон чисел: [4, 5] → «4–5», [4, 4] → «4» */
const span = (a: number, b: number, unit = '') => `${formatNumber(a)}${a === b ? '' : `${NDASH}${formatNumber(b)}`}${unit}`;
const minMax = (xs: readonly number[]): [number, number] => [Math.min(...xs), Math.max(...xs)];
/** Диапазон площадей по видимым значениям (до 0,1 м²): 34,58 и 34,6 — одна площадь, не «34,6–34,6» */
const areaSpan = ([a, b]: [number, number]) => areaRange(Math.round(a * 10) / 10, Math.round(b * 10) / 10);
const uniq = <T>(xs: readonly T[]) => [...new Set(xs)];
/** «1, 4, 5 и 6» */
export function listText(items: readonly (string | number)[]): string {
  const xs = items.map(String);
  return xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} и ${xs.at(-1)}`;
}
const ordinalQueue = (k: number) => `${k}-я`;

// ── Компания ──
// Имена — как у legalTokens() data (10 §10.26: `company.sales.bookingHours`, `company.warranty.lawMin.1`, `facts.keys.onTime`):
// FAQ, страницы компании и юр. тексты говорят одним словарём.

/**
 * Сервисные обещания УК (01 §5.9, 20 §20.19): гарантийный выезд за 3 рабочих дня, отчёт раз в квартал.
 * TODO(data): поля `company.service` в company.ts (просьба — .builds/inbox/data.md).
 */
const SERVICE = { warrantyVisitDays: 3 } as const;

export function companyTokens(): Dict {
  const cat = getCatalog();
  const c = cat.company;
  const f = companyFacts(cat);
  const main = c.salesOffices.find((o) => o.id === 'office-main');
  return {
    'company.brand': t(c.brand),
    'company.legal.name': t(c.legal.name),
    'company.legal.address': t(c.legal.address),
    'company.office': t(main?.address ?? c.legal.address),
    'company.phone': t(c.phone),
    'company.email.sales': t(c.email.sales),
    'company.hours': t(`${hoursText(c.hours)} по Москве`),
    'company.bank.name': t(c.bank.name),
    'company.founded': year(c.founded),
    'company.sales.bookingHours': n(c.sales.bookingHours),
    'company.sales.bookingExtendHours': n(c.sales.bookingExtendHours),
    'company.warranty.structureYears': n(c.warranty.structureYears),
    'company.warranty.equipmentYears': n(c.warranty.equipmentYears),
    'company.warranty.finishYears': n(c.warranty.finishYears),
    ...Object.fromEntries(c.warranty.lawMin.map((v, i) => [`company.warranty.lawMin.${i + 1}`, n(v)])),
    'company.service.warrantyVisitDays': n(SERVICE.warrantyVisitDays),
    'facts.handedOver': n(f.handedOver),
    'facts.keys.onTime': n(f.keys.onTime),
    'facts.keys.total': n(f.keys.total),
    'facts.deliveredM2Floor': n(f.deliveredM2Floor),
    'facts.buildingM2Floor': n(f.buildingM2Floor),
    'facts.buildingUnits': n(f.buildingUnits),
    'facts.floorsMax': n(f.floorsMax),
    'facts.landHa': n(f.landHa),
    'facts.team': n(f.team),
  };
}

// ── ЖК ──

/**
 * «Класс в цифрах» (01 §5.4) и тариф УК: в ZhkView их пока нет — читаем легенду ЖК из каталога.
 * TODO(data): `ZhkView.classSpec`, `ZhkView.ukTariff` (просьба — .builds/inbox/data.md), затем — из zhkView().
 */
function classOf(id: ProjectId) {
  const p = getCatalog().projects.find((x) => x.id === id);
  if (!p) throw new Error(`[dict] нет ЖК ${id}`);
  return { spec: p.classSpec as Readonly<Record<string, string | number>>, uk: p.ukTariff as readonly [number, number] };
}
const SPEC_KEYS = [
  'ceilings',
  'windows',
  'unitsPerHouse',
  'unitsPerFloor',
  'lifts',
  'facade',
  'ventilation',
  'conditioning',
  'rw',
  'lnw',
  'soundClass',
  'lobby',
  'outdoorShare',
];

export function zhkTokens(id: ProjectId): Dict {
  const cat = getCatalog();
  const v = zhkView(id, cat);
  const f = zhkFacts(id, cat);
  const { spec, uk } = classOf(id);
  const out: Record<string, Token> = {
    'zhk.name': t(v.name),
    'zhk.Z': t(`ЖК «${v.name}»`),
    'zhk.highway': t(v.highway),
    'zhk.locality': t(v.locality),
    'zhk.place': t(v.seo.place.text),
    'zhk.okrug': t(v.seo.okrug),
    'zhk.developer': t(v.developerName),
    'zhk.km': n(v.km),
    'zhk.am': n(f.minsToMkad.am),
    'zhk.pm': n(f.minsToMkad.pm),
    'zhk.buildings': n(f.buildings),
    'zhk.floors': t(span(f.floors[0], f.floors[1])),
    'zhk.floorsMin': n(f.floors[0]),
    'zhk.floorsMax': n(f.floors[1]),
    'zhk.units': n(f.units),
    'zhk.townhouses': n(f.townhouses),
    'zhk.penthouses': n(f.penthouses),
    'zhk.roofHouses': n(f.roofHouses),
    'zhk.cityVillas': n(f.cityVillas),
    'zhk.area': t(areaSpan(f.area)),
    'zhk.ceiling': t(span(f.ceiling[0], f.ceiling[1], '\u00a0м')),
    'zhk.ceilingMin': t(`${formatNumber(f.ceiling[0])}\u00a0м`),
    'zhk.ceilingMax': t(`${formatNumber(f.ceiling[1])}\u00a0м`),
    'zhk.queues': n(v.queues.length),
    'zhk.parking': n(parking(id, cat).count),
    'zhk.uk': t(span(uk[0], uk[1])),
  };
  v.usp.forEach((u, i) => (out[`zhk.usp.${i}`] = t(u)));
  for (const k of SPEC_KEYS) {
    const v = spec[k];
    if (v !== undefined) out[`zhk.spec.${k}`] = typeof v === 'number' ? n(v) : t(v);
  }
  if (f.readyQuarter) out['zhk.ready'] = t(quarterText(f.readyQuarter));
  if (v.keysQuarter) out['zhk.keys'] = t(quarterText(v.keysQuarter));
  const built = f.builtDates.map((d) => Number(d.slice(0, 4)));
  if (built.length) {
    out['zhk.builtFrom'] = year(Math.min(...built));
    out['zhk.builtTo'] = year(Math.max(...built));
  }
  // очереди: {zhk.q1.ready}, {zhk.q1.keys}, {zhk.q1.built}, {zhk.q1.houses} — «1, 2 и 3»
  for (const q of queuesOf(id, cat)) {
    const p = `zhk.q${q.n}`;
    out[`${p}.ready`] = t(quarterText(q.readyQuarter));
    if (q.keysByDdu) out[`${p}.keys`] = t(quarterText(q.keysByDdu));
    if (q.rve) out[`${p}.built`] = year(Number(q.rve.date.slice(0, 4)));
    const houses = cat.buildings.filter((b) => b.phaseId === q.id && b.kind === 'house').map((b) => b.n);
    if (houses.length) {
      out[`${p}.houses`] = t(listText(houses));
      out[`${p}.housesN`] = n(houses.length);
    }
  }
  return out;
}

// ── Набор лотов посадочной ──

/** Строка посадочной из seo/landings.json (pages ∪ near) */
export interface LandingRef {
  t: 'T05' | 'T05t' | 'T16';
  zhk?: ProjectId;
  facet: string;
}

/** Свободные лоты посадочной (50 §50.4): те же предикаты, что у published() и выдачи */
export const landingLots = (l: LandingRef): LotView[] =>
  lotsOf(l.zhk ? { projectId: l.zhk, facet: l.facet } : { facet: l.facet }).map((u) => lotView(u));

/** Очереди набора: ««Тихий затон» — 1-я и 2-я очереди, «Ольховый яр» — 1-я очередь» */
function queuesText(lots: readonly LotView[]): string {
  const by = new Map<string, Set<number>>();
  for (const l of lots) by.set(l.zhk.name, (by.get(l.zhk.name) ?? new Set()).add(l.queue.n));
  return [...by]
    .map(([name, qs]) => {
      const list = [...qs].sort((a, b) => a - b);
      return `«${name}» — ${listText(list.map(ordinalQueue))} ${list.length > 1 ? 'очереди' : 'очередь'}`;
    })
    .join(', ');
}

/** Метрики набора с префиксом: площади, этажи, потолки, планировки, корпуса, террасы, сады, участки, кухни, вид */
function setTokens(p: string, lots: readonly LotView[]): Record<string, Token> {
  const [aMin, aMax] = minMax(lots.map((l) => l.area));
  const [fMin, fMax] = minMax(lots.map((l) => l.floor));
  const [cMin, cMax] = minMax(lots.map((l) => l.ceiling));
  const houses = uniq(lots.map((l) => l.building.n)).sort((a, b) => a - b);
  const out: Record<string, Token> = {
    [`${p}.area`]: t(areaSpan([aMin, aMax])),
    [`${p}.areaMin`]: t(areaText(aMin)),
    [`${p}.areaMax`]: t(areaText(aMax)),
    [`${p}.floor`]: t(span(fMin, fMax)),
    [`${p}.floorMin`]: n(fMin),
    [`${p}.floorMax`]: n(fMax),
    [`${p}.ceiling`]: t(span(cMin, cMax, '\u00a0м')),
    [`${p}.plans`]: n(uniq(lots.map((l) => l.plan.floorPlanId)).length),
    [`${p}.buildings`]: t(listText(houses)),
    [`${p}.buildingsN`]: n(houses.length),
    [`${p}.horizon`]: t(km(Math.max(...lots.map((l) => l.view.horizonKm)))),
  };
  const outdoor = (type: string) => lots.flatMap((l) => l.outdoor.filter((x) => x.type === type).map((x) => x.area));
  for (const type of ['terrace', 'garden'] as const) {
    const xs = outdoor(type);
    if (xs.length) out[`${p}.${type}`] = t(areaSpan(minMax(xs)));
  }
  const plots = lots.flatMap((l) => (l.plotArea ? [Math.round(l.plotArea / 10) / 10] : [])); // м² → сотки, до 0,1
  if (plots.length) out[`${p}.plot`] = t(span(...minMax(plots), '\u00a0сот.'));
  const kitchens = lots.flatMap((l) => (l.areaKitchen ? [l.areaKitchen] : []));
  if (kitchens.length) out[`${p}.kitchen`] = t(areaSpan(minMax(kitchens)));
  return out;
}

/** Словарь набора лотов: `lots.*` по всему набору и `lots.{zhk}.*` по каждому ЖК (тексты T16 про отдельные ЖК) */
export function lotsTokens(lots: readonly LotView[], o: { facet?: string } = {}): Dict {
  if (!lots.length) throw new Error(`[dict] пустой набор лотов${o.facet ? ` (${o.facet})` : ''}`);
  const out: Record<string, Token> = {
    ...setTokens('lots', lots),
    'lots.zhkN': n(uniq(lots.map((l) => l.zhk.id)).length),
    'lots.zhkList': t(listText(uniq(lots.map((l) => `«${l.zhk.name}»`)))),
    'lots.queues': t(queuesText(lots)),
  };
  for (const id of uniq(lots.map((l) => l.zhk.id)))
    Object.assign(
      out,
      setTokens(
        `lots.${id}`,
        lots.filter((l) => l.zhk.id === id),
      ),
    );
  const sdacha = /^sdacha-(20\d{2})$/.exec(o.facet ?? '')?.[1];
  if (sdacha) out.year = year(Number(sdacha));
  if (o.facet === 'pod-semeynuyu-ipoteku') {
    const cap = familyLimitPrice();
    out.cap = { text: rub(cap), html: `<span data-price="${cap}">${formatNumber(cap / 1e6)}\u00a0млн\u00a0₽</span>` };
  }
  return out;
}

/** Словарь посадочной: компания + ЖК (T05, T05t) + её лоты */
export function landingTokens(l: LandingRef): Dict {
  return { ...companyTokens(), ...(l.zhk ? zhkTokens(l.zhk) : {}), ...lotsTokens(landingLots(l), { facet: l.facet }) };
}
