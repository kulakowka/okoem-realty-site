// Данные витрин complex (T01, T02, T03) — адаптер над проекциями lib/catalog (data, §7.3 А2) и published() (core):
// порядок портфеля, паспорт вида ЖК по полосам, факты карточки, стройка, «Где мы строим», подборки. Компоненты zhk/**
// читают только отсюда и из каркаса (chrome-data); сырые Lot/Project — нет. ВЛ на сайте — vl-1 (D82).
import { finishLabel, getCatalog } from '~/lib/catalog/load';
import { activeOffers, lotView, lotsOf, zhkFacts } from '~/lib/catalog/indexes';
import { isNature } from '~/lib/catalog/status';
import { areaRange, fromMln, km, NBSP, quarterText } from '~/lib/format';
import { FORMS, plural } from '~/lib/plural';
import { facetLabel, published } from '~/lib/published';
import { url } from '~/lib/routes';
import { ZHK } from '../layout/chrome-data';
import type { Band, LotView, ProjectId, SaleState, ViewId, ZhkView } from '~/types/catalog';

export type HorizonView = LotView['view'];

// ── Порядок портфеля (20 §20.5 блок 2, §20.6): presale → sale (класс ↓) → built (новее первым) ──

const STATE_RANK: Record<SaleState, number> = { presale: 0, sale: 1, built: 2, concept: 3 };
const CLASS_RANK: Record<ZhkView['class'], number> = { premium: 0, business_plus: 1, business: 2 };

/** Сортировка ЖК для T01 и T02; builtAt — дата ввода сданного ЖК (новее — раньше) */
export function portfolioOrder<T extends Pick<ZhkView, 'id' | 'saleState' | 'class'>>(
  list: readonly T[],
  builtAt: (id: ProjectId) => string = (id) => zhkFacts(id).builtDates.toSorted().at(-1) ?? '',
): T[] {
  return list.toSorted(
    (a, b) =>
      STATE_RANK[a.saleState] - STATE_RANK[b.saleState] ||
      (a.saleState === 'built' ? builtAt(b.id).localeCompare(builtAt(a.id)) : CLASS_RANK[a.class] - CLASS_RANK[b.class]) ||
      a.id.localeCompare(b.id),
  );
}

let portfolioMemo: ZhkView[] | undefined;
/** ЖК портфеля по порядку T01 (vl, tz, oy, sl, sg); concept-only ЖК нет */
export const portfolio = (): readonly ZhkView[] => (portfolioMemo ??= portfolioOrder(ZHK));

// ── Паспорт вида ЖК (B02, ZhkCard): главная природная сторона и её полосы (D48, D66, 10 §10.12) ──

const BAND_ORDER: readonly Band[] = ['low', 'mid', 'high', 'roof'];

export interface HorizonBand {
  band: Band;
  /** «1–2 эт.», «крыша» */
  floors: string;
  view: HorizonView;
}
export interface ZhkHorizon {
  side: ViewId;
  /** Вид полосы high (верхние этажи, не крыша) — число B02 и строка карточки */
  main: HorizonView;
  bands: HorizonBand[];
}

/** «1–2 эт.» · «4 эт.» · «крыша» */
export function floorsLabel(band: Band, floors: readonly number[]): string {
  if (band === 'roof') return 'крыша';
  const lo = Math.min(...floors);
  const hi = Math.max(...floors);
  return `${lo === hi ? lo : `${lo}–${hi}`}${NBSP}эт.`;
}

/** Строка полосы «1–2 эт. · 8 км»; при horizonKm < 1 — note («Сосны в 40 метрах») */
export const bandLine = (b: HorizonBand) => `${b.floors} · ${b.view.horizonKm < 1 && b.view.note ? b.view.note : km(b.view.horizonKm)}`;

type ViewSample = Pick<LotView, 'floor' | 'view'>;

/**
 * Главная сторона — природная с наибольшим горизонтом полосы high (ТЗ — вода, ВЛ — долина); полосы — по порядку
 * low · mid · high · roof, вид полосы — лучший лот стороны; этажи — диапазон этажей лотов полосы.
 */
export function horizonOf(samples: readonly ViewSample[]): ZhkHorizon {
  const nature = samples.filter((s) => isNature(s.view.side));
  if (!nature.length) throw new Error('[zhk] нет лотов с природной стороной');
  const best = (xs: readonly ViewSample[]) => xs.reduce((a, b) => (b.view.horizonKm > a.view.horizonKm ? b : a));
  const top = (xs: readonly ViewSample[]) => xs.filter((s) => s.view.band === 'high');
  const sides = [...new Set(nature.map((s) => s.view.side))];
  const score = (side: ViewId) => {
    const xs = nature.filter((s) => s.view.side === side);
    return best(top(xs).length ? top(xs) : xs).view.horizonKm;
  };
  const side = sides.reduce((a, b) => (score(b) > score(a) ? b : a));
  const own = nature.filter((s) => s.view.side === side);
  const bands = BAND_ORDER.flatMap((band): HorizonBand[] => {
    const xs = own.filter((s) => s.view.band === band);
    return xs.length
      ? [
          {
            band,
            floors: floorsLabel(
              band,
              xs.map((s) => s.floor),
            ),
            view: best(xs).view,
          },
        ]
      : [];
  });
  const main = (bands.find((b) => b.band === 'high') ?? bands.at(-1))!.view;
  return { side, main, bands };
}

const horizonMemo = new Map<ProjectId, ZhkHorizon>();
/** Паспорт вида ЖК по лотам сайта (без concept, D82) */
export function zhkHorizon(zhk: ProjectId): ZhkHorizon {
  let h = horizonMemo.get(zhk);
  if (!h) {
    const views = lotsOf({ projectId: zhk, scope: 'all' })
      .map((u) => lotView(u))
      .filter((v) => v.queue.saleState !== 'concept');
    h = horizonOf(views);
    horizonMemo.set(zhk, h);
  }
  return h;
}

// ── Карточка ЖК (30 §30.9.1, 70 §70.7): факты, CTA, оговорки ──

export interface CardFact {
  text: string;
  /** [data-price]: цена «от», ₽ */
  price?: number;
  /** [data-count]: число в продаже или со старта */
  count?: number;
}
export interface CardModel {
  facts: CardFact[];
  cta: { label: string; href: string };
  /** Очереди блока — data-queue фактов и Dz (70 §70.3.6) */
  queues: string;
  /** Строка «1-я очередь · 2-я очередь» без concept; одна очередь — пусто */
  queuesLine?: string;
}

const nth = (n: string) => `${n.split('-').at(-1)}-я очередь`;

/** Факты, CTA и очереди карточки; числа — только ZhkView (ВЛ = vl-1) */
export function cardModel(z: ZhkView): CardModel {
  const queues = z.queues.join(' ');
  const queuesLine = z.queues.length > 1 || z.conceptQueues.length ? z.queues.map(nth).join(' · ') : undefined;
  if (z.saleState === 'presale') {
    const { units, townhouses } = z.counts;
    const total = units + townhouses;
    const what = townhouses
      ? `${plural(units, FORMS.apartment)} и${NBSP}${plural(townhouses, FORMS.townhouse)}`
      : plural(units, FORMS.apartment);
    return {
      queues,
      queuesLine,
      facts: [
        ...(z.priceFrom !== null ? [{ text: `Цена со старта продаж ${fromMln(z.priceFrom)}`, price: z.priceFrom }] : []),
        { text: `${what} со старта продаж`, count: total },
      ],
      cta: { label: 'Планировки и цены', href: url.plans(z) },
    };
  }
  const facts: CardFact[] = [{ text: areaRange(z.area[0], z.area[1]) }];
  if (z.priceFrom !== null) facts.push({ text: fromMln(z.priceFrom), price: z.priceFrom });
  facts.push({ text: `${z.counts.free}${NBSP}в${NBSP}продаже`, count: z.counts.free });
  return { queues, queuesLine, facts, cta: { label: 'Выбрать квартиру', href: url.catalog(z) } };
}

/** Имя ЖК в предложном падеже: «Вид в «Высоком луге»» (20 §20.5 блок 3) */
const NAME_PREP: Record<ProjectId, string> = {
  sg: 'Сосновой гряде',
  sl: 'Старых липах',
  tz: 'Тихом затоне',
  oy: 'Ольховом яре',
  vl: 'Высоком луге',
};
export const namePrep = (id: ProjectId) => NAME_PREP[id];

/** Слоган карточки — первая «Фишка» ЖК (§2.2) */
export const slogan = (z: Pick<ZhkView, 'usp'>) => z.usp[0] ?? '';
/** «Дмитровское шоссе · 26 км» */
export const whereLine = (z: Pick<ZhkView, 'highway' | 'km'>) => `${z.highway} · ${z.km}${NBSP}км`;

// ── Стройка (B08, D47, D95 п. 6): последний месяц, проценты — только progress ──

export const STAGE_LABEL = {
  pit: 'котлован',
  frame: 'каркас',
  roof: 'кровля',
  facade: 'фасад',
  engineering: 'инженерия',
  finishing: 'отделка',
  landscaping: 'благоустройство',
} as const;

export interface BuildRow {
  /** «К1» */
  short: string;
  name: string;
  pct: number;
  /** «каркас 9/9», «фасад» */
  stage: string;
}
export interface BuildMonth {
  zhk: ProjectId;
  date: string;
  media: string;
  rows: BuildRow[];
}

/** Последний ConstructionUpdate ЖК с корпусами очередей не concept; нет — null */
export function lastBuild(zhk: ProjectId): BuildMonth | null {
  const cat = getCatalog();
  const p = cat.projects.find((x) => x.id === zhk);
  const last = p?.construction.toSorted((a, b) => a.date.localeCompare(b.date)).at(-1);
  if (!last) return null;
  const site = new Set(cat.phases.filter((ph) => ph.projectId === zhk && ph.saleState !== 'concept').map((ph) => ph.id));
  const rows = last.progress.flatMap((x): BuildRow[] => {
    const b = cat.buildings.find((y) => y.id === x.buildingId);
    if (!b || !site.has(b.phaseId)) return [];
    const floors = x.stage === 'frame' && x.floorsDone !== undefined ? ` ${x.floorsDone}/${b.floors}` : '';
    return [{ short: `К${b.n}`, name: b.name, pct: x.pct, stage: `${STAGE_LABEL[x.stage]}${floors}` }];
  });
  const media = last.media[0];
  if (!media) throw new Error(`[zhk] у ${last.id} нет кадра`);
  return { zhk, date: last.date, media, rows };
}

// ── «Где мы строим» (T01 блок 4, T02 блок 4; D64) ──

export interface GeoRow {
  zhk: ZhkView;
  where: string;
  am: number;
  /** Направление в Яндекс Картах (демо — шоссе и км, не точка) */
  maps: string;
}
export const mapsHref = (z: Pick<ZhkView, 'highway' | 'km'>) =>
  `https://yandex.ru/maps/?text=${encodeURIComponent(`${z.highway}, ${z.km} км`)}`;
export const geoRows = (): GeoRow[] => portfolio().map((z) => ({ zhk: z, where: whereLine(z), am: z.minsToMkad.am, maps: mapsHref(z) }));

// ── Подборки (T01 блок 5, hero-чипы): только опубликованные T16, без чисел ──

/** Чипы hero T01 — по комнатам (20 §20.5) */
export const HERO_FACETS = ['studii', '1-komnatnye', '2-komnatnye', '3-komnatnye'] as const;
const HERO_LABEL: Record<(typeof HERO_FACETS)[number], string> = {
  studii: 'Студии',
  '1-komnatnye': '1-комн.',
  '2-komnatnye': '2-комн.',
  '3-komnatnye': '3-комн.',
};
/** Плитки блока «Подборки квартир»: порядок предпочтения, ≤ 6 опубликованных */
export const TILE_FACETS = ['s-terrasoy', 'pod-semeynuyu-ipoteku', 'gotovye', 'sdacha-', 's-patio', '4-komnatnye', 's-otdelkoy'] as const;
const TILE_NOTE: Record<string, string> = {
  's-terrasoy': 'Летняя комната под открытым небом',
  'pod-semeynuyu-ipoteku': 'По цене подходят под лимит программы',
  gotovye: 'Сданные дома, ключи сразу',
  's-patio': 'Свой сад на первом этаже',
  '4-komnatnye': 'Четыре комнаты и больше',
  's-otdelkoy': 'Можно въехать без ремонта',
};

export interface FacetLink {
  facet: string;
  href: string;
  label: string;
  note?: string;
}
const t16 = () => published().filter((p) => p.t === 'T16');
const facetOf = (p: { ctx: Record<string, unknown> }) => String(p.ctx.facet);

export const heroChips = (): FacetLink[] =>
  HERO_FACETS.flatMap((f) => {
    const p = t16().find((x) => facetOf(x) === f);
    return p ? [{ facet: f, href: p.path, label: HERO_LABEL[f] }] : [];
  });

export function tiles(max = 6): FacetLink[] {
  const pubs = t16();
  const out: FacetLink[] = [];
  for (const want of TILE_FACETS) {
    const p = pubs.find((x) => (want.endsWith('-') ? facetOf(x).startsWith(want) : facetOf(x) === want));
    if (p && out.length < max) {
      const facet = facetOf(p);
      const note = TILE_NOTE[facet] ?? (facet.startsWith('sdacha-') ? 'Срок ввода — по проектным декларациям' : undefined);
      out.push({ facet, href: p.path, label: facetLabel(facet), note });
    }
  }
  return out;
}

// ── Даты предохранителя D83 страниц с карточками ──

/** Концы идущих акций ЖК портфеля — Base dates.end (чипы карточек прячутся после end) */
export const offerEnds = (): string[] =>
  [
    ...new Set(
      activeOffers()
        .filter((o) => portfolio().some((z) => o.appliesTo.projectIds.includes(z.id)))
        .map((o) => o.end),
    ),
  ].sort();
/** Старты продаж presale-ЖК портфеля — Base dates.start (бейдж-ссылка hero, B14) */
export const salesStarts = (): string[] => portfolio().flatMap((z) => (z.saleState === 'presale' && z.salesStart ? [z.salesStart] : []));

// ── «Паспорт» B01 (20 §20.3, 30 §30.13.2, D89 п. 3): 6 фактов + <dl> из 4 строк; цен и «в продаже» нет ──

export interface PassportFact {
  value: string;
  label: string;
}
export interface Passport {
  facts: PassportFact[];
  rows: { dt: string; dd: string }[];
}

export const CLASS_LABEL: Record<ZhkView['class'], string> = { business: 'бизнес', business_plus: 'бизнес+', premium: 'премиум' };
const HOUSE = ['дом', 'дома', 'домов'] as const;
const FLOOR = ['этаж', 'этажа', 'этажей'] as const;
const range = ([a, b]: readonly [number, number], f: (n: number) => string = String) => (a === b ? f(a) : `${f(a)}–${f(b)}`);
const dec = (n: number) => (Number.isInteger(n) ? `${n},0` : String(n).replace('.', ','));
const word = (n: number, forms: readonly [string, string, string]) => plural(n, forms).replace(/^\S+\s/, '');

/** «Набережная 900 м» → {value «900 м», label «набережная»}: природный факт §2.2 «Фишка» */
export function natureFact(usp: string): PassportFact {
  const m = /(\d[\d\s]*(?:,\d+)?)\s?(га|км|м)(?![\p{L}])/u.exec(usp);
  if (!m) return { value: usp, label: '' };
  const label = `${usp.slice(0, m.index)}${usp.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim();
  return { value: `${m[1]!.trim()}${NBSP}${m[2]}`, label: label.charAt(0).toLowerCase() + label.slice(1) };
}

/** Паспорт ЖК: числа — zhkFacts() (ВЛ = vl-1, D82); ввод — «Сдан в {год}» или квартал по декларации */
export function passportOf(z: ZhkView): Passport {
  const f = zhkFacts(z.id);
  const houseForms = z.format === 'midrise' ? FORMS.building : HOUSE;
  const units = f.townhouses ? `${f.units} + ${f.townhouses}` : String(f.units);
  const nature = z.usp.map(natureFact).find((x) => x.label) ?? natureFact(z.usp[0] ?? '');
  const built = f.builtDates.toSorted().at(-1);
  return {
    facts: [
      { value: String(f.buildings), label: word(f.buildings, houseForms) },
      { value: range(f.floors), label: word(f.floors[1], FLOOR) },
      { value: units, label: f.townhouses ? 'квартир и таунхаусов' : word(f.units, FORMS.apartment) },
      { value: `${range(f.ceiling, dec)}${NBSP}м`, label: 'потолки' },
      nature,
      { value: `${f.kmFromMkad}${NBSP}км`, label: 'от МКАД' },
    ],
    rows: [
      { dt: 'Класс', dd: CLASS_LABEL[z.class] },
      { dt: 'Отделка', dd: finishLabel(z.finish) },
      {
        dt: 'Ввод',
        dd: built ? `Сдан в ${built.slice(0, 4)}` : f.readyQuarter ? `${quarterText(f.readyQuarter)} по проектной декларации` : '—',
      },
      { dt: 'До МКАД', dd: `${f.minsToMkad.am}${NBSP}мин утром, ${f.minsToMkad.pm}${NBSP}— вечером` },
    ],
  };
}
