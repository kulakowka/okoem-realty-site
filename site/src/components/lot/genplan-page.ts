// Модель генплана T10 `/zhk/{zhk}/genplan/` (20 §20.12, 30 §30.14.2, 40 §40.7.4, D10, D29, D44, D77, D82, D94):
// HTML-дубль схемы — список корпусов и блоков ТХ; переход — шахматка (tz, oy), `#k{n}` → этажи → `#k{n}-e{m}` (sg, sl)
// или планировки дома (vl, presale). Ссылки строк = ссылки корпусов в <GenplanSvg full> (подсветка <genplan-map> по href).
import { buildingsOf, lotsOf, lotView, planView, zhkFacts, zhkView } from '../../lib/catalog/indexes.ts';
import { finishLabel, getCatalog, type Catalog } from '../../lib/catalog/load.ts';
import { dateText, formatNumber, mln, quarterText } from '../../lib/format.ts';
import { FORMS, plural, pluralForm, type PluralForms } from '../../lib/plural.ts';
import type { BuildingView, LotView, PlanView, ProjectId, ZhkView } from '../../types/catalog.ts';
import { cellType, typeLong } from '../chess/cell.ts';
import type { Para } from './plans.ts';

const NBSP = ' ';
const FREE_F = ['свободна', 'свободны', 'свободно'] as const satisfies PluralForms;
const FREE_M = ['свободен', 'свободны', 'свободно'] as const satisfies PluralForms;
const HOUSE = ['дом', 'дома', 'домов'] as const satisfies PluralForms;
const BLOCK = ['блок таунхаусов', 'блока таунхаусов', 'блоков таунхаусов'] as const satisfies PluralForms;
const SECTION = ['секция', 'секции', 'секций'] as const satisfies PluralForms;

/** tz, oy — шахматки; sg, sl — этажи на странице; vl — планировки дома до старта продаж */
export type GpMode = 'chess' | 'floors' | 'presale';

/** Строка лота: «Кв. 12 · 2-комн. · 64,2 м² · » + цена «18,4 млн ₽» */
export interface GpLotRow {
  href: string;
  text: string;
  price: string;
}
export interface GpFloor {
  /** якорь `k{n}-e{m}` (D29) */
  id: string;
  label: string;
  lots: GpLotRow[];
}
export interface GpRow {
  id: string;
  n: number;
  /** «К4», «Д3», «Т2» — как подписи генплана plans */
  short: string;
  name: string;
  kind: BuildingView['kind'];
  state: 'sale' | 'sold' | 'presale';
  queue: string;
  /** Ссылка строки = ссылка корпуса на схеме: шахматка, `#k{n}`; продан и блок ТХ — нет */
  href: string | null;
  /** «К2 · 9 этажей · 22 свободно», «Д3 · 4 этажа», «К5 · продан» */
  text: string;
  /** «от 11,8 млн ₽» у корпуса в продаже */
  from: string | null;
  /** Блок ТХ: свободные таунхаусы — ссылки на лоты */
  units: GpLotRow[];
}
/** Раскрытие `#k{n}` (sg, sl — этажи; vl — планировки дома) */
export interface GpPanel {
  id: string;
  title: string;
  queue: string;
  floors: GpFloor[];
  plans: PlanView[];
}
export interface GenplanPage {
  zhk: ZhkView;
  mode: GpMode;
  /** «6 корпусов · » + счётчик в продаже (presale — без счётчика) */
  summary: string;
  free: number;
  rows: GpRow[];
  panels: GpPanel[];
  /** vl-2 (D10, D82): строка без цифр и ссылок */
  concept: boolean;
  text: Para[];
}

/** «Корпус 4» → «К4», «Дом 3» → «Д3», «Блок Т2» → «Т2» (как shortName в lib/plan/genplan) */
export const shortName = (name: string, n: number) => (/^Блок/.test(name) ? `Т${n}` : /^Дом/.test(name) ? `Д${n}` : `К${n}`);

const lotRow = (v: LotView, withFloor = false): GpLotRow => {
  const area = `${formatNumber(v.area, { decimals: 1 })}${NBSP}м²`;
  const text =
    v.kind === 'townhouse'
      ? `Таунхаус №${NBSP}${v.number} · ${area} · участок ${formatNumber(Math.round((v.plotArea ?? 0) / 10) / 10)}${NBSP}сот.`
      : `Кв.${NBSP}${v.number} · ${typeLong(cellType(v.roomsLegal))} · ${area}${withFloor ? ` · эт.${NBSP}${v.floor}` : ''}`;
  return { href: v.url, text, price: `${mln(v.price)}${NBSP}млн${NBSP}₽` };
};

function rowOf(b: BuildingView, mode: GpMode, cat: Catalog): GpRow {
  const short = shortName(b.name, b.n);
  const th = b.kind === 'townhouseBlock';
  const free = b.counts.free;
  const state: GpRow['state'] = b.queue.saleState === 'presale' ? 'presale' : free > 0 ? 'sale' : 'sold';
  const floors = plural(b.floors, FORMS.floor);
  const text =
    state === 'presale'
      ? `${short} · ${floors}`
      : state === 'sold'
        ? `${short} · ${th ? floors : `${floors} · продан`}`
        : `${short} · ${th ? '' : `${floors} · `}${free}${NBSP}${pluralForm(free, th ? FREE_M : FREE_F)}`;
  const href = th || state === 'sold' ? null : mode === 'chess' ? b.chess : `#k${b.n}`;
  const units = th
    ? lotsOf({ buildingId: b.id }, cat)
        .map((u) => lotView(u, cat))
        .sort((a, z) => a.number - z.number)
        .map((v) => lotRow(v))
    : [];
  return {
    id: b.id,
    n: b.n,
    short,
    name: b.name,
    kind: b.kind,
    state,
    queue: b.queue.id,
    href,
    text: state === 'sold' && th ? `${text} · продан` : text,
    from: state === 'sale' && b.priceFrom !== null ? `от${NBSP}${mln(b.priceFrom)}${NBSP}млн${NBSP}₽` : null,
    units,
  };
}

/** Раскрытие дома sg/sl: этажи со свободными квартирами → списки `#k{n}-e{m}` */
function floorsPanel(b: BuildingView, cat: Catalog): GpPanel {
  const lots = lotsOf({ buildingId: b.id }, cat).map((u) => lotView(u, cat));
  const floors = [...new Set(lots.map((v) => v.floor))].sort((a, z) => a - z);
  return {
    id: `k${b.n}`,
    title: `${b.name} · ${plural(b.floors, FORMS.floor)}`,
    queue: b.queue.id,
    floors: floors.map((f) => {
      const here = lots.filter((v) => v.floor === f).sort((a, z) => a.number - z.number);
      return {
        id: `k${b.n}-e${f}`,
        label: `Этаж ${f} · ${here.length}${NBSP}${pluralForm(here.length, FREE_F)}`,
        lots: here.map((v) => lotRow(v)),
      };
    }),
    plans: [],
  };
}

/** Раскрытие дома vl: планировки его квартир (цены со старта продаж, D9) */
function plansPanel(b: BuildingView, cat: Catalog): GpPanel {
  const ids = [...new Set(lotsOf({ buildingId: b.id, scope: 'all' }, cat).map((u) => u.floorPlanId))];
  const plans = ids.map((id) => planView(id, cat)).sort((a, z) => a.areaNominal - z.areaNominal || (a.id < z.id ? -1 : 1));
  return { id: `k${b.n}`, title: `${b.name} · ${plural(b.floors, FORMS.floor)}`, queue: b.queue.id, floors: [], plans };
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
const queueNo = (id: string) => Number(/-(\d+)$/.exec(id)?.[1] ?? 0);

/** Текст T10 из данных (D94 п. 5, 50 §50.13: ≥ 120 слов) */
export function genplanText(z: ZhkView, rows: readonly GpRow[], mode: GpMode, cat: Catalog = getCatalog()): Para[] {
  const f = zhkFacts(z.id, cat);
  const houses = rows.filter((r) => r.kind === 'house');
  const blocks = rows.length - houses.length;
  const home = houses.every((r) => r.short.startsWith('Д')) ? HOUSE : FORMS.building;
  const sections = buildingsOf(z.id, cat).reduce((s, b) => s + b.sections.length, 0);
  const [f1, f2] = f.floors;
  const out: Para[] = [];
  out.push([
    `На генплане ЖК «${z.name}» — ${plural(houses.length, home)}${blocks ? ` и ${plural(blocks, BLOCK)}` : ''}: ` +
      `${f1 === f2 ? plural(f1, FORMS.floor) : `от ${f1} до ${plural(f2, FORMS.floor)}`}, ${plural(sections, SECTION)}. ` +
      'Север на схеме — вверху, линейка внизу — 50 метров; дома подписаны номерами, как в списке.',
  ]);
  const byQueue = new Map<string, GpRow[]>();
  for (const r of houses) byQueue.set(r.queue, [...(byQueue.get(r.queue) ?? []), r]);
  const queues = [...byQueue].map(([q, rs]) => {
    const ph = cat.phases.find((p) => p.id === q);
    const nums = rs.map((r) => r.n).join(', ');
    const dom = rs.every((r) => r.short.startsWith('Д'));
    const what = rs.length > 1 ? (dom ? 'дома' : 'корпуса') : dom ? 'дом' : 'корпус';
    const when =
      ph?.saleState === 'built'
        ? `введена в эксплуатацию${ph.rve ? ` ${dateText(ph.rve.date)}` : ''}`
        : `ввод — ${quarterText(ph?.readyQuarter ?? '')}`;
    return `${queueNo(q)}-я очередь (${what} ${nums}): ${when}`;
  });
  out.push([`${queues.join('; ')}.`]);
  const [c1, c2] = z.ceiling;
  const dec = (x: number) => formatNumber(x, { decimals: x % 1 ? 1 : 0 });
  out.push([
    `${z.finish === 'none' ? 'Квартиры — без отделки' : `${cap(finishLabel(z.finish))} — в цене квартиры`}; потолки — ` +
      `${c1 === c2 ? `${dec(c1)} м` : `от ${dec(c1)} до ${dec(c2)} м`}. До МКАД — ${formatNumber(z.km)} км (${z.highway}). ` +
      'Дворы, проезды и входы на схеме показаны условно; точное расположение — в проектной документации.',
  ]);
  if (mode === 'presale')
    out.push([
      `Продажи 1-й очереди стартуют ${dateText(z.salesStart ?? '')}: до старта открыты планировки с ценами со старта продаж и ` +
        'запись в демонстрационный зал. Дом в списке раскрывает его планировки — у каждой своя страница с планом и ' +
        'экспликацией. 2-я очередь показана на схеме условно: проект на стадии проектирования, продажи не ведутся.',
    ]);
  else {
    const th = z.counts.freeTownhouses;
    const flats = z.counts.free - th;
    const what = [flats ? plural(flats, FORMS.apartment) : '', th ? plural(th, FORMS.townhouse) : ''].filter(Boolean).join(' и ');
    out.push([
      `В продаже — ${what || 'нет свободных квартир'} на ${dateText(cat.asOf)}` + (z.priceFrom !== null ? ', от ' : '.'),
      ...(z.priceFrom !== null ? [{ price: `${mln(z.priceFrom)}${NBSP}млн${NBSP}₽` }, '.'] : []),
    ]);
    out.push([
      mode === 'chess'
        ? 'Корпус на схеме и в списке ведёт на его шахматку: там все квартиры по этажам и стоякам, свободные — со ссылкой ' +
          'на страницу квартиры с планом, ценой и формой записи на показ. Проданные корпуса показаны серым и без ссылки.'
        : 'Дом на схеме и в списке раскрывает этажи со свободными квартирами, этаж — список квартир с площадью и ценой; ' +
          'каждая ведёт на свою страницу с планом и формой записи на показ. Проданные дома показаны серым и без ссылки.' +
          (blocks ? ' Таунхаусы в продаже на схеме — отдельными ссылками.' : ''),
    ]);
  }
  return out;
}

/** Модель страницы генплана ЖК */
export function genplanPage(zhkId: ProjectId, cat: Catalog = getCatalog()): GenplanPage {
  const zhk = zhkView(zhkId, cat);
  const mode: GpMode = zhk.saleState === 'presale' ? 'presale' : zhk.gates.chess ? 'chess' : 'floors';
  const bs = buildingsOf(zhkId, cat);
  const rows = bs.map((b) => rowOf(b, mode, cat));
  const panels =
    mode === 'chess'
      ? []
      : bs
          .filter((b) => b.kind === 'house' && (mode === 'presale' || b.counts.free > 0))
          .map((b) => (mode === 'presale' ? plansPanel(b, cat) : floorsPanel(b, cat)));
  const houses = rows.filter((r) => r.kind === 'house').length;
  const blocks = rows.length - houses;
  const home = rows.filter((r) => r.kind === 'house').every((r) => r.short.startsWith('Д')) ? HOUSE : FORMS.building;
  return {
    zhk,
    mode,
    summary: [plural(houses, home), ...(blocks ? [plural(blocks, BLOCK)] : [])].join(' · '),
    free: zhk.counts.free,
    rows,
    panels,
    concept: zhk.conceptQueues.length > 0,
    text: genplanText(zhk, rows, mode, cat),
  };
}
