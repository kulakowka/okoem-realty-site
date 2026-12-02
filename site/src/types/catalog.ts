// Канон данных кодом (SPEC §7.3 А, D73; схемы и имена полей — 10-data). Схема — zod `.strict()`, тип — z.infer
// (разобранное, после сдвига) и z.input (сырое, как в файлах). Даты легенды брендированы: при разборе их сдвигает
// текущая легенда (lib/legend.ts, D7) — по умолчанию эпоха сборки; генератор и тесты задают её явно (`withLegend`).
// Клиентский код импортирует отсюда только типы (`import type`): zod в _astro/*.js — ошибка [client-deps].
import { z } from 'zod';
import { ANCHOR, legend, type Legend } from '../lib/legend.ts';
import { match } from '../lib/routes.ts';
import {
  BANDS,
  BUILD_STATES,
  FEATURES,
  FINISH_IDS,
  FORMATS,
  K_LAYOUTS,
  LOT_STATUSES,
  NATURE_IDS,
  PROJECT_IDS,
  RUMBS,
  SALE_STATES,
  SIDES,
  STAGES,
  VIEW_IDS,
} from '../lib/catalog/status.ts';
import type { ISODate, SaleState, ZhkId } from './contracts.ts';

export type { ISODate, SaleState, ZhkId };

// ── Легенда и сдвиг дат ──

export type Shift = Pick<Legend, 'd' | 'm' | 'q' | 'y'>;
/** Без сдвига: сырые даты от anchor (генератор, проверки файлов) */
export const IDENTITY: Shift = { d: (s) => s, m: (s) => s, q: (s) => s, y: (n) => n };

let active: Shift | undefined;
/** Разбор схем с заданной легендой; вне вызова — легенда сборки (`legend()`) */
export function withLegend<T>(shift: Shift, fn: () => T): T {
  const prev = active;
  active = shift;
  try {
    return fn();
  } finally {
    active = prev;
  }
}
const cur = (): Shift => active ?? legend();

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const QUARTER_RE = /^\d{4}-Q[1-4]$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
export const isoDate = () => z.string().regex(ISO_RE);
export const legendDate = () =>
  isoDate()
    .transform((v) => cur().d(v))
    .brand<'LegendDate'>();
export const legendQuarter = () =>
  z
    .string()
    .regex(QUARTER_RE)
    .transform((v) => cur().q(v))
    .brand<'LegendQuarter'>();
export const legendMonth = () =>
  z
    .string()
    .regex(MONTH_RE)
    .transform((v) => cur().m(v))
    .brand<'LegendMonth'>();
export const legendYear = () =>
  z
    .number()
    .int()
    .transform((v) => cur().y(v))
    .brand<'LegendYear'>();
export type LegendDate = z.output<ReturnType<typeof legendDate>>;
export type LegendQuarter = z.output<ReturnType<typeof legendQuarter>>;
export type Quarter = `${number}-Q${1 | 2 | 3 | 4}`;

// ── Словари (порядок = биты клиентского JSON, 10 §10.2, §10.14): живут в lib/catalog/status.ts без zod — клиент
//    импортирует их оттуда ([client-deps]); здесь реэкспорт для схем и серверного кода ──

export {
  BANDS,
  BUILD_STATES,
  FEATURES,
  FINISH_IDS,
  FORMATS,
  K_LAYOUTS,
  LOT_STATUSES,
  NATURE_IDS,
  PROJECT_IDS,
  RUMBS,
  SALE_STATES,
  SIDES,
  STAGES,
  VIEW_IDS,
};

const ProjectId = z.enum(PROJECT_IDS);
const ViewId = z.enum(VIEW_IDS);
const Feature = z.enum(FEATURES);
const FinishId = z.enum(FINISH_IDS);
const Side = z.enum(SIDES);
const Band = z.enum(BANDS);
const KLayout = z.enum(K_LAYOUTS);
const LotStatus = z.enum(LOT_STATUSES);
const BuildState = z.enum(BUILD_STATES);
const Rumb = z.enum(RUMBS);

export type ProjectId = z.infer<typeof ProjectId>;
export type ViewId = z.infer<typeof ViewId>;
export type Nature = (typeof NATURE_IDS)[number];
export type Feature = z.infer<typeof Feature>;
export type FinishId = z.infer<typeof FinishId>;
export type Side = z.infer<typeof Side>;
export type Band = z.infer<typeof Band>;
export type KLayout = z.infer<typeof KLayout>;
export type LotStatus = z.infer<typeof LotStatus>;
export type BuildState = z.infer<typeof BuildState>;
export type Rumb = z.infer<typeof Rumb>;
export type Format = (typeof FORMATS)[number];
export type Stage = (typeof STAGES)[number];

const id = () => z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$|^[LT]\d{2}$/);
const rub = () => z.number().int().nonnegative();
const m2 = () => z.number().positive();
const pair = <T extends z.ZodType>(t: T) => z.tuple([t, t]);
const text = (max?: number) => (max ? z.string().min(1).max(max) : z.string().min(1));
/** Номер документа: нули демо (D32) и токен года `{Y}` — год сдвинутой даты (10 §10.3) */
const docNumber = () => z.string().regex(/^[0-9-]+(?:\{Y\})?$/);
const noDigits = (s: string) => !/[\d%]/.test(s);
/** Фасады: буквы T, R, B, L без повторов, в порядке шаблона этажа ('TLB', 'RBL') */
const sides = () => z.string().regex(/^(?!.*(.).*\1)[TRBL]{1,4}$/);

export const Source = z.object({ title: text(), url: z.url().optional(), asOf: isoDate(), method: text().optional() }).strict();
export type Source = z.infer<typeof Source>;

// ── projects.yaml (10 §10.4.1) ──

export const EarlyQueue = z
  .object({
    id: id(),
    name: text(),
    city: text(),
    year: legendYear(),
    units: z.number().int().positive(),
    m2: z.number().int().positive(),
    rve: z.object({ number: docNumber(), date: legendDate() }).strict(),
    keysByDdu: legendQuarter(),
    keysFact: legendQuarter(),
  })
  .strict();

export const Developer = z
  .object({ id: id(), legalName: text(), inn: z.string().regex(/^0{10}$/), ogrn: z.string().regex(/^0{13}$/) })
  .strict();

const Bank = z.object({ name: text(), license: text() }).strict();
export const Declaration = z
  .object({
    id: id(),
    projectId: ProjectId,
    developerId: id(),
    phaseIds: z.array(id()).min(1),
    commercialName: text(),
    rns: z.object({ number: docNumber(), date: legendDate() }).strict(),
    declaration: z.object({ date: legendDate(), url: z.url() }).strict(),
    zos: z.object({ date: legendDate() }).strict(),
    land: z.object({ kind: z.enum(['own', 'lease']), date: legendDate() }).strict(),
    escrowBank: Bank.optional(), // нет → company.bank
    /** Аккредитация домов банками-кредиторами (T18 «{bank} — дом аккредитован {date}», 20 §20.15, 70 §70.4.1) */
    accreditation: z.array(z.object({ bankId: id(), date: legendDate() }).strict()).default([]),
  })
  .strict();

const Sales = z.object({ free: z.number().int().min(0), reserved: z.number().int().min(0), closed: z.number().int().min(0) }).strict();
export const Phase = z
  .object({
    id: id(),
    n: z.number().int().positive(),
    state: BuildState,
    contract: z.enum(['ddu', 'dkp']).nullable(),
    readyQuarter: legendQuarter(),
    keysByDdu: legendQuarter().optional(),
    keysFact: legendQuarter().optional(),
    salesStart: legendDate().optional(),
    declarationId: id().optional(),
    rve: z.object({ number: docNumber(), date: legendDate() }).strict().optional(), // разрешение на ввод
    sales: Sales, // sold = остаток
    salesTh: Sales.optional(),
    priceSteps: z.array(z.object({ date: legendDate(), pct: z.number() }).strict()),
    installment: z
      .object({ downMinPct: z.number(), maxMonths: z.union([z.number().int(), z.literal('auto')]) })
      .strict()
      .nullable(),
    parking: z.object({ count: z.number().int(), free: z.number().int(), priceFrom: rub().optional(), priceTo: rub().optional() }).strict(),
    storage: z
      .object({
        count: z.number().int(),
        free: z.number().int(),
        areaFrom: m2().optional(),
        areaTo: m2().optional(),
        priceFrom: rub().optional(),
        priceTo: rub().optional(),
      })
      .strict(),
  })
  .strict();

const XY = z.tuple([z.number(), z.number()]);
export const Poi = z
  .object({
    id: id(),
    kind: z.enum(['school', 'kindergarten', 'clinic', 'shop', 'park', 'water', 'sport', 'transport']),
    name: text(),
    walkMin: z.number().int().min(0).optional(),
    driveMin: z.number().int().positive().optional(),
    xy: XY, // в координатах location/{zk}.json
    source: z.object({ title: z.literal('Легенда демо-проекта'), method: z.literal('оценка, не замер'), asOf: legendDate() }).strict(),
  })
  .strict();

export const ConstructionUpdate = z
  .object({
    id: id(), // `${zk}-${yyyy-mm}`; после сдвига пересчитывает load.ts
    date: legendDate(),
    text: text(),
    progress: z.array(
      z
        .object({
          buildingId: id(),
          stage: z.enum(STAGES),
          pct: z.number().min(0).max(100),
          floorsDone: z.number().int().min(0).optional(),
        })
        .strict(),
    ),
    media: z.array(z.string().min(1)), // кадр media-shotlist, 1 на месяц
  })
  .strict();

const PriceSub = z.object({ base: rub(), lambda: z.number().positive(), corridor: pair(rub()), budget: pair(rub()) }).strict();
export const Project = z
  .object({
    id: ProjectId,
    slug: z.string().regex(/^[a-z]+(?:-[a-z]+)*$/),
    name: text(),
    class: z.enum(['business', 'business_plus', 'premium']),
    formats: z.array(z.enum(['club', 'midrise', 'townhouse', 'roofHouse'])).min(1),
    locality: text(), // «г. о. Истра» — карточки, фиды
    address: text(),
    highway: text(),
    kmFromMkad: z.number().positive(),
    // asOf — дата оценки (70 §70.7 «оценка по Яндекс Картам на {date:text}», B06 «Яндекс Карты, {date}»), сдвигается с эпохой
    minsToMkad: z.object({ am: z.number().int(), pm: z.number().int(), method: text(), asOf: legendDate() }).strict(),
    usp: z.array(text()).min(1),
    ukTariff: pair(rub()),
    classSpec: z.record(z.string(), z.union([z.string(), z.number()])), // 01 §5.4
    finish: z.object({ base: FinishId, upgrades: z.array(z.object({ id: FinishId, ppmAdd: rub() }).strict()) }).strict(),
    pricing: z
      .object({
        base: rub(),
        lambda: z.number().positive(),
        areaAnchor: z.number().positive().optional(),
        areaSlope: z.number().positive().optional(),
        corridor: pair(rub()),
        budget: pair(rub()),
        townhouse: PriceSub.optional(),
        roof: PriceSub.optional(),
      })
      .strict(),
    views: z
      .object({
        azimuthDeg: z.number().min(0).max(359), // фасад T
        sides: z.object({ T: ViewId, R: ViewId, B: ViewId, L: ViewId }).strict(),
        sectorDeg: pair(z.number()),
        horizonKm: z.partialRecord(ViewId, z.array(z.number().positive()).min(1)),
        near: z.partialRecord(ViewId, z.string().includes('{m}')),
      })
      .strict(),
    // city — короткий гео-токен title T03, T04, T05, T07 (ревью сайта r1, seo P1-1; читает core `lib/seo.ts`)
    seo: z.object({ place: z.object({ prep: text(20), text: text(60) }).strict(), okrug: text(), city: text(20) }).strict(),
    // демо '0'; locality — населённый пункт YRL `locality-name`, если в `locality` его нет (СГ, СЛ, ТЗ: там только округ)
    feed: z
      .object({
        yandexBuildingId: z.string(),
        locality: text()
          .refine((s) => !/г\. ?о\./.test(s))
          .optional(),
      })
      .strict(),
    developerId: id(),
    salesOfficeId: id(),
    phases: z.array(Phase).min(1),
    poi: z.array(Poi),
    construction: z.array(ConstructionUpdate),
  })
  .strict();

export const Root = z
  .object({
    legend: z.object({ anchor: z.literal(ANCHOR), seed: z.literal(20261101), priceScenario: z.enum(['a', 'b']) }).strict(),
    early: z.object({ queues: z.array(EarlyQueue) }).strict(),
    developers: z.array(Developer),
    declarations: z.array(Declaration),
    projects: z.array(Project).length(5),
  })
  .strict();

export type EarlyQueue = z.infer<typeof EarlyQueue>;
export type Developer = z.infer<typeof Developer>;
export type Declaration = z.infer<typeof Declaration>;
export type Phase = z.infer<typeof Phase>;
export type Poi = z.infer<typeof Poi>;
export type ConstructionUpdate = z.infer<typeof ConstructionUpdate>;
export type Project = z.infer<typeof Project>;
export type Root = z.infer<typeof Root>;
export type RootInput = z.input<typeof Root>;
export type ProjectInput = z.input<typeof Project>;
export type PhaseInput = z.input<typeof Phase>;

// ── catalog.config.ts (10 §10.5–10.6) ──

export const Outdoor = z
  .object({
    type: z.enum(['loggia', 'balcony', 'terrace', 'garden']),
    area: m2(),
    k: z.union([z.literal(0), z.literal(0.3), z.literal(0.5)]),
  })
  .strict();
export const Layout = z
  .object({
    id: z.string().regex(/^[LT]\d{2}$/),
    areaNominal: m2(),
    bedrooms: z.number().int().min(0),
    rooms: z.number().int().min(0),
    roomsLegal: z.number().int().positive().nullable(), // null — студия
    euro: z.boolean(),
    studio: z.boolean(),
    kLayout: KLayout,
    outdoor: z.array(Outdoor),
    plot: m2().optional(), // участок ТХ
    target: z.object({ living: m2(), kitchen: m2().nullable() }).strict(), // цель [plan-target]
    bathrooms: z.number().int().positive(),
    guestWc: z.boolean(),
    win: sides(),
    features: z.array(Feature),
    levels: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    format: z.enum(FORMATS),
    ceiling: z.number().positive().optional(), // иначе — потолок корпуса
  })
  .strict();
export type Outdoor = z.infer<typeof Outdoor>;
/** Строка наружного в проекции: `part` — засчитанная площадь area·k до сотых (`outdoorPart()`, D90): Σ explication + Σ part = area */
export type OutdoorRow = Outdoor & { part: number };
export type Layout = z.infer<typeof Layout>;

const ViewOverride = z.union([ViewId, z.tuple([ViewId, z.number().int(), ViewId])]); // [ниже, с этажа N, выше]
export const Section = z
  .object({ id: id(), buildingId: id(), n: z.number().int().positive(), templateId: id(), kSection: z.number() })
  .strict();
export const Building = z
  .object({
    id: id(),
    projectId: ProjectId,
    phaseId: id(),
    n: z.number().int().positive(),
    name: text(), // «Корпус 4», «Дом 3», «Блок Т2»
    kind: z.enum(['house', 'townhouseBlock']),
    floors: z.number().int().positive(),
    ceiling: z.number().positive(),
    azimuthDeg: z.number().optional(), // нет → Project.views.azimuthDeg
    views: z.partialRecord(Side, ViewOverride).optional(),
    units: z.array(z.string().regex(/^T\d{2}$/)).optional(), // блок ТХ: планировки по номерам
    sections: z.array(z.object({ templateId: id(), kSection: z.number() }).strict()), // секции по порядку
    feed: z.object({ yandexHouseId: z.string() }).strict(), // демо '0'
  })
  .strict();
const Stack = z.string().regex(/^(?:[LT]\d{2}[TRBL]+)(?: [LT]\d{2}[TRBL]+)*$/); // 'L04TL L03T …', pos = порядок
export const FloorTemplate = z
  .object({
    id: id(),
    first: Stack,
    typ: Stack,
    sb: Stack.optional(),
    top: Stack,
    roof: Stack.optional(),
    // раскладка, по которой шли продажи (D137 п. 5): исправили угол окон планировки — вид и цена новые, а статусы
    // (score 10 §10.10 п. 4) — по прежней раскладке: номера, URL и квоты статусов те же; планировки по pos — те же
    statusAs: z.object({ first: Stack, typ: Stack, sb: Stack, top: Stack, roof: Stack }).partial().strict().optional(),
  })
  .strict();
export const FloorPlan = z
  .object({
    id: id(), // `{zhk}-{slug}`
    projectId: ProjectId,
    layoutId: z.string(),
    slug: z.string(),
    status: z.enum(['active', 'archived']),
    archivedAt: isoDate().optional(), // 301 через 60 дней — 50
  })
  .strict();
export type Section = z.infer<typeof Section>;
export type Building = z.infer<typeof Building>;
export type FloorTemplate = z.infer<typeof FloorTemplate>;
export type FloorPlan = z.infer<typeof FloorPlan>;
export type ViewOverride = z.infer<typeof ViewOverride>;

// ── Лоты, catalog/*.json (10 §10.13) ──

export const ViewPassport = z
  .object({
    side: ViewId,
    band: Band,
    horizonKm: z.number().positive(),
    openSectorDeg: z.number().int().min(0).max(360),
    sunHoursMarch: z.number().min(0),
    note: z.string().nullable(),
  })
  .strict();
export type ViewPassport = z.infer<typeof ViewPassport>;

// Порядок ключей = порядок в catalog/*.json (генератор пишет «в порядке схемы», 10 §10.10 п. 7): id, kind, база, свои
const lotBase = {
  phaseId: id(),
  buildingId: id(),
  number: z.number().int().positive(),
  floor: z.number().int().positive(),
  status: LotStatus,
  statusDate: legendDate(),
  ppm: rub(),
  price: rub(),
  priceOld: rub().optional(),
  promoIds: z.array(id()),
  area: m2(),
};
const unitFields = {
  floorTo: z.number().int().positive().optional(),
  layoutId: z.string().regex(/^[LT]\d{2}$/),
  at: sides(),
  areaLiving: m2(),
  areaKitchen: m2().nullable(), // null — студия (кухня в общей комнате)
  views: z.array(ViewId).min(1),
  orientation: z.array(Rumb).min(1),
  view: ViewPassport,
};
export const ApartmentLot = z
  .object({ id: id(), kind: z.literal('apartment'), ...lotBase, sectionId: id(), pos: z.number().int().positive(), ...unitFields })
  .strict();
export const TownhouseLot = z.object({ id: id(), kind: z.literal('townhouse'), ...lotBase, ...unitFields, plotArea: m2() }).strict();
export const CommercialLot = z
  .object({
    id: id(),
    kind: z.literal('commercial'),
    ...lotBase,
    ceiling: z.number().positive(),
    entrance: z.enum(['street', 'street+yard']),
    wetPoint: z.boolean(),
    hood: z.boolean(),
    powerKw: z.number().int().positive(),
    glazingM: z.number().positive(),
    purposes: z.array(text()).min(1),
  })
  .strict();
export const Lot = z.discriminatedUnion('kind', [ApartmentLot, TownhouseLot, CommercialLot]);
export type ApartmentLot = z.infer<typeof ApartmentLot>;
export type TownhouseLot = z.infer<typeof TownhouseLot>;
export type CommercialLot = z.infer<typeof CommercialLot>;
export type Lot = z.infer<typeof Lot>;
export type LotInput = z.input<typeof Lot>;
export type LotKind = Lot['kind'];

export const CatalogFile = z.object({ v: z.literal(1), projectId: ProjectId, lots: z.array(Lot) }).strict();
export type CatalogFile = z.infer<typeof CatalogFile>;
export type CatalogFileInput = z.input<typeof CatalogFile>;

const Counts = z
  .object({ total: z.number().int(), free: z.number().int(), reserved: z.number().int(), closed: z.number().int(), sold: z.number().int() })
  .strict();
export const CatalogManifest = z
  .object({
    seed: z.literal(20261101),
    configSha256: z.string().regex(/^[0-9a-f]{64}$/),
    files: z.record(z.string(), z.string().regex(/^[0-9a-f]{64}$/)),
    // очередь → квартиры; `:th` — ТХ, `:commercial` — помещения
    counts: z.record(z.string(), Counts),
  })
  .strict();
export type CatalogManifest = z.infer<typeof CatalogManifest>;
export type Counts = z.infer<typeof Counts>;

// ── offers.yaml (§7.3 А1, 10 §10.19, 70 §70.6) ──

export const Promo = z
  .object({
    id: id(),
    title: text().refine(noDigits, 'title акции — без чисел и % (D54)'), // H1 T20
    seoTitle: text(40).refine(noDigits, 'seoTitle — без чисел и % (D54)'),
    chip: text().refine((s) => /\d/.test(s), 'chip — с числом (D54)'), // «−5 % · до {end:date}»
    start: legendDate(),
    end: legendDate(),
    organizer: id(), // developers[].id → developerName
    conditions: text(600),
    discount: z.object({ type: z.literal('percent'), value: z.number().positive().max(50) }).strict(),
    limit: z.number().int().positive().optional(),
    appliesTo: z
      .object({
        projectIds: z.array(ProjectId).min(1),
        kinds: z.array(z.enum(['apartment', 'townhouse', 'parking'])).min(1),
        features: z.array(Feature).optional(),
        formats: z.array(z.literal('flat')).optional(),
      })
      .strict(),
  })
  .strict();
export const Offers = z.array(Promo);
export type Promo = z.infer<typeof Promo>;

// ── documents.json (10 §10.20) ──

export const DOC_TYPES = [
  'rns',
  'declaration',
  'zos',
  'land',
  'expertise',
  'ddu-sample',
  'dkp-sample',
  'rve',
  'report',
  'uk-contract',
  'acceptance',
  'booking-sample',
  'transfer-act',
] as const;
export const DocumentItem = z
  .object({
    id: id(),
    projectId: ProjectId.nullable(),
    phaseIds: z.array(id()),
    type: z.enum(DOC_TYPES),
    title: text(),
    number: docNumber(),
    date: legendDate(),
    issuer: text(),
    pages: z.number().int().positive(),
    file: z.string().regex(/^\/files\/dokumenty\/(?:sg|sl|tz|oy|vl|company)\/[a-z0-9-]+\.pdf$/),
    eisgsUrl: z.literal('https://xn--80az8a.xn--d1aqf.xn--p1ai/'),
    version: z.literal(1),
    demo: z.literal(true),
  })
  .strict();
export const Documents = z.array(DocumentItem);
export type DocumentItem = z.infer<typeof DocumentItem>;

/**
 * Манифест `scripts/docs/make-pdf.mjs` (prebuild) → `src/.generated/documents.json`: собранные PDF, их размер и
 * страницы; `epoch` и `html` (sha256 исходного HTML с версией рендера) сверяет `make-pdf.mjs --check`
 */
export const DocFiles = z
  .object({
    version: z.literal(2),
    epoch: isoDate(),
    browser: z.string().min(1).optional(), // «chrome 158.0.8127.38» — чем отрисованы (ключ кеша make-pdf)
    files: z.record(
      id(),
      z
        .object({
          file: z.string().regex(/^\/files\/dokumenty\/[a-z]+\/[a-z0-9-]+\.pdf$/),
          bytes: z.number().int().positive(),
          pages: z.number().int().positive(),
          sha256: z.string().regex(/^[0-9a-f]{64}$/),
          html: z.string().regex(/^[0-9a-f]{64}$/),
        })
        .strict(),
    ),
  })
  .strict();
export type DocFiles = z.infer<typeof DocFiles>;

// ── market.json (не сдвигается, 10 §10.16) и mortgage-programs.json (buy, схема — 10 §10.17) ──

export const Market = z
  .object({
    v: z.literal(1),
    fetchedAt: isoDate(),
    keyRate: z.object({ value: z.number(), decidedAt: isoDate(), nextReview: isoDate(), source: Source }).strict(),
    marketRate: z.object({ value: z.number(), segment: z.literal('primary'), asOf: isoDate(), source: Source }).strict(),
    reference: z
      .object({
        asvLimit: rub(),
        taxDeduction: z.object({ property: rub(), interest: rub() }).strict(),
        matcapital: z.object({ first: z.number(), second: z.number() }).strict(),
      })
      .strict(),
  })
  .strict();
export type Market = z.infer<typeof Market>;

const Program = z
  .object({
    id: z.enum(['market', 'family', 'it', 'military']),
    status: z.enum(['active', 'draft']),
    title: text(),
    creditorId: z.literal('demo-bank'),
    rate: z.union([z.number(), z.literal('market')]).optional(),
    rates: z
      .array(
        z
          .object({
            children: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
            rate: z.number(),
            limit: rub(),
          })
          .strict(),
      )
      .optional(),
    rateDown50: z.number().optional(),
    prefLimit: rub().optional(),
    subsidyMonths: z.literal(180).optional(),
    rateAfter: z
      .object({ plusPp: z.literal(4), keyPlusPp: z.literal(3) })
      .strict()
      .optional(),
    minDownPct: z.number(),
    minTermYears: z.literal(3),
    maxTermYears: z.literal(30),
    minLoan: z.literal(300000),
    maxLoan: rub().optional(),
    feesRub: z.literal(0),
    eligibility: z
      .object({
        childUnder7OrDisabled: z.literal(true).optional(),
        onePerFamily: z.literal(true).optional(),
        ageMin: z.number().optional(),
        ageMax: z.number().optional(),
        incomeMinRub: z.number().optional(),
        region: z.literal('Москва и МО'),
      })
      .strict(),
    source: Source,
  })
  .strict();
export const MortgagePrograms = z
  .object({
    v: z.literal(1),
    asOf: isoDate(),
    creditors: z
      .array(z.object({ id: z.literal('demo-bank'), name: text(), license: text(), conditionsUrl: z.url().nullable() }).strict())
      .min(1),
    insurance: z.object({ lifePctYear: z.literal(0.5), refusalPenaltyPp: z.literal(1) }).strict(),
    programs: z.array(Program),
    combos: z.array(
      z
        .object({ id: z.string(), structure: z.enum(['two-contracts', 'single']), parts: z.tuple([z.string(), z.literal('market')]) })
        .strict(),
    ),
  })
  .strict();
export type MortgagePrograms = z.infer<typeof MortgagePrograms>;
export type MortgageProgram = MortgagePrograms['programs'][number];
export type MortgageProgramsInput = z.input<typeof MortgagePrograms>;

// ── company.ts (D96, §7.3 А3) ──

const Url = z.string().regex(/^(?:https:\/\/|\/)/);
export const Company = z
  .object({
    brand: z.literal('Окоём'),
    alternateName: z.array(text()),
    idea: text(),
    founded: legendYear(),
    city: text(),
    legal: z.object({ name: text(), inn: z.string(), ogrn: z.string(), address: text() }).strict(),
    phone: z.string().regex(/^\+7 \(\d{3}\) \d{3}-\d{2}-\d{2}$/),
    email: z.object({ sales: z.email(), privacy: z.email() }).strict(),
    hours: z
      .object({ tz: z.literal('Europe/Moscow'), from: z.literal('10:00'), to: z.literal('21:00'), off: z.array(z.string()).max(0) })
      .strict(),
    channels: z
      .object({
        max: z.object({ enabled: z.boolean(), url: Url, bot: z.string().optional() }).strict(),
        vk: z.object({ enabled: z.boolean(), url: Url }).strict(),
        telegram: z.object({ url: Url, chat: z.literal(false) }).strict(),
        whatsapp: z.object({ enabled: z.literal(false) }).strict(),
      })
      .strict(),
    bank: Bank,
    warranty: z
      .object({
        structureYears: z.literal(5),
        equipmentYears: z.literal(3),
        finishYears: z.literal(2),
        lawMin: z.tuple([z.literal(3), z.literal(3), z.literal(1)]),
      })
      .strict(),
    partner: z
      .object({ commissionPct: z.record(ProjectId, pair(z.number())), fixDays: z.literal(30), fixAfterViewingDays: z.literal(90) })
      .strict(),
    /** tradeInFixDays — закрепление новой квартиры при обмене (08b §2.4 `{tradein.fixDays}`, 02 «фиксация 60 дней»; ревью сайта r1, business P2-10) */
    sales: z
      .object({
        vipThreshold: z.literal(80_000_000),
        bookingHours: z.literal(72),
        bookingExtendHours: z.literal(72),
        tradeInFixDays: z.literal(60),
      })
      .strict(),
    /** Сервис УК (01 §5.9, 20 §20.19 «Гарантийный выезд — за 3 рабочих дня») */
    service: z.object({ warrantyVisitDays: z.literal(3) }).strict(),
    processors: z.array(z.object({ role: text(), name: text(), address: text() }).strict()).min(1),
    team: z.number().int().positive(),
    landHa: z.number().positive(),
    salesOffices: z
      .array(
        z
          .object({
            id: id(),
            name: text(),
            address: text(),
            projectIds: z.array(ProjectId).min(1),
            showroom: z.literal(true).optional(),
            /** Координаты офиса — только prod (`RealEstateAgent#office` geo, 50 §50.6, §50.9 п. 4); в демо нет (D64) */
            geo: z
              .object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
              .strict()
              .optional(),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();
export type Company = z.infer<typeof Company>;
export type CompanyInput = z.input<typeof Company>;

// ── Контент: новости и гайды (§7.3 А1, 10 §10.22; content.config.ts импортирует) ──

const routePath = () => z.string().refine((p) => match(p) !== null, 'путь не из ROUTES');
const newsFields = {
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: text(60),
  h1: text(),
  description: z
    .string()
    .min(107)
    .max(147)
    .refine((s) => !/^Демо-проект/.test(s), 'префикс «Демо-проект.» ставит только fitDesc() (D33)'),
  date: legendDate(),
  updatedDate: legendDate().optional(),
  lead: text(200),
  kind: z.enum(['news', 'construction', 'sales', 'company']),
  projectIds: z.array(ProjectId),
  promoId: id().optional(),
  cover: z.string().min(1), // кадр с ~1x1 и ~4x3 (D95)
};
const h1NotTitle = (v: { h1: string; title: string }) => v.h1 !== v.title;
export const NewsItem = z.object(newsFields).strict().refine(h1NotTitle, 'h1 ≠ title');
export const GuideItem = z
  .object({ ...newsFields, sources: z.array(Source).min(1), money: z.array(routePath()).min(2), market: z.literal(true).optional() })
  .strict()
  .refine(h1NotTitle, 'h1 ≠ title');
export type NewsItem = z.infer<typeof NewsItem>;
export type GuideItem = z.infer<typeof GuideItem>;

// ── Планы, генплан, локация (зона plans рисует, схема — 10 §10.7, §10.24) ──

export const ROOM_TYPES = [
  'kitchenLiving',
  'kitchen',
  'living',
  'bedroom',
  'master',
  'study',
  'studio',
  'bath',
  'wc',
  'hall',
  'corridor',
  'storage',
  'wardrobe',
  'laundry',
  'stair',
  'technical',
] as const;
const Room = z.object({ id: z.string(), type: z.enum(ROOM_TYPES), name: text(), poly: z.array(XY).min(3), area: m2() }).strict();
export const PlanGeometry = z
  .object({
    level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    outline: z.array(XY).min(4), // мм, ось Y вниз, прямые углы
    rooms: z.array(Room).min(1),
    openings: z.array(
      z
        .object({
          type: z.enum(['door', 'doorway', 'slide', 'entry', 'window', 'panoramic', 'balconyDoor']),
          at: XY,
          axis: z.enum(['h', 'v']),
          w: z.number().positive(),
          hinge: z.enum(['start', 'end']).optional(),
          into: z.string().optional(),
        })
        .strict(),
    ),
    outdoor: z.array(z.object({ type: Outdoor.shape.type, poly: z.array(XY).min(3), area: m2(), k: Outdoor.shape.k }).strict()).optional(),
    bearing: z.array(z.tuple([z.number(), z.number(), z.number(), z.number()])).optional(),
    stairs: z.array(z.object({ poly: z.array(XY).min(3), dir: z.enum(['up', 'down']) }).strict()).optional(),
    columns: z.array(z.tuple([z.number(), z.number(), z.number(), z.number()])).optional(),
    furniture: z.array(
      z
        .object({
          sym: z.string(),
          x: z.number(),
          y: z.number(),
          r: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).optional(),
        })
        .strict(),
    ),
    dims: z.array(z.object({ a: XY, b: XY, off: z.number() }).strict()).optional(),
  })
  .strict();
export const PlanFile = z.object({ layoutId: z.string(), levels: z.array(PlanGeometry).min(1) }).strict();
export const Derived = z.record(
  z.string(),
  z
    .object({
      areaNominal: m2(),
      areaLiving: m2(),
      areaKitchen: m2().nullable(),
      rooms: z.array(z.object({ id: z.string(), type: z.enum(ROOM_TYPES), name: text(), area: m2() }).strict()),
    })
    .strict(),
);
export type PlanGeometry = z.infer<typeof PlanGeometry>;
export type PlanFile = z.infer<typeof PlanFile>;
export type Derived = z.infer<typeof Derived>;
export type RoomType = (typeof ROOM_TYPES)[number];

export const GenplanFile = z
  .object({
    zk: ProjectId,
    viewBox: z.tuple([z.literal(0), z.literal(0), z.literal(1000), z.number().positive()]),
    northDeg: z.number(),
    scaleM: z.number().positive(), // м на 100 ед.
    buildings: z.array(
      z
        .object({
          buildingId: id(),
          poly: z.array(XY).min(3),
          label: XY,
          sections: z.array(z.object({ sectionId: id(), poly: z.array(XY).min(3) }).strict()), // первое ребро — фасад T
        })
        .strict(),
    ),
    plots: z.array(z.object({ lotId: id(), poly: z.array(XY).min(3) }).strict()).optional(), // участки ТХ
    roads: z.array(z.array(XY)),
    water: z.array(z.array(XY)).optional(),
    green: z.array(z.array(XY)).optional(),
    entrances: z.array(XY).optional(),
    labels: z.array(z.object({ text: text(), xy: XY }).strict()).optional(),
    // постройки без продажи (флигель с бассейном СЛ): контур и подпись (D138, D141 п. 4)
    structures: z.array(z.object({ text: text(), poly: z.array(XY).min(3) }).strict()).optional(),
  })
  .strict();
export const LocationFile = z
  .object({
    id: z.union([ProjectId, z.literal('portfolio')]),
    viewBox: z.tuple([z.literal(0), z.literal(0), z.literal(1000), z.literal(750)]),
    mkad: z.array(XY),
    highways: z.array(z.object({ name: text(), path: z.array(XY) }).strict()),
    rail: z.array(z.array(XY)).optional(),
    water: z.array(z.array(XY)).optional(),
    forest: z.array(z.array(XY)).optional(),
    pins: z.array(z.object({ id: id(), xy: XY }).strict()), // projectId · salesOfficeId
  })
  .strict();
export type GenplanFile = z.infer<typeof GenplanFile>;
export type LocationFile = z.infer<typeof LocationFile>;

// ── Проекции (§7.3 А2; data → компоненты, сырые Lot/Project компоненты не читают) ──

export interface ZhkRefView {
  id: ProjectId;
  slug: string;
  name: string;
}

/** Опция отделки: другой товар, D11 не нарушает (10 §10.9) */
export interface FinishOption {
  id: FinishId;
  label: string;
  ppmAdd: number;
  total: number;
}

export interface LotView {
  id: string;
  kind: 'apartment' | 'townhouse';
  url: string;
  zhk: ZhkRefView;
  queue: { id: string; n: number; saleState: SaleState };
  /** `azimuthDeg` — азимут фасада T корпуса (Building ?? Project.views), для розы плана `roseAngle()` (10 §10.7) */
  building: { id: string; n: number; name: string; floors: number; kind: 'house' | 'townhouseBlock'; azimuthDeg: number };
  section: number | null; // номер секции; у ТХ — null
  sectionId: string | null; // `tz-k4-s1`; у ТХ — null
  /** Стояк — колонка шахматки (20 §20.11); у ТХ — null */
  pos: number | null;
  number: number;
  floor: number;
  floorTo: number | null;
  floors: number;
  status: 'free' | 'reserved' | 'sold' | 'closed';
  statusDate: string;
  updatedAt: string; // D93
  area: number;
  areaLiving: number;
  areaKitchen: number | null;
  plotArea: number | null;
  ppm: number;
  price: number;
  priceOld: number | null;
  priceExVat: number;
  vatRate: number;
  areaBasis: 'project' | 'actual';
  /** «1-комнатная (евро-2) · 43,8 м²» (D21) */
  title: string;
  /** «1-комн. (евро-2) · 43,8 м²» — карточка `row` */
  titleShort: string;
  rooms: number;
  bedrooms: number;
  roomsLegal: number | null;
  euro: boolean;
  studio: boolean;
  levels: 1 | 2 | 3;
  format: Format;
  kLayout: KLayout;
  features: Feature[];
  outdoor: OutdoorRow[];
  bathrooms: number;
  ceiling: number;
  finish: FinishId;
  finishOptions: FinishOption[];
  /** 20 §20.4: опции отделки строкой и суммой */
  upgrades: { label: string; total: number }[];
  plan: {
    floorPlanId: string;
    slug: string;
    layoutId: string;
    url: string;
    mirrored: boolean;
    rotationDeg: number;
    svg: string;
    png: string;
  };
  /** Экспликация лота: Σ комнат + Σ outdoor[].part = area точно (D90 п. 2); без геометрии plans — null */
  explication: { name: string; area: number }[] | null;
  views: ViewId[];
  orientation: Rumb[];
  view: ViewPassport & { asOf: string };
  promo: { slug: string; chip: string; end: string } | null;
  readyQuarter: string;
  keysByDdu: string | null;
  hasPage: boolean;
  inSale: boolean;
}

export interface ZhkView {
  id: ProjectId;
  slug: string;
  name: string;
  url: string;
  class: Project['class'];
  formats: Project['formats'];
  /** Основной формат: подписи ZhkCard и шахматка */
  format: 'midrise' | 'club';
  saleState: SaleState;
  locality: string;
  address: string;
  highway: string;
  km: number;
  /** `method` — источник «Времени в пути» (20 §20.3 B06): «Яндекс Карты, вт–чт, медиана 4 недель…»; `asOf` — дата оценки (70 §70.7) */
  minsToMkad: { am: number; pm: number; method: string; asOf: string };
  usp: string[];
  finish: FinishId;
  /** Отделка опцией (FAQ «Какая отделка», B04): id по порядку `Project.finish.upgrades` */
  finishUpgrades: FinishId[];
  ceiling: [number, number];
  /** Очереди на сайте (без concept, D82) */
  queues: string[];
  conceptQueues: string[];
  readyQuarter: string | null; // ближайший ввод строящейся очереди
  keysQuarter: string | null; // ближайшие ключи по ДДУ
  /** presale — ближайший старт очереди; sale — старт очереди в последние 30 дней (бейдж 30 §30.10); иначе null */
  salesStart: string | null;
  counts: { units: number; townhouses: number; free: number; reserved: number; freeTownhouses: number };
  priceFrom: number | null; // минимум свободных; presale — цена со старта
  priceTo: number | null;
  ppmFrom: number | null;
  area: [number, number];
  office: { kind: 'office' | 'pavilion' | 'showroom'; id: string };
  gates: { chess: boolean; hod: boolean };
  seo: Project['seo'];
  developerName: string;
  /** «Класс в цифрах» (01 §5.4) — токены `zhk.spec.*` у content; без ₽ (D105) */
  classSpec: Project['classSpec'];
  /** Тариф управляющей компании, ₽/м² в месяц: [от, до] — токен `zhk.uk` */
  ukTariff: [number, number];
}

export interface PlanView {
  id: string; // FloorPlan.id `{zhk}-{slug}`
  slug: string;
  url: string;
  zhk: ZhkRefView;
  layoutId: string;
  title: string;
  titleShort: string;
  areaNominal: number;
  rooms: number;
  bedrooms: number;
  roomsLegal: number | null;
  euro: boolean;
  studio: boolean;
  levels: 1 | 2 | 3;
  format: Format;
  kLayout: KLayout;
  features: Feature[];
  outdoor: OutdoorRow[];
  bathrooms: number;
  state: 'sale' | 'presale' | 'soldout';
  /** «от» — минимум свободных; presale — цена со старта продаж */
  priceFrom: number | null;
  priceTo: number | null;
  freeCount: number;
  lotsCount: number;
  /** Этажи «{a}–{b}» по тем же лотам, что и цена (soldout — по всем) */
  floors: [number, number] | null;
  /** Площади лотов планировки (фактические, не номинал) */
  area: [number, number];
  /** Очереди с лотами планировки (Dz `data-queues`), без concept */
  queues: string[];
  /** Корпуса со свободными лотами — ссылки на шахматки (20 §20.9 блок 2) */
  buildings: { id: string; n: number }[];
  /** presale: старт продаж (D83) */
  salesStart: string | null;
  /** Экспликация номинала из геометрии (D90); без геометрии plans — null */
  explication: { name: string; area: number }[] | null;
  svg: string;
  png: string;
}

/** Корпус или блок ТХ: «О корпусе» T09, строки T10 (20 §20.11–20.12, 50 §50.13) */
export interface BuildingView {
  id: string;
  n: number;
  name: string; // «Корпус 4», «Блок Т2»
  kind: 'house' | 'townhouseBlock';
  zhk: ZhkRefView;
  queue: { id: string; n: number; saleState: SaleState };
  state: BuildState;
  floors: number;
  ceiling: number;
  sections: { id: string; n: number; total: number; free: number }[];
  /** Квартиры и ТХ корпуса по статусам (concept — нули, D82) */
  counts: { total: number; free: number; reserved: number; sold: number; closed: number };
  priceFrom: number | null;
  priceTo: number | null;
  readyQuarter: string;
  keysByDdu: string | null;
  /** built: дата разрешения на ввод */
  builtDate: string | null;
  finish: FinishId;
  /** Шахматка корпуса, если опубликована (D44): корпус 1 — `shahmatka/`, n ≥ 2 — `shahmatka/k{n}/` */
  chess: string | null;
  /** Файл генплана с подсветкой: корпус — `/plans/genplan-{zhk}-k{n}.svg`, блок ТХ — `…-t{n}.svg` (D141 п. 4); есть ли
   *  файл — `hasGenplanFile()` plans */
  genplanFile: string | null;
}

/** Коммерческое помещение T25 (D24): цена с НДС, характеристики */
export interface PremisesView {
  id: string;
  zhk: ZhkRefView;
  queue: { id: string; n: number; saleState: SaleState };
  building: { id: string; n: number; name: string };
  number: number;
  floor: number;
  status: LotStatus;
  area: number;
  price: number; // с НДС
  priceExVat: number;
  vatRate: number;
  ppm: number;
  ceiling: number;
  entrance: 'street' | 'street+yard';
  wetPoint: boolean;
  hood: boolean;
  powerKw: number;
  glazingM: number;
  purposes: string[];
  inSale: boolean;
}

/** Месяц хода строительства T11, T24 (10 §10.21): проценты и стадии — только отсюда (D47) */
export interface ConstructionView {
  id: string; // `tz-2026-10` после сдвига
  zhk: ZhkRefView;
  date: string;
  month: string; // `2026-10`
  text: string;
  progress: { building: { id: string; n: number; name: string }; stage: Stage; pct: number; floorsDone: number | null }[];
  media: string[];
}

/** Строка таблицы полей образца: первая страница PDF и HTML-сводка T14 (`brief` — 3–5 строк сводки) */
export interface DocRow {
  k: string;
  v: string;
  brief?: true;
}

/** Документ-образец (T14, `/dokumenty/`, блок 8 лота; 70 §70.14): строка DocCard, сводка и файл — одна правда с PDF */
export interface DocView {
  id: string;
  type: DocumentItem['type'];
  /** null — документ компании */
  zhk: ZhkRefView | null;
  phaseIds: string[];
  /** Токены легенды раскрыты: «Отчёт застройщика за III кв. 2026» */
  title: string;
  number: string;
  date: string;
  issuer: string;
  /** «Разрешение на строительство № 50-00-000001-2024 от 18.03.2024» (70 §70.14) */
  line: string;
  /** HTML-сводка 3–5 строк = строки `brief` первой страницы PDF */
  summary: DocRow[];
  rows: DocRow[];
  file: string;
  pages: number;
  /** «84 КБ» — из манифеста make-pdf; без prebuild (astro dev) — null */
  size: string | null;
  bytes: number | null;
  eisgsUrl: string;
  demo: true;
}

export interface QueueLegal {
  id: string;
  projectId: ProjectId;
  n: number;
  saleState: Exclude<SaleState, 'concept'>;
  developerName: string;
  commercialName: string;
  rns: { number: string; date: string } | null;
  declaration: { date: string; url: string } | null;
  zos: { date: string } | null;
  land: { kind: 'own' | 'lease'; date: string } | null;
  readyQuarter: string;
  keysByDdu?: string;
  rve?: { number: string; date: string };
  contract: 'ddu' | 'dkp';
  escrowBank: { name: string; license: string } | null;
  /** Аккредитация дома банком-кредитором (T18, 20 §20.15): имя — из `mortgage-programs.json`; у dkp — [] */
  accreditation: { bankId: string; name: string; date: string }[];
}

/** «Факты о ЖК» (50 §50.13, D82): только очереди не concept */
export interface ZhkFacts {
  buildings: number;
  floors: [number, number];
  units: number;
  townhouses: number;
  penthouses: number;
  roofHouses: number;
  cityVillas: number;
  free: number;
  priceFrom: number | null;
  ppmFrom: number | null;
  area: [number, number];
  ceiling: [number, number];
  kmFromMkad: number;
  /** `asOf` — дата оценки: «оценка по Яндекс Картам на {date:text}» (70 §70.7) */
  minsToMkad: { am: number; pm: number; asOf: string };
  readyQuarter: string | null;
  builtDates: string[];
}

/** Факты компании (D100): только отсюда, литералов в шаблонах нет */
export interface CompanyFacts {
  deliveredM2: number;
  deliveredM2Floor: number; // вниз до 5 000: «более 100 000 м²»
  keys: { onTime: number; total: number };
  handedOver: number;
  buildingM2: number;
  buildingM2Floor: number; // «≈ 95 000 м²»
  buildingUnits: number;
  floorsMax: number;
  /** «Потолки — от {facts.ceilingsMin} м» (70 §70.14.2): минимум по квартирам и ТХ на сайте */
  ceilingsMin: number;
  landHa: number;
  team: number;
  founded: number;
  earlyUnits: number;
  earlyM2: number;
}

export interface LotStats {
  count: number;
  min: number | null;
  max: number | null;
  minPpm: number | null;
  maxPpm: number | null;
  Smin: number | null;
  Smax: number | null;
  plans: number;
  asOf: string;
}

// ── Клиентский JSON v3 (D18, 10 §10.14): строка — индексы в словари ──

export type ClientZk = [id: ProjectId, slug: string, finOptions: number[], name: string];
export type ClientBuilding = [
  id: string,
  zk: number,
  n: number,
  readyQuarter: string,
  saleState: 'sale' | 'built',
  kind: 'k' | 't',
  floors: number,
  keysByDdu: string | null,
];
export type ClientFloorPlan = [
  id: string,
  layoutId: string,
  rooms: number,
  euro: 0 | 1,
  bedrooms: number,
  levels: number,
  roomsLegal: number,
];
export type ClientPromo = [id: string, chip: string, end: string];
export const CLIENT_COLS = [
  'b',
  'n',
  'f',
  'fp',
  'm',
  'a10',
  'price',
  'po',
  'st',
  'fin',
  'vw',
  'vs',
  'hz',
  'sec',
  'sun',
  'ft',
  'pm',
  'pl',
] as const;
export type ClientRow = number[];
export interface ClientCatalog {
  v: 3;
  asOf: string;
  fam: number;
  dict: {
    zk: ClientZk[];
    b: ClientBuilding[];
    fp: ClientFloorPlan[];
    fin: typeof FINISH_IDS;
    vw: typeof VIEW_IDS;
    ft: typeof FEATURES;
    pm: ClientPromo[];
  };
  cols: typeof CLIENT_COLS;
  rows: ClientRow[];
}
