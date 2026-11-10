// Словари токенов текстов (70 §70.18, D96, D100): компания, ЖК, набор лотов посадочной. Значения — только из
// проекций data (companyFacts, zhkFacts, zhkView, queuesOf, lotsOf → lotView); ВЛ — только vl-1 (D82).
// Голый Node (тесты): относительные импорты с .ts, без алиасов и astro:*.
import {
  area as areaText,
  areaRange,
  dateText,
  formatNumber,
  hoursText,
  km,
  monthText,
  NDASH,
  quarterText,
  rub,
} from '../../lib/format.ts';
import { getCatalog } from '../../lib/catalog/load.ts';
import {
  companyFacts,
  constructionOf,
  poiOf,
  familyLimitPrice,
  lotView,
  lotsOf,
  parking,
  queuesOf,
  zhkFacts,
  zhkView,
} from '../../lib/catalog/indexes.ts';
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
/** Класс ЖК словом (SPEC §2.2): бизнес · бизнес+ · премиум */
const CLASS_TEXT = { business: 'бизнес', business_plus: 'бизнес+', premium: 'премиум' } as const;

// ── Компания ──
// Имена — как у legalTokens() data (10 §10.26: `company.sales.bookingHours`, `company.warranty.lawMin.1`, `facts.keys.onTime`):
// FAQ, страницы компании и юр. тексты говорят одним словарём.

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
    // номер не рвётся по дефисам ([hyphen] layout): «000-⏎00-00»
    'company.phone': { text: c.phone, html: `<span class="nowrap">${c.phone}</span>` },
    'company.email.sales': t(c.email.sales),
    'company.email.privacy': t(c.email.privacy),
    'company.hours': t(`${hoursText(c.hours)} по Москве`),
    'company.bank.name': t(c.bank.name),
    'company.founded': year(c.founded),
    'company.sales.bookingHours': n(c.sales.bookingHours),
    'company.sales.bookingExtendHours': n(c.sales.bookingExtendHours),
    'company.warranty.structureYears': n(c.warranty.structureYears),
    'company.warranty.equipmentYears': n(c.warranty.equipmentYears),
    'company.warranty.finishYears': n(c.warranty.finishYears),
    ...Object.fromEntries(c.warranty.lawMin.map((v, i) => [`company.warranty.lawMin.${i + 1}`, n(v)])),
    'company.service.warrantyVisitDays': n(c.service.warrantyVisitDays),
    'facts.handedOver': n(f.handedOver),
    'facts.keys.onTime': n(f.keys.onTime),
    'facts.keys.total': n(f.keys.total),
    'facts.deliveredM2Floor': n(f.deliveredM2Floor),
    'facts.buildingM2Floor': n(f.buildingM2Floor),
    'facts.buildingUnits': n(f.buildingUnits),
    'facts.floorsMax': n(f.floorsMax),
    'facts.ceilingsMin': t(`${formatNumber(f.ceilingsMin)}\u00a0м`),
    'facts.landHa': n(f.landHa),
    'facts.team': n(f.team),
    'facts.natureWalk': n(natureWalk(cat)),
    // дата среза данных = эпоха легенды (D7); имя — как {asOf} у legalTokens() data
    asOf: t(dateText(cat.asOf)),
    'market.fetchedAt': t(dateText(cat.market.fetchedAt)),
  };
}

/** Порог «до воды, леса или луга — до N минут пешком» (70 §70.14.2 п. 2): у каждого ЖК есть такая точка с walkMin ≤ N */
export const NATURE_WALK_MAX = 5;
function natureWalk(cat = getCatalog()): number {
  for (const p of cat.projects) {
    const near = poiOf(p.id, cat).filter((x) => (x.kind === 'water' || x.kind === 'park') && x.walkMin !== undefined);
    if (!near.some((x) => (x.walkMin as number) <= NATURE_WALK_MAX))
      throw new Error(
        `[dict] у ЖК ${p.id} нет воды, леса или луга в ${NATURE_WALK_MAX} минутах — утверждение «Что для нас важно» п. 3 не доказано`,
      );
  }
  return NATURE_WALK_MAX;
}

// ── ЖК ──

/** Тариф УК строкой «65–75 ₽/м² в месяц» (`ZhkView.ukTariff`; без [data-price] — так его пропускают [price-attr] и lint-ads) */
export const ukMonthText = (id: ProjectId, cat = getCatalog()) => {
  const [a, b] = zhkView(id, cat).ukTariff;
  return `${span(a, b)}\u00a0₽/м² в месяц`;
};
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
  const { classSpec: spec, ukTariff: uk } = v;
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
    'zhk.ukMonth': t(ukMonthText(id)),
    'zhk.class': t(CLASS_TEXT[v.class]),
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
  if (v.salesStart) out['zhk.salesStart'] = t(dateText(v.salesStart));
  const proj = cat.projects.find((x) => x.id === id);
  const qids = queuesOf(id, cat).map((q) => q.id);
  for (const u of proj?.finish.upgrades ?? []) out[`zhk.upgrade.${u.id}`] = priceToken(u.ppmAdd, qids);
  // очереди: {zhk.q1.ready}, {zhk.q1.keys}, {zhk.q1.built}, {zhk.q1.houses} — «1, 2 и 3»; документы очереди —
  // {zhk.q1.rns} «50-00-000003-2026», {zhk.q1.rnsDate}, {zhk.q1.declDate}, {zhk.q1.zosDate}, {zhk.q1.rve}…
  for (const q of queuesOf(id, cat)) {
    const p = `zhk.q${q.n}`;
    out[`${p}.ready`] = t(quarterText(q.readyQuarter));
    if (q.keysByDdu) out[`${p}.keys`] = t(quarterText(q.keysByDdu));
    if (q.rve) {
      out[`${p}.built`] = year(Number(q.rve.date.slice(0, 4)));
      out[`${p}.rve`] = t(q.rve.number);
      out[`${p}.rveDate`] = t(dateText(q.rve.date));
    }
    if (q.rns) {
      out[`${p}.rns`] = t(q.rns.number);
      out[`${p}.rnsDate`] = t(dateText(q.rns.date));
    }
    if (q.declaration) out[`${p}.declDate`] = t(dateText(q.declaration.date));
    if (q.zos) out[`${p}.zosDate`] = t(dateText(q.zos.date));
    out[`${p}.developer`] = t(q.developerName);
    const units = cat.lots.filter((l) => l.phaseId === q.id && (l.kind === 'apartment' || l.kind === 'townhouse'));
    out[`${p}.units`] = n(units.filter((l) => l.kind === 'apartment').length);
    const th = units.filter((l) => l.kind === 'townhouse').length;
    if (th) out[`${p}.townhouses`] = n(th);
    const houses = cat.buildings.filter((b) => b.phaseId === q.id && b.kind === 'house').map((b) => b.n);
    if (houses.length) {
      out[`${p}.houses`] = t(listText(houses));
      out[`${p}.housesN`] = n(houses.length);
    }
  }
  Object.assign(out, buildTokens(id, cat));
  return out;
}

/**
 * Цена в тексте — только в [data-price] (D105) с очередями `data-queue` (70 §70.3.6: Dz этих очередей — на странице):
 * доплата за отделку за м², пороги
 */
const priceToken = (v: number, queues: readonly string[], text = rub(v)): Token => ({
  text: rub(v),
  n: v,
  html: `<span data-price="${v}" data-queue="${queues.join(' ')}">${text}</span>`,
});

/**
 * Ход строительства — последний отчёт ЖК (10 §10.21, D95 п. 6): {zhk.build.date}, {zhk.build.month},
 * {zhk.build.k1.pct} «74 %», {zhk.build.q2.pct} — по корпусам очереди («53 %» или «48–56 %»: одно число на очередь
 * не врёт при расхождении корпусов), {zhk.build.k4.floors} — этажей каркаса; {zhk.k4.floors} — этажность корпуса.
 * Проценты — только из progress (D47), в текстах — токены.
 */
function buildTokens(id: ProjectId, cat = getCatalog()): Record<string, Token> {
  const out: Record<string, Token> = {};
  const queues = queuesOf(id, cat); // без concept (D82)
  const site = new Set(queues.map((q) => q.id));
  for (const b of cat.buildings.filter((x) => site.has(x.phaseId) && x.kind === 'house')) out[`zhk.k${b.n}.floors`] = n(b.floors);
  const last = constructionOf(id, cat)[0];
  if (!last) return out;
  out['zhk.build.date'] = t(dateText(last.date));
  out['zhk.build.month'] = t(monthText(last.month));
  for (const p of last.progress) {
    out[`zhk.build.k${p.building.n}.pct`] = { text: `${p.pct}\u00a0%`, n: p.pct };
    if (p.floorsDone !== null) out[`zhk.build.k${p.building.n}.floors`] = n(p.floorsDone);
  }
  for (const q of queues) {
    const pct = last.progress.filter((p) => cat.buildings.find((b) => b.id === p.building.id)?.phaseId === q.id).map((p) => p.pct);
    if (!pct.length) continue;
    const [lo, hi] = [Math.min(...pct), Math.max(...pct)];
    out[`zhk.build.q${q.n}.pct`] = { text: lo === hi ? `${lo}\u00a0%` : `${lo}–${hi}\u00a0%`, n: hi };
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
    out.cap = priceToken(cap, uniq(lots.map((l) => l.queue.id)), `${formatNumber(cap / 1e6)}\u00a0млн\u00a0₽`);
  }
  return out;
}

// ── Статья: новость T22, гайд T23a ──

/** ЖК статьи под своим префиксом: `{tz.name}`, `{sg.q2.rveDate}`; у статьи об одном ЖК — ещё `{zhk.*}` */
function scoped(id: ProjectId): Record<string, Token> {
  return Object.fromEntries(Object.entries(zhkTokens(id)).map(([k, v]) => [`${id}${k.slice(3)}`, v]));
}

/**
 * Акция статьи (D54, 70 §70.6): `{offer.title}`, `{offer.discount}` «5 %», `{offer.start}`, `{offer.end}`
 * (`{offer.endIso}` — дата версий D83); свободные
 * квартиры акции — `{offer.lots.area}`, `{offer.lots.terrace}`… (у акции до старта продаж набора нет)
 */
function offerTokens(promoId: string): Record<string, Token> {
  const cat = getCatalog();
  const o = cat.offers.find((x) => x.id === promoId);
  if (!o) throw new Error(`[dict] нет акции ${promoId}`);
  const d = o.discount.type === 'percent' ? `${formatNumber(o.discount.value)}\u00a0%` : rub(o.discount.value);
  const lots = o.appliesTo.projectIds
    .flatMap((p) => lotsOf({ projectId: p }, cat))
    .filter((u) => u.promoIds?.includes(o.id))
    .map((u) => lotView(u, cat));
  return {
    'offer.title': t(o.title),
    'offer.discount': t(d),
    'offer.start': t(dateText(o.start)),
    'offer.end': t(dateText(o.end)),
    // ISO конца акции — только в атрибуте версий `:::before {offer.endIso}` (D83, md.ts)
    'offer.endIso': t(o.end),
    ...(lots.length ? setTokens('offer.lots', lots) : {}),
  };
}

/** ЖК под своими префиксами: `{tz.name}`, `{sl.ukMonth}` — страницы о нескольких ЖК (владельцам, статьи) */
export const scopedZhkTokens = (ids: readonly ProjectId[]): Dict => Object.assign({}, ...ids.map(scoped));

/** Словарь статьи: компания (с датой среза `{asOf}`) + ЖК статьи + акция */
export function articleTokens(a: { projectIds: readonly ProjectId[]; promoId?: string }): Dict {
  return {
    ...companyTokens(),
    ...(a.projectIds.length === 1 ? zhkTokens(a.projectIds[0] as ProjectId) : {}),
    ...Object.assign({}, ...a.projectIds.map(scoped)),
    ...(a.promoId ? offerTokens(a.promoId) : {}),
  };
}

/** Словарь посадочной: компания + ЖК (T05, T05t) + её лоты */
export function landingTokens(l: LandingRef): Dict {
  return { ...companyTokens(), ...(l.zhk ? zhkTokens(l.zhk) : {}), ...lotsTokens(landingLots(l), { facet: l.facet }) };
}
