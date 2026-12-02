// Чистые функции каталога без данных и zod (10 §10.11–10.12, D18, D21, D66): статусы очередей и лотов, паспорт вида,
// viewLine(), названия лота и слоты карточки lotSlots(). Модуль безопасен для клиента: его читают генератор (Node),
// load.ts, страницы и острова catalog (`lib/catalog/view.ts` реэкспортирует lotSlots — одна функция для SSR и клиента).
import { NBSP, area as fmtArea, dateShort, dayMonth, formatNumber, km, ppmText, quarterText, rub } from '../format.ts';
import type {
  Band,
  BuildState,
  ClientCatalog,
  Format,
  LotView,
  Nature,
  SaleState,
  Stage,
  ViewId,
  ViewPassport,
  ZhkId,
} from '../../types/catalog.ts';

// ── Словари (порядок = биты клиентского JSON, 10 §10.2, §10.14) — без zod: types/catalog.ts реэкспортирует, клиент
//    (выдача catalog, движки) импортирует отсюда ([client-deps]) ──

export const PROJECT_IDS = ['sg', 'sl', 'tz', 'oy', 'vl'] as const satisfies readonly ZhkId[];
export const VIEW_IDS = ['water', 'valley', 'forest', 'ravine', 'park', 'meadow', 'yard', 'street'] as const;
export const NATURE_IDS = ['water', 'valley', 'forest', 'ravine', 'park', 'meadow'] as const;
export const FEATURES = [
  'terrace',
  'garden',
  'twoLevel',
  'penthouse',
  'fireplace',
  'masterBedroom',
  'walkInCloset',
  'laundry',
  'twoBaths',
  'guestWc',
  'study',
  'cornerGlazing',
  'windowsTwoSides',
  'highCeiling',
  'kitchenSeparate',
  'privateEntrance',
  'storageIncluded',
] as const;
export const FINISH_IDS = ['none', 'prefinish', 'final', 'design'] as const;
export const SIDES = ['T', 'R', 'B', 'L'] as const;
export const BANDS = ['low', 'mid', 'high', 'roof'] as const;
export const RUMBS = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'] as const;
export const K_LAYOUTS = [
  'std',
  'corner',
  'through',
  'garden',
  'terrace',
  'ph',
  'ph2',
  'villa',
  'roof',
  'roofCorner',
  'th',
  'thEnd',
] as const;
export const LOT_STATUSES = ['free', 'reserved', 'sold', 'closed'] as const;
export const SALE_STATES = ['concept', 'presale', 'sale', 'built'] as const satisfies readonly SaleState[];
export const BUILD_STATES = ['unfinished', 'constructed', 'commissioned'] as const;
export const FORMATS = ['flat', 'penthouse', 'roofHouse', 'cityVilla', 'townhouse'] as const;
export const STAGES = ['pit', 'frame', 'roof', 'facade', 'engineering', 'finishing', 'landscaping'] as const;

// ── Статусы очередей и публикация (10 §10.11) ──

export interface DeclarationDates {
  rns: { date: string };
  declaration: { date: string };
  zos: { date: string };
  land: { date: string };
}
export interface PhaseLike {
  state: BuildState;
  salesStart?: string;
}

/** Этап стройки строчными (T11 «корпус · этап · %», отчёт застройщика в PDF, 10 §10.21) */
export const STAGE_TEXT: Readonly<Record<Stage, string>> = {
  pit: 'котлован',
  frame: 'каркас',
  roof: 'кровля',
  facade: 'фасад',
  engineering: 'инженерные системы',
  finishing: 'отделка',
  landscaping: 'благоустройство',
};

/** Продажи открыты: декларация есть и даты РНС, декларации, ЗОС, земли ≤ asOf */
export function salesOpen(decl: DeclarationDates | undefined, asOf: string): boolean {
  return !!decl && [decl.rns.date, decl.declaration.date, decl.zos.date, decl.land.date].every((d) => d <= asOf);
}

/** commissioned → built; продажи не открыты → concept; до старта → presale; иначе sale */
export function saleState(phase: PhaseLike, decl: DeclarationDates | undefined, asOf: string): SaleState {
  if (phase.state === 'commissioned') return 'built';
  if (!salesOpen(decl, asOf)) return 'concept';
  if (!phase.salesStart || asOf < phase.salesStart) return 'presale';
  return 'sale';
}

const BEST: readonly SaleState[] = ['sale', 'presale', 'built', 'concept'];
/** Статус ЖК — лучший из очередей: sale → presale → built → concept (D8: ВЛ = presale) */
export function projectSaleState(states: readonly SaleState[]): SaleState {
  const s = BEST.find((b) => states.includes(b));
  if (!s) throw new Error('projectSaleState: у ЖК нет очередей');
  return s;
}

export const isPublicState = (s: SaleState): s is 'sale' | 'built' => s === 'sale' || s === 'built';
/** Страница лота: free/reserved в sale/built, не коммерция — 670 (D6) */
export const hasPage = (l: { kind: string; status: string }, s: SaleState) =>
  l.kind !== 'commercial' && (l.status === 'free' || l.status === 'reserved') && isPublicState(s);
/** В продаже: free в sale/built — 627 */
export const inSale = (l: { status: string }, s: SaleState) => l.status === 'free' && isPublicState(s);

export type FeedBuildingState = 'unfinished' | 'built' | 'hand-over';
/**
 * YRL building-state (50 §50.10, 02 §11, D137 п. 7) — одна функция для фида и feeds-assert: commissioned (есть РВЭ) →
 * hand-over; constructed → built; иначе unfinished — и при прошедшем квартале ввода: «сдан» без РВЭ — недостоверно
 */
export function feedBuildingState(s: BuildState): FeedBuildingState {
  if (s === 'commissioned') return 'hand-over';
  return s === 'constructed' ? 'built' : 'unfinished';
}

/** Даты оффера YRL: ISO с +03:00 */
export interface YrlDates {
  creation: string;
  lastUpdate: string;
  generation: string;
}
const msk = (iso: string, time: string) => `${iso.slice(0, 10)}T${time}+03:00`;
/** Дата фида YRL и YML — эпоха 00:05 МСК (50 §50.10) */
export const feedStamp = (asOf: string) => msk(asOf, '00:05:00');
/**
 * Даты оффера YRL — одна формула для фида и feeds-assert (как feedBuildingState). D93: `creation` = max(salesStart,
 * первая дата URL в lock), `lastUpdate` = updatedAt. Буквально D93 противоречив, когда lock записан на эпоху (DoD
 * §6.9): создание (эпоха 10:00) позже и обновления, и даты фида (эпоха 00:05). Поэтому (поправка D93 — у ядра):
 * обновление не раньше создания, а дата дня эпохи — время фида 00:05. Так `creation ≤ lastUpdate ≤ generation` всегда.
 */
export function yrlDates(o: { asOf: string; statusDate: string; updatedAt: string; salesStart?: string; firstSeen?: string }): YrlDates {
  const generation = feedStamp(o.asOf);
  const stamp = (d: string) => (d >= o.asOf ? generation : msk(d, '10:00:00'));
  const created =
    [o.salesStart, o.firstSeen]
      .filter((d): d is string => !!d)
      .sort()
      .at(-1) ?? o.statusDate;
  const updated = o.updatedAt > created ? o.updatedAt : created;
  return { creation: stamp(created), lastUpdate: stamp(updated), generation };
}

/**
 * YML «Этажи» строки-планировки (50 §50.10 «{a}–{b}», D140 п. 2) — одна функция для фида и feeds-assert: от нижнего
 * этажа свободных лотов до `этаж + уровни − 1` верхнего (ТХ в 3 уровня — «1–3», двухуровневый пентхаус на 8-м — «…–9»);
 * один этаж — «7». Уровней нет или 0 — один этаж. Лотов нет — пустая строка (строки без свободных в фиде нет).
 */
export function floorsRange(lots: readonly { floor: number; levels?: number }[]): string {
  if (!lots.length) return '';
  const lo = Math.min(...lots.map((u) => u.floor));
  const hi = Math.max(...lots.map((u) => u.floor + Math.max(1, u.levels ?? 1) - 1));
  return lo === hi ? `${lo}` : `${lo}–${hi}`;
}

// ── Паспорт вида (10 §10.12, D48, D66) ──

export const NATURE: ReadonlySet<ViewId> = new Set<ViewId>(['water', 'valley', 'forest', 'ravine', 'park', 'meadow']);
export const isNature = (v: ViewId): v is Nature => NATURE.has(v);

/** Полосы корпуса: n ≤ 6 — low · high; n ≥ 7 — low · mid · high */
export const bandsOf = (floors: number): Band[] => (floors >= 7 ? ['low', 'mid', 'high'] : ['low', 'high']);

/** Полоса этажа: n ≤ 6 — low 1…⌊n/2⌋; n ≥ 7 — low 1…⌊n/3⌋, high — верхние ⌊n/3⌋, mid — между; ДнК и ПХ — roof */
export function bandOf(floor: number, floors: number, roof = false): Band {
  if (roof) return 'roof';
  if (floors <= 6) return floor <= Math.floor(floors / 2) ? 'low' : 'high';
  const t = Math.floor(floors / 3);
  if (floor <= t) return 'low';
  return floor > floors - t ? 'high' : 'mid';
}

/**
 * Дальность по полосе: значения ЖК по порядку low, [mid,] high, [roof] (mid — в ЖК есть корпуса n ≥ 7,
 * roof — есть ДнК); нет roof → high
 */
export function horizonOf(list: readonly number[], band: Band, o: { hasMid: boolean; hasRoof: boolean }): number {
  const names: Band[] = ['low', ...(o.hasMid ? (['mid'] as const) : []), 'high', ...(o.hasRoof ? (['roof'] as const) : [])];
  const at = (b: Band) => (names.includes(b) ? list[names.indexOf(b)] : undefined);
  const v = at(band) ?? (band === 'roof' ? at('high') : undefined);
  if (v === undefined) throw new Error(`horizonOf: нет значения полосы ${band} в [${list.join(', ')}]`);
  return v;
}

/** Открытый сектор: природа — sectorDeg[0] + Δ·i/(полос − 1), roof = max, шаг 5°; двор 45; улица 70 */
export function sectorOf(side: ViewId, band: Band, floors: number, sectorDeg: readonly [number, number]): number {
  if (side === 'yard') return 45;
  if (side === 'street') return 70;
  const bands = bandsOf(floors);
  const i = band === 'roof' ? bands.length - 1 : bands.indexOf(band);
  const [a, b] = sectorDeg;
  return Math.round((a + ((b - a) * i) / (bands.length - 1)) / 5) * 5;
}

/** 21 марта, солнце выше 5° — азимуты 97…263°, 15,4 °/ч */
const SUN: readonly [number, number] = [97, 263];
const DEG_PER_HOUR = 15.4;
const SHADE: Readonly<Record<Band, number>> = { low: 1.5, mid: 0.5, high: 0, roof: 0 };

/** Часы солнца в марте: окно азимута A видит [A − 90°, A + 90°]; объединение ∩ дуги солнца / 15,4; тень нижних полос */
export function sunHours(azimuths: readonly number[], band: Band): number {
  const arcs: [number, number][] = [];
  for (const a of azimuths) {
    const from = (((a - 90) % 360) + 360) % 360;
    const to = from + 180;
    if (to <= 360) arcs.push([from, to]);
    else arcs.push([from, 360], [0, to - 360]);
  }
  const cut = arcs
    .map(([x, y]): [number, number] => [Math.max(x, SUN[0]), Math.min(y, SUN[1])])
    .filter(([x, y]) => y > x)
    .sort((p, q) => p[0] - q[0]);
  let total = 0;
  let end = -Infinity;
  for (const [x, y] of cut) {
    const s = Math.max(x, end);
    if (y > s) total += y - s;
    end = Math.max(end, y);
  }
  return Math.max(0, Math.round((total / DEG_PER_HOUR - SHADE[band]) * 10) / 10);
}

/** Строка при horizonKm < 1: природа — near[side] с метрами; двор, улица — свои; иначе null */
export function noteOf(side: ViewId, horizonKm: number, near: Partial<Record<ViewId, string>>): string | null {
  if (horizonKm >= 1) return null;
  if (side === 'yard') return 'Окна во двор';
  if (side === 'street') return 'Окна на улицу';
  const t = near[side];
  if (!t) throw new Error(`noteOf: нет near.${side} при horizonKm ${horizonKm}`);
  return t.replace('{m}', String(Math.round(horizonKm * 1000)));
}

// ── Позиция планировки на этаже (10 §10.5 п. 2) ──

const ROT: Readonly<Record<string, string>> = { T: 'R', R: 'B', B: 'L', L: 'T' };
const MIR: Readonly<Record<string, string>> = { L: 'R', R: 'L' };
const sorted = (s: string) => [...s].sort().join('');
/**
 * Зеркало и поворот планировки с окнами `win`, чтобы окна легли на фасады `at`: первая пара (зеркало L↔R, поворот
 * по часовой) из (нет, 0) · (да, 0) · (нет, 180) · (да, 180) · (нет, 90) · (да, 90) · (нет, 270) · (да, 270); нет — null
 */
export function placement(win: string, at: string): { mirrored: boolean; rotationDeg: 0 | 90 | 180 | 270 } | null {
  const want = sorted(at);
  const tries = [
    [false, 0],
    [true, 0],
    [false, 180],
    [true, 180],
    [false, 90],
    [true, 90],
    [false, 270],
    [true, 270],
  ] as const;
  for (const [mirrored, rotationDeg] of tries) {
    let s = [...win].map((c) => (mirrored ? (MIR[c] ?? c) : c));
    for (let k = 0; k < rotationDeg / 90; k++) s = s.map((c) => ROT[c] ?? c);
    if (sorted(s.join('')) === want) return { mirrored, rotationDeg };
  }
  return null;
}

/** Азимут фасада по букве: T — азимут корпуса, R + 90°, B + 180°, L + 270° */
export const SIDE_OFFSET: Readonly<Record<string, number>> = { T: 0, R: 90, B: 180, L: 270 };
const RUMB = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'] as const;
export const rumb = (az: number) => RUMB[Math.round((((az % 360) + 360) % 360) / 45) % 8] ?? 'С';

// ── Строка вида (D66) ──

const ON: Readonly<Record<Nature, string>> = {
  forest: 'лес',
  park: 'парк',
  water: 'воду',
  ravine: 'овраг',
  meadow: 'луг',
  valley: 'долину',
};
export type ViewLineKind = 'km' | Nature | 'sun';
type ViewLineInput = Pick<ViewPassport, 'side' | 'horizonKm' | 'sunHoursMarch'>;

/** Ветка строки вида — для иконки HorizonMeter (30 §30.11) */
export function viewLineKind(v: ViewLineInput): ViewLineKind {
  if (v.horizonKm >= 2) return 'km';
  return isNature(v.side) ? v.side : 'sun';
}

/**
 * Строка HorizonMeter line, карточек, мета и фидов — D66: «Вид на 3 км» · «Окна на лес» · «{h} ч солнца в марте»;
 * D134 п. 12: < 0,5 ч — «Без прямого солнца в марте», 0,5 ч и до 1 ч — «Меньше 1 ч солнца в марте» (ветка и иконка те же)
 */
export function viewLine(v: ViewLineInput): string {
  const k = viewLineKind(v);
  if (k === 'km') return `Вид на ${km(v.horizonKm)}`;
  if (k === 'sun') {
    if (v.sunHoursMarch < 0.5) return 'Без прямого солнца в марте';
    if (v.sunHoursMarch < 1) return `Меньше 1${NBSP}ч солнца в марте`;
    return `${formatNumber(v.sunHoursMarch)}${NBSP}ч солнца в марте`;
  }
  return `Окна на ${ON[k]}`;
}

// ── Название лота и планировки (D21) ──

export interface UnitNameInput {
  studio: boolean;
  euro: boolean;
  rooms: number;
  roomsLegal: number | null;
  format: Format;
}
/** «1-комнатная (евро-2)», «4-комнатная», «Студия», «Пентхаус» — всё публичное по roomsLegal (D21) */
export function unitName(u: UnitNameInput, short = false): string {
  const special = { penthouse: 'Пентхаус', roofHouse: 'Дом на крыше', cityVilla: 'Сити-вилла', townhouse: 'Таунхаус' } as const;
  if (u.format !== 'flat') return special[u.format];
  if (u.studio || u.roomsLegal === null) return 'Студия';
  const base = `${u.roomsLegal}-${short ? 'комн.' : 'комнатная'}`;
  return u.euro ? `${base} (евро-${u.rooms})` : base;
}
/** «1-комнатная (евро-2) · 43,8 м²» — обычные дефисы (meta, JSON-LD); вёрстке — typo() */
export const unitTitle = (u: UnitNameInput, area: number, short = false) => `${unitName(u, short)} · ${fmtArea(area).replace(NBSP, ' ')}`;

/** Набор для вёрстки: неразрывный дефис в составных словах и перед м² (то же даёт типограф core) */
const NBHY = '‑';
export const typo = (s: string) => s.replace(/(\d|евро|комн)-(?=[а-яё\d])/gu, `$1${NBHY}`).replace(/ (м²|₽)/gu, `${NBSP}$1`);

/** Формат по префиксу слага планировки (D20) */
export function formatOfSlug(slug: string): Format {
  if (slug.startsWith('penthaus')) return 'penthouse';
  if (slug.startsWith('dom-na-kryshe')) return 'roofHouse';
  if (slug.startsWith('siti-villa')) return 'cityVilla';
  if (slug.startsWith('taunhaus')) return 'townhouse';
  return 'flat';
}

/** Слаг планировки D20: `{префикс}-{round(areaNominal)}m`; коллизии в ЖК — суффикс `-2` (разрешает load) */
export function planSlug(u: UnitNameInput & { areaNominal: number }): string {
  const prefix = {
    penthouse: 'penthaus',
    roofHouse: 'dom-na-kryshe',
    cityVilla: 'siti-villa',
    townhouse: 'taunhaus',
    flat: u.studio ? 'studiya' : `${u.rooms}${u.euro ? 'e' : 'k'}`,
  }[u.format];
  return `${prefix}-${Math.round(u.areaNominal)}m`;
}

// ── Слоты карточки LotCard (D18, 30 §30.9.2): SSR и клиент — одна функция ──

/** Минимум полей для слотов: SSR берёт из LotView, клиент — из строки catalog.<hash>.json */
export interface SlotLot {
  kind: 'apartment' | 'townhouse';
  zhk: { slug: string; name: string };
  korpus: number;
  floors: number;
  number: number;
  floor: number;
  floorTo: number | null;
  levels: number;
  area: number;
  plotArea: number | null;
  price: number;
  priceOld: number | null;
  status: 'free' | 'reserved';
  saleState: 'sale' | 'built';
  keysByDdu: string | null;
  studio: boolean;
  euro: boolean;
  rooms: number;
  roomsLegal: number | null;
  format: Format;
  planFile: string; // `{zhk}-{slug}{-m}`
  view: ViewLineInput;
  finishOption: boolean;
  promo: { slug: string; chip: string; end: string } | null;
}

export interface LotSlots {
  href: string;
  title: string;
  titleShort: string;
  price: string;
  priceOld: string;
  ppm: string;
  place: string;
  placeShort: string;
  placeRow: string;
  view: string;
  viewKind: ViewLineKind;
  keys: string;
  status: string;
  finish: string;
  promo: string;
  promoHref: string;
  promoEnd: string;
  plan: string;
}

/** Участок в сотках с шагом 0,1: 158 м² → «1,6» */
const sotki = (m2: number) => formatNumber(Math.round(m2 / 10) / 10);

/**
 * Пути лота T08/T08t и акции T20 — буква `lotPath()` и `url.offer()` из routes.ts (равенство по всем лотам и акциям —
 * status.test). Без импорта routes: модуль идёт в клиентские чанки выдачи, избранного и квиза, а импорт оставлял в них
 * побочную ссылку на чанк routes — граф движка lot-filter 18,01 КБ > 18 (ревью сайта r1, бюджет [island])
 */
const lotHref = (l: Pick<SlotLot, 'kind' | 'zhk' | 'korpus' | 'number'>) =>
  l.kind === 'townhouse'
    ? `/zhk/${l.zhk.slug}/taunhaus/t${l.korpus}-${l.number}/`
    : `/zhk/${l.zhk.slug}/kvartira/k${l.korpus}-${l.number}/`;
const offerHref = (slug: string) => `/akcii/${slug}/`;

/** Тексты слотов `data-slot` (рендер — клон <template> + textContent) */
export function lotSlots(l: SlotLot): LotSlots {
  const th = l.kind === 'townhouse';
  const u: UnitNameInput = l;
  const floors = th
    ? `${l.levels} уровня · участок ${sotki(l.plotArea ?? 0)}${NBSP}сот.` // у ТХ 2–3 уровня
    : `эт.${NBSP}${l.floor}${l.floorTo ? `–${l.floorTo}` : ''}/${l.floors}`;
  const korpus = `${th ? 'блок' : 'корп.'}${NBSP}${l.korpus}`;
  return {
    href: lotHref(l),
    title: typo(unitTitle(u, l.area)),
    titleShort: typo(unitTitle(u, l.area, true)),
    price: rub(l.price),
    priceOld: l.priceOld ? rub(l.priceOld) : '',
    ppm: ppmText(Math.round(l.price / l.area / 100) * 100),
    place: `${l.zhk.name} · ${korpus} · ${floors}`,
    placeShort: `${korpus} · ${floors}`,
    placeRow: `${l.zhk.name} · ${floors}`,
    view: viewLine(l.view),
    viewKind: viewLineKind(l.view),
    keys: l.saleState === 'built' ? 'Дом сдан' : l.keysByDdu ? `Ключи — ${quarterText(l.keysByDdu)}` : '',
    status: l.status === 'reserved' ? 'Бронь' : '',
    finish: l.finishOption ? 'Отделка — опция' : '',
    promo: l.promo ? l.promo.chip : '',
    promoHref: l.promo ? offerHref(l.promo.slug) : '',
    promoEnd: l.promo ? l.promo.end : '',
    plan: `/plans/${l.planFile}.svg`,
  };
}

/** Чип акции (70 §70.6.2): `{end:date}` и `{start:date}` — формат `date` 70 §70.0, «01.03.2027» */
export const promoChip = (chip: string, p: { start: string; end: string }) =>
  chip.replace('{end:date}', dateShort(p.end)).replace('{start:date}', dateShort(p.start));

/** Пара чипа для предохранителя дат (D83): до старта и со старта; `start` — ключ `data-before`/`data-after` */
export interface PromoChips {
  /** «−3 % · с 14.11.2026» — до старта акции */
  before: string;
  /** «−3 % · до 15.12.2026» — со старта */
  after: string;
  start: string;
  end: string;
}
/**
 * Обе формы чипа (70 §70.6.2, §70.6.4 п. 2): до старта «до {end:date}» → «с {start:date}». В SSR — обе, с
 * `data-before`/`data-after` = `start`; L0 показывает нужную. Без «до {end:date}» в шаблоне — ошибка данных
 */
export function promoChips(o: { id: string; chip: string; start: string; end: string }): PromoChips {
  if (!o.chip.includes('до {end:date}')) throw new Error(`promoChips: в чипе ${o.id} нет «до {end:date}»`);
  return {
    before: promoChip(o.chip.replace('до {end:date}', 'с {start:date}'), o),
    after: promoChip(o.chip, o),
    start: o.start,
    end: o.end,
  };
}

/** SSR: слоты из проекции */
export function slotLotOf(v: LotView): SlotLot {
  if (v.status !== 'free' && v.status !== 'reserved') throw new Error(`lotSlots: у лота ${v.id} нет страницы`);
  if (v.queue.saleState !== 'sale' && v.queue.saleState !== 'built') throw new Error(`lotSlots: ${v.id} не в продаже`);
  return {
    kind: v.kind,
    zhk: { slug: v.zhk.slug, name: v.zhk.name },
    korpus: v.building.n,
    floors: v.floors,
    number: v.number,
    floor: v.floor,
    floorTo: v.floorTo,
    levels: v.levels,
    area: v.area,
    plotArea: v.plotArea,
    price: v.price,
    priceOld: v.priceOld,
    status: v.status,
    saleState: v.queue.saleState,
    keysByDdu: v.keysByDdu,
    studio: v.studio,
    euro: v.euro,
    rooms: v.rooms,
    roomsLegal: v.roomsLegal,
    format: v.format,
    planFile: `${v.zhk.id}-${v.plan.slug}${v.plan.mirrored ? '-m' : ''}`,
    view: { side: v.view.side, horizonKm: v.view.horizonKm, sunHoursMarch: v.view.sunHoursMarch },
    finishOption: v.finishOptions.length > 0,
    promo: v.promo,
  };
}

/** Клиент: строка catalog.<hash>.json v3 → SlotLot (10 §10.14) */
export function slotLotOfRow(c: ClientCatalog, i: number): SlotLot {
  const r = c.rows[i];
  if (!r) throw new Error(`catalog.json: нет строки ${i}`);
  const col = (name: (typeof c.cols)[number]) => r[c.cols.indexOf(name)] ?? 0;
  const b = c.dict.b[col('b')];
  const fp = c.dict.fp[col('fp')];
  if (!b || !fp) throw new Error(`catalog.json: строка ${i} без словаря`);
  const zk = c.dict.zk[b[1]];
  if (!zk) throw new Error(`catalog.json: строка ${i} без ЖК`);
  const pmBits = col('pm');
  const pmIndex = pmBits ? Math.log2(pmBits & -pmBits) : -1;
  const pm = pmIndex >= 0 ? c.dict.pm[pmIndex] : undefined;
  const slug = fp[0].slice(zk[0].length + 1);
  const levels = fp[5];
  const floor = col('f');
  const kind = b[5] === 't' ? 'townhouse' : 'apartment';
  const side = c.dict.vw[col('vs')];
  if (!side) throw new Error(`catalog.json: строка ${i} без стороны вида`);
  return {
    kind,
    zhk: { slug: zk[1], name: zk[3] },
    korpus: b[2],
    floors: b[6],
    number: col('n'),
    floor,
    floorTo: levels > 1 ? floor + levels - 1 : null,
    levels,
    area: col('a10') / 10,
    plotArea: col('pl') || null,
    price: col('price'),
    priceOld: col('po') || null,
    status: col('st') === 1 ? 'reserved' : 'free',
    saleState: b[4],
    keysByDdu: b[7],
    studio: fp[6] === 0,
    euro: fp[3] === 1,
    rooms: fp[2],
    roomsLegal: fp[6] === 0 ? null : fp[6],
    format: formatOfSlug(slug),
    planFile: `${fp[0]}${col('m') ? '-m' : ''}`,
    view: { side, horizonKm: col('hz') / 10, sunHoursMarch: col('sun') / 10 },
    finishOption: zk[2].length > 0,
    promo: pm ? { slug: pm[0], chip: pm[1], end: pm[2] } : null,
  };
}

// ── Бейджи (30 §30.10, 30 §30.7.4): ≤ 2; <Badge> только рисует ──

export type BadgeKindView = 'ok' | 'warn' | 'neutral' | 'brand' | 'promo';
export interface BadgeView {
  kind: BadgeKindView;
  text: string;
  icon?: string;
  /** brand «Старт продаж»: дата для версий data-before / data-after (D83) */
  date?: string;
}
type ZhkBadgeInput = { saleState: SaleState; salesStart: string | null; keysQuarter: string | null };
/** Бейджам из наружного нужен только вид: подходит и LotView (с `part`), и сырой лот */
type LotBadgeInput = Pick<LotView, 'status' | 'promo' | 'finish'> & { outdoor: readonly Pick<LotView['outdoor'][number], 'type'>[] };

/**
 * Стадия ЖК: «Сдан · ключи сразу» ok + key-round · «Строится · ключи с {quarter}» neutral + hard-hat (D134 п. 5) ·
 * «Старт продаж · {date}» brand — presale и 30 дней после старта (30 §30.10): в sale `ZhkView.salesStart` есть только
 * эти 30 дней
 */
export function zhkStage(z: ZhkBadgeInput): BadgeView | null {
  if (z.saleState === 'concept') return null;
  if (z.saleState === 'built') return { kind: 'ok', text: 'Сдан · ключи сразу', icon: 'key-round' };
  if ((z.saleState === 'presale' || z.saleState === 'sale') && z.salesStart)
    return { kind: 'brand', text: `Старт продаж · ${dayMonth(z.salesStart)}`, date: z.salesStart };
  return { kind: 'neutral', text: z.keysQuarter ? `Строится · ключи с ${quarterText(z.keysQuarter)}` : 'Строится', icon: 'hard-hat' };
}

/**
 * Бейджи карточки (30 §30.10). Лот: «Бронь» warn (только reserved) → акция → отделка не по умолчанию → терраса или сад.
 * ЖК: стадия → акция. Не больше двух; «Осталось N», «Вид {km} км», «В вашем бюджете» — не в MVP.
 */
export function badgesFor(
  e: { lot: LotBadgeInput; zhk?: never } | { zhk: ZhkBadgeInput; lot?: never },
  ctx: { baseFinish?: LotView['finish']; promoChip?: string } = {},
): BadgeView[] {
  const out: BadgeView[] = [];
  if (e.zhk) {
    const s = zhkStage(e.zhk);
    if (s) out.push(s);
    if (ctx.promoChip) out.push({ kind: 'promo', text: ctx.promoChip });
    return out.slice(0, 2);
  }
  const l = e.lot;
  if (l.status === 'reserved') out.push({ kind: 'warn', text: 'Бронь', icon: 'lock' });
  if (l.promo) out.push({ kind: 'promo', text: l.promo.chip });
  if ((l.finish === 'final' || l.finish === 'design') && ctx.baseFinish && l.finish !== ctx.baseFinish)
    out.push({ kind: 'neutral', text: 'С отделкой' });
  const types = new Set(l.outdoor.map((o) => o.type));
  if (types.has('terrace')) out.push({ kind: 'neutral', text: 'Терраса' });
  else if (types.has('garden')) out.push({ kind: 'neutral', text: 'Сад' });
  return out.slice(0, 2);
}
