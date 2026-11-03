// Планировки T06, T07 (20 §20.9, 30 §30.9.2, 50 §50.13): чистые функции над проекциями data (PlanView, ZhkView) —
// группы комнат для чипов, порядок выдачи, похожие, «Особенности», текст T06 из данных (D94 п. 5), фоны блоков.
// Числа и тексты легенды — только из данных; цены — частью Part, страница рисует их в [data-price] (D105).
import { FORMS, plural } from '../../lib/plural.ts';
import { area, fromMln } from '../../lib/format.ts';
import type { Feature, PlanView, ZhkView } from '../../types/catalog.ts';

// ── Группы комнат (чипы T06, D21: по roomsLegal; таунхаусы — отдельно) ──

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
  garden: { title: 'Свой сад', text: 'Участок у квартиры с выходом из гостиной' },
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
    add(o ? { ...FEATURE[f], title: `${FEATURE[f].title} ${area(o.area)}` } : FEATURE[f]);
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

// ── Текст T06 из данных (B19, ≥ 120 слов, D94 п. 5) ──

/** Кусок абзаца: текст или цена (страница рисует её в [data-price]) */
export type Part = string | { price: string };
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

type TextZhk = Pick<ZhkView, 'name' | 'saleState' | 'ceiling'> & { finishLabel: string };
type TextPlan = Pick<
  PlanView,
  'studio' | 'roomsLegal' | 'format' | 'euro' | 'areaNominal' | 'state' | 'priceFrom' | 'freeCount' | 'features'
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
    out.push([
      'Продажи первой очереди ещё не открыты. Квартиры начнём бронировать со старта продаж, а пока в карточках — цены, с которых он начнётся: ',
      ...(min !== null ? [{ price: fromMln(min) }, '. '] : []),
      'Записаться в демонстрационный зал можно уже сейчас — там макет, материалы отделки и вид с участка.',
    ]);
  } else {
    const free = plans.reduce((s, p) => s + p.freeCount, 0);
    const sale = plans.filter((p) => p.state === 'sale').length;
    out.push([
      `Сейчас в продаже ${plural(free, FORMS.apartment)} по ${plural(sale, ['планировке', 'планировкам', 'планировкам'])}, цены — `,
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
  if (ter || gar)
    out.push([
      `${[ter ? `Террасы есть в ${plural(ter, ['планировке', 'планировках', 'планировках'])}` : '', gar ? `${ter ? 'свой сад — в' : 'Свой сад есть в'} ${plural(gar, ['планировке', 'планировках', 'планировках'])}` : ''].filter(Boolean).join(', ')}. ` +
        'Площадь террасы и сада входит в общую с понижающим коэффициентом — он указан в экспликации.',
    ]);
  const [c1, c2] = z.ceiling;
  out.push([
    `${z.finishLabel} — в цене квартиры; потолки ${c1 === c2 ? `${dec(c1)} м` : `от ${dec(c1)} до ${dec(c2)} м`}. ` +
      'Площадь в карточке — проектная; после обмеров готового дома она может немного измениться, и тогда цену пересчитают по цене метра из договора.',
  ]);
  return out;
}

/** Слова для [words] (50 §50.13): буквенно-цифровые последовательности */
export const wordCount = (paras: readonly Para[]) =>
  paras
    .flat()
    .map((p) => (typeof p === 'string' ? p : p.price))
    .join(' ')
    .split(/[^\p{L}\d]+/u)
    .filter(Boolean).length;

// ── Фоны блоков (20 §20.0, D89 п. 4): hero — base, дальше alt/base по позиции; tint и dark — на своих блоках ──

export type Surface = 'base' | 'alt' | 'tint' | 'dark';
/** Фон блока по позиции (0 — hero) и закреплённому фону; выпавший блок сдвигает чередование */
export const surfaceAt = (i: number, fixed?: 'tint' | 'dark'): Surface => fixed ?? (i === 0 ? 'base' : i % 2 ? 'alt' : 'base');
/** Класс поверхности core: base — без класса */
export const surfaceClass = (s: Surface) => (s === 'base' ? undefined : `surface--${s}`);

/** Абзац через типограф целиком (пробелы у цен не теряются): цены — метками U+E000…U+E001, затем обратно в части */
export function typeset(para: Para, tp: (s: string) => string): Part[] {
  const prices = para.filter((p): p is { price: string } => typeof p !== 'string');
  let i = 0;
  const s = tp(para.map((p) => (typeof p === 'string' ? p : `${i++}`)).join(''));
  return s
    .split(/(\d+)/)
    .map((x, j) => (j % 2 ? (prices[Number(x)] as { price: string }) : x))
    .filter((x) => x !== '');
}
