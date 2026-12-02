// Планировки T06, T07 (20 §20.9, 30 §30.9.2, 50 §50.13): чистые функции над проекциями data (PlanView, ZhkView) —
// группы комнат для чипов, порядок выдачи, похожие, «Особенности», текст T06 из данных (D94 п. 5), фоны блоков.
// Числа и тексты легенды — только из данных; цены — частью Part, страница рисует их в [data-price] (D105).
import { FORMS, plural } from '../../lib/plural.ts';
import { area, dateText, fromMln } from '../../lib/format.ts';
import type { Feature, LotView, PlanView, ZhkView } from '../../types/catalog.ts';
import { ifPublished } from '../../lib/published.ts';
import { url, type Tip, type ZhkRef } from '../../lib/routes.ts';

// ── Группы комнат (чипы T06, D21: по roomsLegal; таунхаусы — отдельно) ──

const FREE_F = ['свободна', 'свободны', 'свободно'] as const;
/** Таунхаус — «1 свободный дом»: краткое «свободен» не ловит счётное выражение [count-sync] (`\d+ свободн\p{L}*`),
 *  а «1 свободно» без существительного не по-русски (ревью lot r2 spec P1-2) */
const FREE_M = ['свободный дом', 'свободных дома', 'свободных домов'] as const;
/** «1 свободна», «22 свободны», «5 свободно»; таунхаус — «1 свободный дом» (§7.3 Г «{freeCount} свободно» — со склонением) */
export const freeText = (n: number, townhouse = false) => plural(n, townhouse ? FREE_M : FREE_F);
/** Формы «свободна» — T10 склоняет так же */
export const FREE_FORMS = { f: FREE_F, m: FREE_M } as const;

/** T05 типа планировки (50 §50.12): студия — `studii`, 1–4 комнаты по roomsLegal (D21), таунхаус — T05t; нет страницы — null */
export function typeLanding(
  p: Pick<PlanView, 'studio' | 'roomsLegal' | 'format'>,
  zhk: ZhkRef & Pick<ZhkView, 'name'>,
): { href: string; text: string } | null {
  const [tip, what]: [Tip | null, string] =
    p.format === 'townhouse'
      ? [null, 'таунхаусы']
      : p.studio
        ? ['studii', 'студии']
        : p.roomsLegal
          ? [`${Math.min(p.roomsLegal, 4)}-komnatnye` as Tip, `${Math.min(p.roomsLegal, 4)}-комнатные`]
          : [null, ''];
  if (!what) return null;
  const href = ifPublished(tip ? url.tip(zhk, tip) : url.townhouses(zhk)) ?? null;
  return href ? { href, text: `Все ${what} в ЖК «${zhk.name}»` } : null;
}

const TYPE_FORMS = {
  studii: ['студия', 'студии', 'студий'],
  '1-komnatnye': ['однокомнатная', 'однокомнатные', 'однокомнатных'],
  '2-komnatnye': ['двухкомнатная', 'двухкомнатные', 'двухкомнатных'],
  '3-komnatnye': ['трёхкомнатная', 'трёхкомнатные', 'трёхкомнатных'],
  '4-komnatnye': ['квартира от 4 комнат', 'квартиры от 4 комнат', 'квартир от 4 комнат'],
} as const satisfies Partial<Record<Tip, readonly [string, string, string]>>;

/** T05 типа планировки: тег выдачи по roomsLegal (D21; 4+ — `4-komnatnye`), таунхаус — `townhouse`, иначе null */
export function typeTip(p: Pick<PlanView, 'studio' | 'roomsLegal' | 'format'>): keyof typeof TYPE_FORMS | 'townhouse' | null {
  if (p.format === 'townhouse') return 'townhouse';
  if (p.studio) return 'studii';
  return p.roomsLegal ? (`${Math.min(p.roomsLegal, 4)}-komnatnye` as keyof typeof TYPE_FORMS) : null;
}

/**
 * Сводка hero T07 → «T05 типа» (D139 п. 11, 50 §50.12 must-link): «38 двухкомнатных в ЖК →»; T05 нет в published() —
 * «412 квартир в ЖК →» на T04 ЖК; нет и его (presale: ссылок на kvartiry/ нет, 70 §70.3.5) или в продаже 0 — null.
 * Таунхаус без T05t — «2 таунхауса в ЖК →» на T04 (у СГ они там последней группой, 20 §20.8): не «квартир» (70 §70.7,
 * ревью lot final design P2-2). `count` — свободных лотов типа (T05), таунхаусов или квартир ЖК (T04)
 */
export function typeHero(
  p: Pick<PlanView, 'studio' | 'roomsLegal' | 'format'>,
  zhk: ZhkRef,
  count: (tip: Tip | 'townhouse' | null) => number,
): { href: string; text: string } | null {
  const tip = typeTip(p);
  const own = tip && ifPublished(tip === 'townhouse' ? url.townhouses(zhk) : url.tip(zhk, tip));
  const n = own ? count(tip) : 0;
  if (own && n > 0) return { href: own, text: `${plural(n, tip === 'townhouse' ? FORMS.townhouse : TYPE_FORMS[tip!])} в ЖК` };
  const all = ifPublished(url.catalog(zhk));
  const th = tip === 'townhouse';
  const m = all ? count(th ? tip : null) : 0;
  return all && m > 0 ? { href: all, text: `${plural(m, th ? FORMS.townhouse : FORMS.apartment)} в ЖК` } : null;
}

/** Строк списка квартир на мобайле до «Показать ещё» (ревью lot r1 P2-30: 24 одинаковые строки ≈ 1 500 px) */
export const LOTS_MOBILE = 8;
/** «Эта планировка на других этажах» T08 < 37.5em — первые 3 строки (D131: длина T08 на 360 ≤ 11 000 с боевой LotCard) */
export const FLOORS_MOBILE = 3;
/** Номер в списках T07/T08: «Кв. 55»; из нескольких корпусов — «К5 · кв. 55», у ТХ — «Т2 · ТХ 1» */
export function lotNo(v: Pick<LotView, 'kind' | 'number' | 'building'>, multi: boolean): string {
  const th = v.kind === 'townhouse';
  if (!multi) return th ? `ТХ\u00A0${v.number}` : `Кв.\u00A0${v.number}`;
  return `${th ? 'Т' : 'К'}${v.building.n}\u00A0· ${th ? 'ТХ' : 'кв.'}\u00A0${v.number}`;
}

/** «·» не начинает строку ([sep-lead] qa, правило тире): U+00A0 перед разделителем — перенос только после него */
export const dotNb = (s: string) => s.replaceAll(' · ', '\u00A0· ');

/** Свободные лоты словами: «236 квартир», «11 квартир и 2 таунхауса», «2 таунхауса» (70 §70.7: ТХ — не «квартиры») */
export function lotsWhat(flats: number, townhouses: number): string {
  if (!townhouses) return plural(flats, FORMS.apartment);
  return flats ? `${plural(flats, FORMS.apartment)} и\u00A0${plural(townhouses, FORMS.townhouse)}` : plural(townhouses, FORMS.townhouse);
}

export const ROOM_GROUPS = ['st', 'r1', 'r2', 'r3', 'r4', 'th'] as const;
export type RoomGroup = (typeof ROOM_GROUPS)[number];
export const ROOM_GROUP_LABEL: Readonly<Record<RoomGroup, string>> = {
  st: 'Студии',
  r1: '1-комн.',
  r2: '2-комн.',
  r3: '3-комн.',
  r4: '4+ комн.',
  th: 'Таунхаусы',
};

type RoomsOf = Pick<PlanView, 'studio' | 'roomsLegal' | 'format'>;
/** Группа планировки: студия · 1 · 2 · 3 · 4+ по roomsLegal; таунхаус — своя группа */
export function roomGroup(p: RoomsOf): RoomGroup {
  if (p.format === 'townhouse') return 'th';
  if (p.studio || p.roomsLegal === null) return 'st';
  return p.roomsLegal >= 4 ? 'r4' : (`r${p.roomsLegal}` as RoomGroup);
}

/** Группы выдачи с числом планировок, по порядку ROOM_GROUPS; пустых нет */
export function groupsOf(plans: readonly RoomsOf[]): { group: RoomGroup; label: string; count: number }[] {
  const n = new Map<RoomGroup, number>();
  for (const p of plans) n.set(roomGroup(p), (n.get(roomGroup(p)) ?? 0) + 1);
  return ROOM_GROUPS.filter((g) => n.has(g)).map((g) => ({ group: g, label: ROOM_GROUP_LABEL[g], count: n.get(g) ?? 0 }));
}

/** Порядок T06: по комнатам и площади, `soldout` — в конце (20 §20.9) */
export function sortPlans<T extends RoomsOf & Pick<PlanView, 'state' | 'areaNominal' | 'id'>>(plans: readonly T[]): T[] {
  const rank = (p: T) => ROOM_GROUPS.indexOf(roomGroup(p));
  return [...plans].sort(
    (a, b) =>
      Number(a.state === 'soldout') - Number(b.state === 'soldout') ||
      rank(a) - rank(b) ||
      a.areaNominal - b.areaNominal ||
      (a.id < b.id ? -1 : 1),
  );
}

// ── Похожие планировки (T07 блок 6): тот же ЖК, ±1 комната или ±15 % площади ──

const roomsN = (p: RoomsOf) => (p.studio || p.roomsLegal === null ? 0 : p.roomsLegal);
/** До n похожих: сначала по правилу (±1 комната или ±15 % площади), не хватает — ближайшие по площади; в продаже
 *  раньше проданных, сама планировка — никогда, таунхаусы — только с таунхаусами */
export function similarPlans<T extends RoomsOf & Pick<PlanView, 'id' | 'state' | 'areaNominal'>>(plan: T, all: readonly T[], n = 4): T[] {
  const near = (p: T) => Math.abs(p.areaNominal - plan.areaNominal);
  const rule = (p: T) => Math.abs(roomsN(p) - roomsN(plan)) <= 1 || Math.abs(p.areaNominal / plan.areaNominal - 1) <= 0.15;
  const order = (a: T, b: T) =>
    Number(!rule(a)) - Number(!rule(b)) ||
    Number(a.state === 'soldout') - Number(b.state === 'soldout') ||
    near(a) - near(b) ||
    (a.id < b.id ? -1 : 1);
  return all
    .filter((p) => p.id !== plan.id && (p.format === 'townhouse') === (plan.format === 'townhouse'))
    .sort(order)
    .slice(0, n);
}

// ── «Особенности» (T07 блок 3): 3–6 пунктов из Layout.features и фактов планировки ──

export interface PlanFeature {
  title: string;
  text: string;
}
const FEATURE: Readonly<Record<Feature, PlanFeature>> = {
  terrace: { title: 'Терраса', text: 'Открытая терраса — продолжение гостиной на свежем воздухе' },
  // сад квартиры — не «свой»: земля под МКД — общее имущество, в общую площадь он не входит (коэфф. 0; ревью r1 business P1-4)
  garden: { title: 'Сад у квартиры', text: 'Выход из гостиной; в общую площадь сад не входит' },
  twoLevel: { title: 'Два уровня', text: 'Внутренняя лестница: гостиная внизу, спальни наверху' },
  penthouse: { title: 'Пентхаус', text: 'Верхний этаж и панорамное остекление' },
  fireplace: { title: 'Камин', text: 'Место под камин в гостиной заложено проектом' },
  masterBedroom: { title: 'Мастер-спальня', text: 'Своя ванная при главной спальне' },
  walkInCloset: { title: 'Гардеробная', text: 'Отдельная комната для одежды — шкафы в спальнях не нужны' },
  laundry: { title: 'Постирочная', text: 'Стирка и сушка — в отдельном помещении' },
  twoBaths: { title: 'Два санузла', text: 'Утром не нужно ждать очереди в ванную' },
  guestWc: { title: 'Гостевой санузел', text: 'Отдельный санузел у входа для гостей' },
  study: { title: 'Кабинет', text: 'Комната для работы отдельно от спален' },
  cornerGlazing: { title: 'Угловое остекление', text: 'Окна на две стороны в одной комнате' },
  windowsTwoSides: { title: 'Окна на две стороны', text: 'Сквозное проветривание и свет в течение дня' },
  highCeiling: { title: 'Высокие потолки', text: 'Больше воздуха и света в комнатах' },
  kitchenSeparate: { title: 'Отдельная кухня', text: 'Кухня и гостиная — разные комнаты' },
  privateEntrance: { title: 'Свой вход', text: 'Вход с улицы, без общего подъезда' },
  storageIncluded: { title: 'Кладовая в цене', text: 'Кладовая входит в стоимость квартиры' },
};
const OUTDOOR_TITLE = { loggia: 'Лоджия', balcony: 'Балкон', terrace: 'Терраса', garden: 'Сад' } as const;
/** Признак «двухуровневая» у таунхауса в три уровня — по числу уровней планировки */
const THREE_LEVELS: PlanFeature = { title: 'Три уровня', text: 'Внутренняя лестница: гостиная внизу, спальни на верхних уровнях' };

type FeatureInput = Pick<PlanView, 'features' | 'outdoor' | 'bathrooms' | 'bedrooms' | 'euro' | 'studio' | 'format' | 'levels'>;
/** 3–6 особенностей: признаки планировки (с площадью наружного), затем факты — кухня, спальни, санузлы */
export function planFeatures(p: FeatureInput): PlanFeature[] {
  const out: PlanFeature[] = [];
  const seen = new Set<string>();
  const add = (f: PlanFeature) => {
    if (!seen.has(f.title) && out.length < 6) {
      seen.add(f.title);
      out.push(f);
    }
  };
  const outdoorOf = (type: 'terrace' | 'garden') => p.outdoor.find((o) => o.type === type);
  for (const f of p.features) {
    const o = f === 'terrace' ? outdoorOf('terrace') : f === 'garden' ? outdoorOf('garden') : undefined;
    // сад таунхауса — «у дома», не «у квартиры» (ревью lot r3 spec P2-3); сад с коэффициентом > 0 — в общей площади
    const base =
      f === 'garden' && p.format === 'townhouse'
        ? { title: 'Сад у дома', text: 'Участок у дома с выходом из гостиной' }
        : f === 'garden' && o && o.k > 0
          ? { ...FEATURE.garden, text: `Выход из гостиной; в общей площади — с коэффициентом ${String(o.k).replace('.', ',')}` }
          : FEATURE[f];
    if (f === 'twoLevel' && p.levels === 3) add(THREE_LEVELS);
    else add(o ? { ...base, title: `${base.title} ${area(o.area)}` } : base);
  }
  if (p.bathrooms >= 2 && !p.features.includes('twoBaths')) add(FEATURE.twoBaths);
  for (const o of p.outdoor)
    if (o.type === 'loggia' || o.type === 'balcony')
      add({
        title: `${OUTDOOR_TITLE[o.type]} ${area(o.area)}`,
        text: `В общей площади — с коэффициентом ${String(o.k).replace('.', ',')}`,
      });
  if (p.studio) add({ title: 'Студия', text: 'Кухня и комната — одно пространство' });
  else if (p.euro) add({ title: 'Кухня-гостиная', text: 'Евроформат: кухня объединена с гостиной' });
  if (p.bedrooms > 0)
    add({
      title: plural(p.bedrooms, ['спальня', 'спальни', 'спален']).replace(/^1\s/u, 'Одна '),
      text: p.levels > 1 ? 'Спальни — на верхнем уровне' : 'Спальни отделены от гостиной',
    });
  if (out.length < 3)
    add({ title: plural(p.bathrooms, ['санузел', 'санузла', 'санузлов']), text: 'Ванная с местом под стиральную машину' });
  return out;
}

/** Экспликация для строки состава (структурно = Explication из explication.ts, без его зависимостей от lib/plan) */
export interface CompositionInput {
  levels: { level: number; rows: { name: string; area: number }[] }[];
  outdoor: { name: string; area: number; k: number }[];
}
const ROOM_FORMS = ['помещение', 'помещения', 'помещений'] as const;
const andJoin = (xs: readonly string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} и ${xs.at(-1)}` : (xs[0] ?? ''));
const dec1 = (x: number) => String(Math.round(x * 10) / 10).replace('.', ',');
/**
 * Строка состава над «Особенностями» T07 (50 §50.13 «экспликация», uniqueness ≥ 0,4 у планировок одного ЖК):
 * «6 помещений, в том числе кухня-гостиная 18,7 м², спальня 12,3 м², спальня 12,1 м² и прихожая 8,2 м². Терраса
 * 12 м² — в общей площади с понижающим коэффициентом.»; у двух-трёх уровней — по четыре крупных на каждом (у ТХ ВЛ
 * общий состав блоков и зала — уникальность держат помещения уровней; запрет-лист 70: без превосходной степени).
 * Наружное с коэффициентом 0 (сад) в общую площадь не входит — так и пишем (ревью r1 business P1-4: «в общей площади
 * с понижающим коэффициентом» при «коэфф. 0 → 0 м²» в экспликации — недостоверно о площади, 38-ФЗ ст. 5).
 */
export function compositionText(e: CompositionInput | null): string | null {
  if (!e) return null;
  const rows = e.levels.flatMap((l) => l.rows);
  if (!rows.length) return null;
  const big = (rs: readonly { name: string; area: number }[], n: number) =>
    andJoin(
      [...rs]
        .sort((a, b) => b.area - a.area)
        .slice(0, n)
        .map((r) => `${r.name.toLowerCase()} ${dec1(r.area)}\u00a0м²`),
    );
  const out =
    e.levels.length > 1
      ? [
          `${plural(rows.length, ROOM_FORMS)} на ${e.levels.length} уровнях: ` +
            e.levels.map((l) => `на ${l.level}-м — ${big(l.rows, 4)}`).join('; ') +
            '.',
        ]
      : [`${plural(rows.length, ROOM_FORMS)}, в том числе ${big(rows, 4)}.`];
  const ods = (k0: boolean) =>
    e.outdoor
      .filter((o) => (o.k === 0) === k0)
      .map((o) => `${o.name} ${dec1(o.area)}\u00a0м²`)
      .join(', ');
  const [inA, outA] = [ods(false), ods(true)];
  if (inA) out.push(`${inA} — в общей площади с понижающим коэффициентом.`);
  if (outA) out.push(`${outA} не входит в общую площадь: он в пользовании владельца квартиры.`);
  return out.join(' ');
}

const RUMB_TEXT: Readonly<Record<string, string>> = {
  С: 'север',
  СВ: 'северо-восток',
  В: 'восток',
  ЮВ: 'юго-восток',
  Ю: 'юг',
  ЮЗ: 'юго-запад',
  З: 'запад',
  СЗ: 'северо-запад',
};
const RUMB_ORDER = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'];
/**
 * Где квартиры планировки (T07, из лотов): «Квартиры этой планировки — в домах 1, 2 и 3, на 2–3 этажах; окна — на
 * северо-запад.»; у таунхаусов — блоки без этажей: «Таунхаусы этой планировки — в блоках Т1 и Т2; окна — на …».
 */
export function placesText(o: {
  townhouse: boolean;
  houses: readonly number[];
  dom: boolean;
  floors: readonly number[];
  rumbs: readonly string[];
  /** Участки ТХ, м² */
  plots?: readonly number[];
}): string | null {
  const hs = [...new Set(o.houses)].sort((a, b) => a - b);
  const fs = [...new Set(o.floors)].sort((a, b) => a - b);
  if (!hs.length || !fs.length) return null;
  const rs = RUMB_ORDER.filter((r) => o.rumbs.includes(r)).map((r) => RUMB_TEXT[r] ?? r);
  const win = rs.length ? `; окна — на ${andJoin(rs)}` : '';
  if (o.townhouse) {
    const ps = (o.plots ?? []).map((m2) => Math.round(m2 / 10) / 10).sort((a, b) => a - b);
    const plot = ps.length ? `, участки ${ps[0] === ps.at(-1) ? '' : `от ${dec1(ps[0] ?? 0)} до `}${dec1(ps.at(-1) ?? 0)}\u00a0сот.` : '';
    return `Таунхаусы этой планировки — в ${hs.length > 1 ? 'блоках' : 'блоке'} ${andJoin(hs.map((n) => `Т${n}`))}${plot}${win}.`;
  }
  const what = hs.length > 1 ? (o.dom ? 'домах' : 'корпусах') : o.dom ? 'доме' : 'корпусе';
  const fl = fs.length > 1 ? `на ${fs[0]}–${fs.at(-1)} этажах` : `на ${fs[0]}-м этаже`;
  return `Квартиры этой планировки — в ${what} ${andJoin(hs.map(String))}, ${fl}${win}.`;
}

// ── Текст T06 из данных (B19, ≥ 120 слов, D94 п. 5) ──

/** Кусок абзаца: текст или цена (страница рисует её в [data-price]) */
/** Фраза со сроком старта продаж (D83, 20 §20.0 п. 9): обе версии в SSR, `data-before` / `data-after` по `date` */
export interface Dated {
  before: string;
  after: string;
  date: string;
}
export type Part = string | { price: string } | Dated;
export type Para = Part[];

const and = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} и ${xs.at(-1)}`);
/** «студии, 1-, 2- и 3-комнатные квартиры, пентхаусы» — по составу выдачи */
export function plansMix(plans: readonly Pick<PlanView, 'studio' | 'roomsLegal' | 'format'>[]): string {
  const flats = plans.filter((p) => p.format === 'flat');
  const rooms = [...new Set(flats.filter((p) => !p.studio && p.roomsLegal !== null).map((p) => p.roomsLegal as number))].sort(
    (a, b) => a - b,
  );
  const parts: string[] = [];
  if (flats.some((p) => p.studio)) parts.push('студии');
  if (rooms.length) parts.push(`${and(rooms.map((r, i) => (i < rooms.length - 1 ? `${r}-` : `${r}-комнатные`)))} квартиры`);
  const special = { penthouse: 'пентхаусы', roofHouse: 'дома на крыше', cityVilla: 'сити-виллы', townhouse: 'таунхаусы' } as const;
  for (const f of ['penthouse', 'roofHouse', 'cityVilla', 'townhouse'] as const)
    if (plans.some((p) => p.format === f)) parts.push(special[f]);
  return and(parts);
}

type TextZhk = Pick<ZhkView, 'name' | 'saleState' | 'ceiling' | 'finish'> & Partial<Pick<ZhkView, 'salesStart'>> & { finishLabel: string };
type TextPlan = Pick<
  PlanView,
  'studio' | 'roomsLegal' | 'format' | 'euro' | 'areaNominal' | 'state' | 'priceFrom' | 'freeCount' | 'features' | 'outdoor'
>;
const dec = (n: number) => String(n).replace('.', ',');

/** Абзацы B19 T06: состав, цены, евроформат, наружное, отделка, как читать карточки */
export function plansText(z: TextZhk, plans: readonly TextPlan[]): Para[] {
  const n = plans.length;
  const areas = plans.map((p) => p.areaNominal);
  const smin = Math.min(...areas);
  const smax = Math.max(...areas);
  const out: Para[] = [
    [
      `В ЖК «${z.name}» ${n === 1 ? 'одна планировка' : plural(n, FORMS.layout)} — ${smin === smax ? area(smin) : `от ${area(smin)} до ${area(smax)}`}: ${plansMix(plans)}. ` +
        'Каждая показана планом с подписями помещений, а площади комнат собраны в экспликацию на странице планировки.',
    ],
  ];
  const priced = plans.filter((p) => p.priceFrom !== null);
  const min = priced.length ? Math.min(...priced.map((p) => p.priceFrom as number)) : null;
  if (z.saleState === 'presale') {
    // срок старта — парой до / после (D83): демо смотрят неделями, «ещё не открыты» после даты противоречит B14 и hero
    out.push([
      ...(z.salesStart
        ? [
            {
              before: `Продажи первой очереди ещё не открыты: квартиры начнём бронировать со старта продаж — ${dateText(z.salesStart)}.`,
              after: 'Продажи 1-й очереди открыты — узнайте о квартирах в офисе продаж.',
              date: z.salesStart,
            },
            ' ',
          ]
        : []),
      ...(min !== null ? ['В карточках — цены со старта продаж: ', { price: fromMln(min) }, '. '] : []),
      'В демонстрационном зале — макет, материалы отделки и вид с участка.',
    ]);
  } else {
    // таунхаусы — не «квартиры» (70 §70.7; ревью lot final spec P2-1: «13 квартир», из них 2 — дома)
    const free = (th: boolean) => plans.reduce((s, p) => s + ((p.format === 'townhouse') === th ? p.freeCount : 0), 0);
    const sale = plans.filter((p) => p.state === 'sale').length;
    out.push([
      `Сейчас в продаже ${lotsWhat(free(false), free(true))} по ${plural(sale, ['планировке', 'планировкам', 'планировкам'])}, цены — `,
      ...(min !== null ? [{ price: fromMln(min) }] : []),
      '. ' +
        (sale < n
          ? 'Планировки, квартиры по которым уже проданы, стоят в конце списка: по ним можно оставить номер, и менеджер подберёт похожую.'
          : 'На странице каждой планировки — все свободные квартиры с этажом, корпусом и видом из окон.'),
    ]);
  }
  if (plans.some((p) => p.euro))
    out.push([
      'Евроформат — это кухня-гостиная вместо отдельной кухни. Например, в «2-комн. (евро-3)» две спальни и большая общая комната с кухней. ' +
        'По документам такая квартира считается 2-комнатной, так её и показывают фильтры и карточки.',
    ]);
  const ter = plans.filter((p) => p.features.includes('terrace')).length;
  const gar = plans.filter((p) => p.features.includes('garden')).length;
  // сад квартиры (коэфф. 0) в общую площадь не входит; терраса — с коэффициентом 0,3 (ревью r1 business P1-4: «площадь
  // террасы и сада входит в общую» при «коэфф. 0 → 0 м²» в экспликации); сад таунхауса — участок, в экспликации его нет
  const kIn = (t: 'terrace' | 'garden') => plans.some((p) => p.outdoor.some((o) => o.type === t && o.k > 0));
  const gar0 = plans.some((p) => p.outdoor.some((o) => o.type === 'garden' && o.k === 0));
  const inArea = [kIn('terrace') && 'террасы', kIn('garden') && 'сада'].filter((x): x is string => !!x);
  if (ter || gar)
    out.push([
      `${[ter ? `Террасы есть в ${plural(ter, ['планировке', 'планировках', 'планировках'])}` : '', gar ? `${ter ? 'сад — в' : 'Сад есть в'} ${plural(gar, ['планировке', 'планировках', 'планировках'])}` : ''].filter(Boolean).join(', ')}.` +
        (inArea.length ? ` Площадь ${inArea.join(' и ')} входит в общую с понижающим коэффициентом — он указан в экспликации.` : '') +
        (gar0 ? ' Сад квартиры в общую площадь не входит: он в пользовании её владельца.' : ''),
    ]);
  const [c1, c2] = z.ceiling;
  // «Без отделки — в цене квартиры» смысла не имеет (ревью lot final spec P2-2)
  const fin = z.finish === 'none' ? 'Квартиры передаются без отделки' : `${z.finishLabel} — в цене квартиры`;
  out.push([`${fin}; потолки ${c1 === c2 ? `${dec(c1)} м` : `от ${dec(c1)} до ${dec(c2)} м`}. ` + areaNote(z.saleState)]);
  return out;
}

/** Площадь по стадии (70 §70.7 «Площадь», «Готовый»): строится — по проекту, обмеры после ввода, пересчёт по цене м² из ДДУ;
 *  сдан — по обмерам, договор купли-продажи (ревью lot r3 spec P1-1: СГ и СЛ обещали перерасчёт) */
export const areaNote = (state: ZhkView['saleState']) =>
  state === 'built'
    ? 'Дома уже введены в эксплуатацию: площадь в карточке — по обмерам готовой квартиры, и цена в договоре купли-продажи окончательная.'
    : 'Площадь в карточке — по проекту; итоговую определят обмеры после ввода дома, и цену пересчитают по цене метра из договора.';

/** B04 «Отделка» T07, T08 (20 §20.3 B04): строка по отделке и стадии — «заезжать после сделки» только у сданной очереди;
 *  у строящейся — после ввода и акта приёмки (70 §70.7 «Срок», «Готовый»; ревью lot r3 spec P1-1: 402 страницы ОЯ) */
export function finishText(finish: ZhkView['finish'], built: boolean): string {
  switch (finish) {
    case 'none':
      return 'Квартиры передаются без отделки: выровненные стены и полы, разводка инженерных систем. Ремонт можно сделать по своему проекту — перегородки и мокрые зоны уже на местах.';
    case 'prefinish':
      return 'Стяжка пола, штукатурка стен, разводка электрики и сантехники. Остаётся чистовой слой — обои или краска, напольное покрытие, двери и сантехника.';
    case 'final':
      // у сданной очереди отделка уже сделана — выбирать палитру нечего (ревью lot final spec P2-2)
      return built
        ? 'Стены, полы, двери и сантехника уже готовы — можно заезжать после сделки.'
        : 'Стены, полы, двери и сантехника будут готовы к передаче ключей — после акта приёмки можно заезжать. Палитру материалов выбирают в офисе продаж.';
    case 'design':
      return 'По проекту бюро: материалы и цвета подобраны под архитектуру дома, мебель кухни — в составе отделки.';
  }
}

/**
 * B13 по шаблону (20 §20.9 T06 q20, q22, q23 · T07 q3, q22, q23; §20.10.2 T08 q3, q4, q12, q23) и стадии. У сданных
 * (ДКП, площадь по обмерам) q22 «до ввода дома» и q23 «пересчитают по цене м² из ДДУ» спорят с B19 и «Ввод и ключи» той
 * же страницы (70 §70.7 «Готовый») — вместо них q12 «Что входит в цену» и q24 «Когда можно начинать ремонт?» (ревью lot
 * final spec P1-2; буква — D у ядра). T07 `presale` — q40 вместо q3: брони до старта нет (70 §70.3.1, D134 п. 11)
 */
export function faqRefs(t: 'T06' | 'T07' | 'T08', stage: 'built' | 'presale' | 'sale'): number[] {
  const built = stage === 'built';
  if (t === 'T08') return [3, 4, 12, built ? 24 : 23];
  const tail = built ? [12, 24] : [22, 23];
  // T07 presale: q40 «Когда начнутся продажи и как узнать о старте?» вместо q3 (D134 п. 11, faq.yaml content)
  if (t === 'T07') return [stage === 'presale' ? 40 : 3, ...tail];
  return [20, ...tail];
}

/** Слова для [words] (50 §50.13): буквенно-цифровые последовательности */
const words = (s: string) => s.split(/[^\p{L}\d]+/u).filter(Boolean).length;
/** Слова видимого текста; у пары до / после старта — меньшая версия (видна одна из них) */
export const wordCount = (paras: readonly Para[]) =>
  paras
    .flat()
    .reduce(
      (n, p) => n + (typeof p === 'string' ? words(p) : 'price' in p ? words(p.price) : Math.min(words(p.before), words(p.after))),
      0,
    );

// ── Фоны блоков (20 §20.0, D89 п. 4): hero — base, дальше alt/base по позиции; tint и dark — на своих блоках ──

export type Surface = 'base' | 'alt' | 'tint' | 'dark';
/** Фон блока по позиции (0 — hero) и закреплённому фону; выпавший блок сдвигает чередование */
export const surfaceAt = (i: number, fixed?: 'tint' | 'dark'): Surface => fixed ?? (i === 0 ? 'base' : i % 2 ? 'alt' : 'base');
/** Класс поверхности core: base — без класса */
export const surfaceClass = (s: Surface) => (s === 'base' ? undefined : `surface--${s}`);

/** Абзац через типограф целиком (пробелы у цен не теряются): цены — метками U+E000…U+E001, затем обратно в части */
export function typeset(para: Para, tp: (s: string) => string): Part[] {
  const objs = para.filter((p): p is Exclude<Part, string> => typeof p !== 'string');
  let i = 0;
  // D135: после запятой перед числом — обычный пробел (перенос после запятой — норма); типограф core пока ставит U+00A0,
  // и «9 этажей, 3 секции, 68 из 146 в продаже» T09 не переносилась — 317 px на 320 (снимется с правкой tp())
  const s = tp(para.map((p) => (typeof p === 'string' ? p : `\uE000${i++}\uE001`)).join('')).replace(/,\u00A0(?=\d)/g, ', ');
  return s
    .split(/\uE000(\d+)\uE001/)
    .map((x, j): Part => {
      if (!(j % 2)) return x;
      const o = objs[Number(x)] as Exclude<Part, string>;
      return 'price' in o ? o : { ...o, before: tp(o.before), after: tp(o.after) };
    })
    .filter((x) => x !== '');
}
