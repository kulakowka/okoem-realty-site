// Текст B19 выборщика из данных (20 §20.8.1 блок 8, 50 §50.13, D94 п. 5): T04 — сводка по типам ≥ 150 слов без
// рукописных; T05, T15, T16 — та же сводка + рукописный текст content (TODO(content): landingText() — когда
// components/content в main). Цен в тексте нет: числа цен — только в [data-price] с Dz своей секции (D105), здесь —
// счётчики, площади, этажи, планировки, сроки, вид. Числа — только через lib/format (десятичная запятая). Абзац
// «как пользоваться» — только там, где есть фильтр (не малый остаток); своё у подборки — планировки с числом квартир и
// этажами, жилая площадь и кухни, евроформат, этажи. У вложенных выборок нет абзацев родителя: место, корпуса, отделка и
// потолки ЖК — в тексте T04, строки ЖК подборки — в её таблице «Сравнение ЖК» (иначе подборки похожи друг на друга и на
// родителя, ревью r1 spec P1-2). Фраза H1 — не чаще 2 раз.
import { areaRange, formatNumber, quarterText } from '~/lib/format';
import { FORMS, pluralForm, type PluralForms } from '~/lib/plural';
import { FEATURE_BIT, VIEW_BIT, glue, type Item } from '~/lib/catalog/view';
import { planView } from '~/lib/catalog/indexes';
import { zhkById } from '../layout/chrome-data';
import type { ProjectId, ZhkView } from '~/types/catalog';
import { FINISH_LABELS } from './labels';
import { viewOf } from './page';

const pl = (n: number, f: PluralForms) => `${n} ${pluralForm(n, f)}`;
const FLAT = FORMS.apartment;
const ROOMS: readonly PluralForms[] = [
  ['студия', 'студии', 'студий'],
  ['однокомнатная', 'однокомнатные', 'однокомнатных'],
  ['двухкомнатная', 'двухкомнатные', 'двухкомнатных'],
  ['трёхкомнатная', 'трёхкомнатные', 'трёхкомнатных'],
];
const list = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} и ${xs.at(-1)}`);
const span = (a: number, b: number, f: (n: number) => string = String) => (a === b ? f(a) : `${f(a)}–${f(b)}`);
const dec = (n: number) => formatNumber(Math.round(n * 100) / 100);

const VIEW_TEXT: Partial<Record<keyof typeof VIEW_BIT, string>> = {
  water: 'на воду',
  forest: 'на лес',
  park: 'на парк',
  ravine: 'на овраг',
  meadow: 'на луг',
  valley: 'на долину',
};

/** Сводка по набору свободных лотов: типы, площади, сроки, вид, особенности, этажи, планировки */
function summary(items: readonly Item[]) {
  const byRooms = [0, 1, 2, 3, 4].map((r) => items.filter((it) => Math.min(it.rooms, 4) === r).length);
  const types = byRooms
    .map((n, r) => (!n ? '' : r < 4 ? pl(n, ROOMS[r] as PluralForms) : `${pl(n, FLAT)} с четырьмя комнатами и больше`))
    .filter(Boolean);
  const areas = items.map((it) => it.area);
  const floors = items.map((it) => it.floor);
  const quarters = [...new Set(items.filter((it) => !it.built).map((it) => it.ready))].sort();
  const built = items.some((it) => it.built);
  const ready = [
    ...(built ? ['готовые — в сданных домах, ключи после сделки'] : []),
    ...(quarters.length ? [`сдача — ${list(quarters.map(quarterText))}`] : []),
  ].join('; ');
  const views = (Object.keys(VIEW_TEXT) as (keyof typeof VIEW_BIT)[])
    .map((v) => [v, items.filter((it) => it.vw & (1 << VIEW_BIT[v])).length] as const)
    .filter(([, n]) => n > 0)
    .map(([v, n]) => `${pl(n, FLAT)} с окнами ${VIEW_TEXT[v]}`);
  const far = items.filter((it) => it.hz > 50).length;
  const feat = (f: keyof typeof FEATURE_BIT) => items.filter((it) => it.ft & (1 << FEATURE_BIT[f])).length;
  const feats = [
    feat('terrace') ? `${pl(feat('terrace'), FLAT)} с террасой` : '',
    feat('garden') ? `${pl(feat('garden'), FLAT)} с садом на первом этаже` : '',
    feat('highCeiling') ? `${pl(feat('highCeiling'), FLAT)} с высокими потолками` : '',
    feat('twoBaths') ? `${pl(feat('twoBaths'), FLAT)} с двумя санузлами и больше` : '',
    feat('windowsTwoSides') ? `${pl(feat('windowsTwoSides'), FLAT)} с окнами на две стороны` : '',
    feat('cornerGlazing') ? `${pl(feat('cornerGlazing'), FLAT)} с угловым остеклением` : '',
    feat('masterBedroom') ? `${pl(feat('masterBedroom'), FLAT)} с мастер-спальней` : '',
    feat('walkInCloset') ? `${pl(feat('walkInCloset'), FLAT)} с гардеробной` : '',
  ].filter(Boolean);
  const euro = items.filter((it) => it.euro).length;
  const lv = items.map((it) => viewOf(it.id));
  const living = lv.map((v) => v.areaLiving);
  const kitchen = lv.flatMap((v) => (v.areaKitchen === null ? [] : [v.areaKitchen]));
  return {
    types: list(types),
    area: areas.length ? areaRange(Math.min(...areas), Math.max(...areas)) : '',
    floors: floors.length ? span(Math.min(...floors), Math.max(...floors)) : '',
    plans: new Set(items.map((it) => viewOf(it.id).plan.floorPlanId)).size,
    euro,
    ready,
    views: [...views, ...(far ? [`из ${pl(far, ['квартиры', 'квартир', 'квартир'])} вид открывается дальше чем на 5 км`] : [])].join(', '),
    feats: list(feats),
    living: living.length ? areaRange(Math.min(...living), Math.max(...living)) : '',
    kitchen: kitchen.length ? areaRange(Math.min(...kitchen), Math.max(...kitchen)) : '',
    /** Квартир с кухней-гостиной (кухня в общей комнате) */
    open: lv.length - kitchen.length,
  };
}

/** «жилая — 18–24 м², кухни — 9,8–12 м², у 3 квартир кухня-гостиная» */
function roomsLine(s: ReturnType<typeof summary>): string {
  const parts = [
    s.living ? `жилая площадь — ${s.living}` : '',
    s.kitchen ? `кухни — ${s.kitchen}` : '',
    s.open ? `${s.kitchen ? `у ${pl(s.open, ['квартиры', 'квартир', 'квартир'])} ` : ''}кухня-гостиная` : '',
  ].filter(Boolean);
  return parts.join(', ');
}

/**
 * Абзац «как пользоваться» — один на все страницы с фильтром: гейт uniqueness вычитает шинглы, общие для больше чем
 * половины страниц, так что шаблонный абзац не делает подборки похожими, а варианты по группам фильтра — делали бы
 * (у «1-комнатных» и «семейной» одинаковые группы). Фразы H1 подборки в нём нет ([kw-stuff]).
 */
const HOW =
  'Фильтр над списком сужает выдачу по комнатам, цене, площади, этажу, виду из окон и признакам планировки; выбранное попадает в адрес страницы — подборкой можно поделиться ссылкой. Забронированные квартиры в выдаче скрыты — их показывает переключатель «Показать забронированные» в группе «Бронь». Карточка ведёт на страницу квартиры с планом, схемой этажа и расчётом платежа.';

/** Своё у вложенной выборки (ревью r1 spec P1-2): типы — у подборок не по комнатам, просторные — у семейной */
export interface TextOptions {
  /** Разбивка по типам квартир («12 студий, 40 однокомнатных…») — подборка не по комнатам (терраса, срок, семейная) */
  types?: boolean;
  /** Планировки — по площади от большей, а не по частоте (подборка по признаку или бюджету: площадь важнее частоты) */
  spacious?: boolean;
}

/** Планировок в списке B19: остальные — в фильтре или группах выше (13 позиций абзацем не читались, ревью r3 design P2-13) */
const PLANS_SHOWN = 5;

/**
 * Планировки выдачи списком — 5 самых частых: «2-комн. (евро-3) · 64,8 м² — 5 квартир, этажи 2–8» (своё у каждой
 * подборки); withZhk — с именем ЖК (подборки по всем ЖК); spacious — по площади, от большей; rest — где остальные
 */
function plansList(items: readonly Item[], rest: string, withZhk = false, spacious = false, byCount = false): PlansList {
  const by = new Map<string, { title: string; n: number; floors: number[]; area: number }>();
  for (const it of items) {
    const v = viewOf(it.id);
    const t = planView(v.plan.floorPlanId).titleShort;
    const x = by.get(v.plan.floorPlanId) ?? { title: withZhk ? `«${v.zhk.name}», ${t}` : t, n: 0, floors: [] as number[], area: it.area };
    x.n++;
    x.floors.push(it.floor);
    by.set(v.plan.floorPlanId, x);
  }
  const all = [...by.values()].sort((a, b) => (spacious ? b.area - a.area : b.n - a.n) || b.n - a.n);
  const more = all.length - PLANS_SHOWN;
  return {
    items: all.slice(0, PLANS_SHOWN).map((p) => {
      const floors = p.floors.length > 1 ? `этажи ${span(Math.min(...p.floors), Math.max(...p.floors))}` : `этаж ${p.floors[0]}`;
      // «·» не начинает строку ([sep-lead] 320–390); перед «—» — то же в CatalogBlocks (после типографа). byCount (T04) —
      // число впереди: строки выборок ЖК (T05) не повторяются на T04 слово в слово ([text] ЖК × тип ≥ 0,6, ревью r3)
      return byCount ? `${pl(p.n, FLAT)}\u00a0— ${glue(p.title)}, ${floors}` : `${glue(p.title)}\u00a0— ${pl(p.n, FLAT)}, ${floors}`;
    }),
    ...(more > 0 ? { more: `ещё ${pl(more, FORMS.layout)} — ${rest}` } : {}),
  };
}

/** Список планировок B19 под абзацем `after` (индекс в paragraphs) */
export interface PlansList {
  items: string[];
  /** «ещё 8 планировок — в фильтре выше» */
  more?: string;
}

export interface CatalogText {
  title: string;
  paragraphs: string[];
  /** Планировки списком — после абзаца с индексом `after` */
  plans?: PlansList & { after: number };
}

/** B19 страницы ЖК (T04, T05): free — свободные лоты пресета; filter — есть фильтр (не малый остаток) */
export function zhkText(
  z: ZhkView,
  free: readonly Item[],
  typeLabel: string | undefined,
  filter: boolean,
  o: TextOptions = {},
): CatalogText {
  const s = summary(free);
  const korpus = [...new Set(free.map((it) => it.korpus))].sort((a, b) => a - b);
  const heights = [...new Set(free.map((it) => it.floors))].sort((a, b) => a - b);
  const place = z.seo.place.text;
  const what = typeLabel ? typeLabel.toLowerCase() : 'квартиры';
  const ceiling = span(z.ceiling[0], z.ceiling[1], dec);
  if (typeLabel) {
    // T05: своё у выборки — площади комнат, этажи и сроки, планировки; место, корпуса, отделка — в тексте T04
    const rooms = roomsLine(s);
    const lead = [
      `${pl(free.length, FLAT)} площадью ${s.area}${rooms ? `: ${rooms}` : ''}.`,
      ...(o.types && s.types ? [`По типам — ${s.types}.`] : []),
      // «готовые — в сданных домах» у сданного ЖК — слова T04, у выборки — только этажи
      `Этажи — ${s.floors}${s.ready && !free.every((it) => it.built) ? `; ${s.ready}` : ''}.`,
    ];
    return {
      // без имени ЖК и «что в продаже»: эти слова — у H1 и текста T04, выборки ЖК отличались бы одним числом
      title: `${typeLabel}: планировки и этажи`,
      paragraphs: [
        ...lead,
        `В выдаче ${pl(s.plans, FORMS.layout)}${s.euro ? `, из них ${pl(s.euro, FLAT)} в евроформате — с кухней-гостиной` : ''}; ${o.spacious ? 'по площади, от большей' : 'чаще всего'}:`,
        ...(s.views ? [`Вид из окон — оценка по рельефу: ${s.views}.`] : []),
        ...(s.feats ? [`Среди свободных — ${s.feats}.`] : []),
        ...(filter ? [HOW] : []),
      ],
      plans: { after: lead.length, ...plansList(free, filter ? 'в фильтре выше' : 'в списке выше', false, o.spacious) },
    };
  }
  return {
    title: `Что в продаже в ЖК «${z.name}»`,
    paragraphs: [
      `«${z.name}» ${z.seo.place.prep} — ${place}, ${z.km} км от МКАД. Сейчас в продаже ${pl(free.length, FLAT)} площадью ${s.area}: ${s.types}.`,
      `${what[0]?.toUpperCase()}${what.slice(1)} — в ${pl(korpus.length, ['корпусе', 'корпусах', 'корпусах'])} высотой ${list(heights.map(String))} этажей, на этажах ${s.floors}; ${s.ready}. Отделка — ${FINISH_LABELS[z.finish].toLowerCase()}, потолки ${ceiling} м.`,
      // малый остаток — тоже со списком: группы выше — карточки по спальням, список — планировки с числом и этажами
      // (у sg и sl без него было 121–125 слов при норме ≥ 150, ревью r3 spec P2-6)
      `В выдаче ${pl(s.plans, FORMS.layout)}${s.euro ? `, из них ${pl(s.euro, FLAT)} в евроформате — с кухней-гостиной` : ''}; чаще всего:`,
      ...(s.views ? [`Вид из окон — оценка по рельефу: ${s.views}.`] : []),
      ...(s.feats ? [`Среди свободных — ${s.feats}.`] : []),
      ...(filter ? [HOW] : []),
    ],
    plans: { after: 2, ...plansList(free, filter ? 'в фильтре выше' : 'в списке выше', false, false, true) },
  };
}

/** B19 каталога и подборок (T15, T16): по ЖК выдачи */
export function portfolioText(
  free: readonly Item[],
  order: readonly ProjectId[],
  typeLabel: string | undefined,
  o: TextOptions = {},
): CatalogText {
  const s = summary(free);
  const per = order
    .map((id) => ({ z: zhkById(id), items: free.filter((it) => it.zhk === id) }))
    .filter((x): x is { z: ZhkView; items: Item[] } => !!x.z && x.items.length > 0)
    .map(({ z, items }) => {
      const t = summary(items);
      return `«${z.name}» ${z.seo.place.prep} — ${pl(items.length, FLAT)} площадью ${t.area}, этажи ${t.floors}; ${t.ready}. Отделка — ${FINISH_LABELS[z.finish].toLowerCase()}, до МКАД — ${z.km} км.`;
    });
  if (typeLabel) {
    // T16: строки ЖК — в таблице «Сравнение ЖК» этой же страницы; в тексте — площади комнат и планировки подборки
    const rooms = roomsLine(s);
    const lead = [
      `Сейчас в продаже ${pl(free.length, FLAT)} площадью ${s.area} в ${pl(per.length, ['жилом комплексе', 'жилых комплексах', 'жилых комплексах'])} в Подмосковье${rooms ? `; ${rooms}` : ''}. Этажи — ${s.floors}${s.ready ? `; ${s.ready}` : ''}.`,
      ...(o.types && s.types ? [`По типам — ${s.types}.`] : []),
    ];
    return {
      title: `${typeLabel}: где и сколько`,
      paragraphs: [
        ...lead,
        `Всего в выдаче ${pl(s.plans, FORMS.layout)}${s.euro ? `, ${pl(s.euro, FLAT)} — в евроформате` : ''}; ${o.spacious ? 'по площади, от большей' : 'чаще всего встречаются'}:`,
        ...(s.views ? [`Вид из окон — оценка по рельефу: ${s.views}.`] : []),
        ...(s.feats ? [`Среди свободных — ${s.feats}.`] : []),
        HOW,
      ],
      plans: { after: lead.length, ...plansList(free, 'в фильтре выше', true, o.spacious) },
    };
  }
  return {
    title: 'Квартиры в жилых комплексах «Окоёма»',
    paragraphs: [
      `Сейчас в продаже ${pl(free.length, FLAT)} площадью ${s.area} в ${pl(per.length, ['жилом комплексе', 'жилых комплексах', 'жилых комплексах'])} в Подмосковье: ${s.types}.`,
      ...per,
      `Всего в выдаче ${pl(s.plans, FORMS.layout)}${s.euro ? `, ${pl(s.euro, FLAT)} — в евроформате` : ''}.`,
      ...(s.views ? [`Вид из окон — оценка по рельефу: ${s.views}.`] : []),
      ...(s.feats ? [`Среди свободных — ${s.feats}.`] : []),
      HOW,
    ],
  };
}
