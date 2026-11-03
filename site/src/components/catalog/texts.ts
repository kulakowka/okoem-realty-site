// Текст B19 выборщика из данных (20 §20.8.1 блок 8, 50 §50.13, D94 п. 5): T04 — сводка по типам ≥ 150 слов без
// рукописных; T05, T15, T16 — та же сводка + рукописный текст content (TODO(content): src/content/zhk/{slug}.md
// `landings.{tip}`, src/content/pages/kvartiry/{index,facet}.md — ≥ 80 / ≥ 150 слов). Цен в тексте нет: числа цен —
// только в [data-price] с Dz своей секции (D105), здесь — счётчики, площади, сроки, вид. Фраза H1 — не чаще 2 раз.
import { areaRange, quarterText } from '~/lib/format';
import { FEATURE_BIT, VIEW_BIT, type Item } from '~/lib/catalog/view';
import { zhkById } from '../layout/chrome-data';
import type { ProjectId, ZhkView } from '~/types/catalog';
import { FINISH_LABELS } from './labels';

type Forms = readonly [string, string, string];
const form = (n: number, f: Forms) => {
  const a = n % 10;
  const b = n % 100;
  return f[a === 1 && b !== 11 ? 0 : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 1 : 2];
};
const pl = (n: number, f: Forms) => `${n} ${form(n, f)}`;
const FLAT: Forms = ['квартира', 'квартиры', 'квартир'];
const ROOMS: readonly Forms[] = [
  ['студия', 'студии', 'студий'],
  ['однокомнатная', 'однокомнатные', 'однокомнатных'],
  ['двухкомнатная', 'двухкомнатные', 'двухкомнатных'],
  ['трёхкомнатная', 'трёхкомнатные', 'трёхкомнатных'],
];
const list = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} и ${xs.at(-1)}`);

const VIEW_TEXT: Partial<Record<keyof typeof VIEW_BIT, string>> = {
  water: 'на воду',
  forest: 'на лес',
  park: 'на парк',
  ravine: 'на овраг',
  meadow: 'на луг',
  valley: 'на долину',
};

/** Сводка по набору свободных лотов: типы, площади, сроки, корпуса, вид, особенности */
function summary(items: readonly Item[]): { types: string; area: string; ready: string; views: string; feats: string } {
  const byRooms = [0, 1, 2, 3, 4].map((r) => items.filter((it) => Math.min(it.rooms, 4) === r).length);
  const types = byRooms
    .map((n, r) => (!n ? '' : r < 4 ? pl(n, ROOMS[r] as Forms) : `${pl(n, FLAT)} с четырьмя комнатами и больше`))
    .filter(Boolean);
  const areas = items.map((it) => it.area);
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
  ].filter(Boolean);
  return {
    types: list(types),
    area: areas.length ? areaRange(Math.min(...areas), Math.max(...areas)) : '',
    ready,
    views: [...views, ...(far ? [`из ${pl(far, ['квартиры', 'квартир', 'квартир'])} вид открывается дальше чем на 5 км`] : [])].join(', '),
    feats: list(feats),
  };
}

const HOW =
  'Фильтр над выдачей сужает список по комнатам, цене, площади, этажу, виду из окон и особенностям планировки; сортировка — по цене, площади, цене метра, этажу и сроку сдачи. Каждая карточка ведёт на страницу квартиры с планом, схемой этажа и расчётом платежа.';

export interface CatalogText {
  title: string;
  paragraphs: string[];
}

/** B19 страницы ЖК (T04, T05): free — свободные лоты пресета */
export function zhkText(z: ZhkView, free: readonly Item[], typeLabel?: string): CatalogText {
  const s = summary(free);
  const korpus = [...new Set(free.map((it) => it.korpus))].sort((a, b) => a - b);
  const floors = [...new Set(free.map((it) => it.floors))].sort((a, b) => a - b);
  const place = z.seo.place.text;
  const what = typeLabel ? typeLabel.toLowerCase() : 'квартиры';
  return {
    title: typeLabel ? `${typeLabel} в ЖК «${z.name}»: что в продаже` : `Что в продаже в ЖК «${z.name}»`,
    paragraphs: [
      `«${z.name}» ${z.seo.place.prep} — ${place}, ${z.km} км от МКАД. Сейчас в продаже ${pl(free.length, FLAT)} площадью ${s.area}${typeLabel ? '' : `: ${s.types}`}.`,
      `${what[0]?.toUpperCase()}${what.slice(1)} — в ${pl(korpus.length, ['корпусе', 'корпусах', 'корпусах'])} высотой ${list(floors.map(String))} этажей; ${s.ready}. Отделка — ${FINISH_LABELS[z.finish].toLowerCase()}, потолки ${z.ceiling[0] === z.ceiling[1] ? z.ceiling[0] : `${z.ceiling[0]}–${z.ceiling[1]}`} м.`,
      ...(s.views ? [`Вид из окон — оценка по рельефу: ${s.views}.`] : []),
      ...(s.feats ? [`Среди свободных — ${s.feats}.`] : []),
      HOW,
    ],
  };
}

/** B19 каталога и подборок (T15, T16): по ЖК выдачи */
export function portfolioText(free: readonly Item[], order: readonly ProjectId[], typeLabel?: string): CatalogText {
  const s = summary(free);
  const per = order
    .map((id) => ({ z: zhkById(id), items: free.filter((it) => it.zhk === id) }))
    .filter((x): x is { z: ZhkView; items: Item[] } => !!x.z && x.items.length > 0)
    .map(({ z, items }) => {
      const t = summary(items);
      return `«${z.name}» ${z.seo.place.prep} — ${pl(items.length, FLAT)} площадью ${t.area}; ${t.ready}. Отделка — ${FINISH_LABELS[z.finish].toLowerCase()}, до МКАД — ${z.km} км.`;
    });
  return {
    title: typeLabel ? `${typeLabel}: где и сколько` : 'Квартиры в жилых комплексах «Окоёма»',
    paragraphs: [
      `Сейчас в продаже ${pl(free.length, FLAT)} площадью ${s.area} в ${pl(per.length, ['жилом комплексе', 'жилых комплексах', 'жилых комплексах'])} в Подмосковье${typeLabel ? '' : `: ${s.types}`}.`,
      ...per,
      ...(s.views ? [`Вид из окон — оценка по рельефу: ${s.views}.`] : []),
      ...(s.feats ? [`Среди свободных — ${s.feats}.`] : []),
      HOW,
    ],
  };
}
