// Самопроверка структуры фидов по спецификациям форматов (50 §50.10, D92): YRL «Яндекс Недвижимость»
// (requirements-sale-new, профиль realty) и YML «Квартиры в ЖК» (справка Вебмастера «Недвижимость»). Тот же набор
// правил гоняют vitest (feeds.test.ts) и сборка: эндпоинт с ошибкой структуры роняет build. Семантику данных
// (627 офферов, «одна правда», суффикс feedDescription) сверяют тесты и feeds-assert (qa-gates).
import { child, kids, parse, text, type XNode } from './xml.ts';

export const YRL_NS = 'http://webmaster.yandex.ru/schemas/feed/realty/2010-06';
const DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+03:00$/;
const HTTPS = /^https:\/\/[^\s"<>]+$/;
const INT = /^[1-9]\d*$/;
const NUM = /^\d+(?:\.\d+)?$/;

/** Описание ≤ 1 000 знаков (50 §50.10) */
export const DESCRIPTION_MAX = 1000;

// ── YRL ──

/** Дети <offer>: обязательность и проверка значения (null — только наличие). Порядок — как в образце 06 §6 */
export const YRL_OFFER: Record<
  string,
  { req: boolean | 'apartment' | 'townhouse' | 'unfinished'; ok?: (n: XNode) => boolean; many?: true }
> = {
  type: { req: true, ok: (n) => text(n) === 'продажа' },
  'property-type': { req: true, ok: (n) => text(n) === 'жилая' },
  category: { req: true, ok: (n) => ['квартира', 'таунхаус'].includes(text(n) ?? '') },
  url: { req: true, ok: (n) => HTTPS.test(text(n) ?? '') },
  'creation-date': { req: true, ok: (n) => DATETIME.test(text(n) ?? '') },
  'last-update-date': { req: true, ok: (n) => DATETIME.test(text(n) ?? '') },
  location: { req: true, ok: (n) => !!text(child(n, 'country')) && !!text(child(n, 'locality-name')) && !!text(child(n, 'address')) },
  'sales-agent': {
    req: true,
    ok: (n) =>
      /^\+7\d{10}$/.test(text(child(n, 'phone')) ?? '') &&
      ['застройщик', 'агентство', 'владелец'].includes(text(child(n, 'category')) ?? '') &&
      !!text(child(n, 'organization')),
  },
  'deal-status': { req: true, ok: (n) => ['214ФЗ', 'продажа от застройщика'].includes(text(n) ?? '') },
  price: { req: true, ok: (n) => INT.test(text(child(n, 'value')) ?? '') && text(child(n, 'currency')) === 'RUB' },
  area: { req: true, ok: (n) => NUM.test(text(child(n, 'value')) ?? '') && text(child(n, 'unit')) === 'кв. м' },
  'living-space': { req: false, ok: (n) => NUM.test(text(child(n, 'value')) ?? '') && text(child(n, 'unit')) === 'кв. м' },
  'kitchen-space': { req: false, ok: (n) => NUM.test(text(child(n, 'value')) ?? '') && text(child(n, 'unit')) === 'кв. м' },
  'lot-area': { req: 'townhouse', ok: (n) => NUM.test(text(child(n, 'value')) ?? '') && text(child(n, 'unit')) === 'сотка' },
  image: { req: true, many: true, ok: (n) => HTTPS.test(text(n) ?? '') },
  renovation: { req: false, ok: (n) => ['без отделки', 'предчистовая', 'чистовая', 'под ключ'].includes(text(n) ?? '') },
  description: { req: true, ok: (n) => (text(n) ?? '').length > 0 && (text(n) ?? '').length <= DESCRIPTION_MAX },
  'new-flat': { req: 'apartment', ok: (n) => text(n) === 'да' },
  rooms: { req: false, ok: (n) => INT.test(text(n) ?? '') },
  studio: { req: false, ok: (n) => text(n) === 'да' },
  floor: { req: 'apartment', ok: (n) => INT.test(text(n) ?? '') },
  'floors-total': { req: true, ok: (n) => INT.test(text(n) ?? '') },
  'ceiling-height': { req: false, ok: (n) => NUM.test(text(n) ?? '') },
  'building-name': { req: true },
  'building-section': { req: false },
  'yandex-building-id': { req: true, ok: (n) => /^\d+$/.test(text(n) ?? '') },
  'yandex-house-id': { req: true, ok: (n) => /^\d+$/.test(text(n) ?? '') },
  'building-state': { req: true, ok: (n) => ['unfinished', 'built', 'hand-over'].includes(text(n) ?? '') },
  'built-year': { req: true, ok: (n) => /^20\d{2}$/.test(text(n) ?? '') },
  'ready-quarter': { req: 'unfinished', ok: (n) => /^[1-4]$/.test(text(n) ?? '') },
};

/** Кадры ЖК после плана: 2–4 JPEG 1440w (50 §50.10) */
export const YRL_JPEG = { min: 2, max: 4 } as const;

/**
 * Ошибки структуры YRL. `coords: false` — координат быть не должно (вне prod, 50 §50.6); `prod: true` — ID Яндекса
 * ненулевые (10 §10.25: демо `'0'`, в prod ненулевой `yandex-house-id` обязателен; так же `yandex-building-id`)
 */
export function checkYrl(xml: string, o: { coords?: boolean; prod?: boolean } = {}): string[] {
  const e: string[] = [];
  let root: XNode;
  try {
    root = parse(xml);
  } catch (err) {
    return [(err as Error).message];
  }
  if (root.name !== 'realty-feed') e.push(`корень <${root.name}>, ждали <realty-feed>`);
  if (root.attrs.xmlns !== YRL_NS) e.push(`xmlns ≠ ${YRL_NS}`);
  if (!DATETIME.test(text(child(root, 'generation-date')) ?? '')) e.push('generation-date: не ISO с +03:00');
  const offers = kids(root, 'offer');
  if (!offers.length) e.push('нет <offer>');
  const ids = new Set<string>();
  for (const of of offers) {
    const id = of.attrs['internal-id'] ?? '';
    const at = `offer ${id || '?'}`;
    if (!id) e.push(`${at}: нет internal-id`);
    if (ids.has(id)) e.push(`${at}: повтор internal-id`);
    ids.add(id);
    const cat = text(child(of, 'category'));
    const state = text(child(of, 'building-state'));
    const seen = new Map<string, number>();
    for (const c of kids(of)) {
      seen.set(c.name, (seen.get(c.name) ?? 0) + 1);
      const rule = YRL_OFFER[c.name];
      if (!rule) e.push(`${at}: лишний <${c.name}>`);
      else if (rule.ok && !rule.ok(c)) e.push(`${at}: <${c.name}> = «${text(c) ?? '…'}» не по формату`);
    }
    for (const [name, rule] of Object.entries(YRL_OFFER)) {
      const need =
        rule.req === true ||
        (rule.req === 'apartment' && cat === 'квартира') ||
        (rule.req === 'townhouse' && cat === 'таунхаус') ||
        (rule.req === 'unfinished' && state === 'unfinished');
      const n = seen.get(name) ?? 0;
      if (need && !n) e.push(`${at}: нет <${name}>`);
      if (n > 1 && !rule.many) e.push(`${at}: <${name}> ×${n}`);
    }
    if (!!child(of, 'rooms') === !!child(of, 'studio') && cat === 'квартира') e.push(`${at}: нужен ровно один из <rooms>, <studio>`);
    const images = kids(of, 'image');
    if (images[0]?.attrs.tag !== 'plan') e.push(`${at}: первым — <image tag="plan">`);
    if (images.filter((i) => i.attrs.tag === 'plan').length > 1) e.push(`${at}: план — один`);
    const jpegs = images.filter((i) => i.attrs.tag !== 'plan');
    if (jpegs.length < YRL_JPEG.min || jpegs.length > YRL_JPEG.max)
      e.push(`${at}: кадров ЖК после плана ${jpegs.length}, нужно ${YRL_JPEG.min}–${YRL_JPEG.max}`);
    if (images[0]?.attrs.tag === 'plan' && !/\.png$/.test(text(images[0]) ?? '')) e.push(`${at}: план — не PNG`);
    if (jpegs.some((i) => !/\.jpe?g$/i.test(text(i) ?? ''))) e.push(`${at}: кадр ЖК — не JPEG`);
    if (o.prod)
      for (const tag of ['yandex-building-id', 'yandex-house-id'])
        if (!/^[1-9]\d*$/.test(text(child(of, tag)) ?? ''))
          e.push(`${at}: <${tag}> = «${text(child(of, tag)) ?? ''}» — в prod нужен ID Яндекса`);
    const loc = child(of, 'location');
    if (!o.coords && loc && (child(loc, 'latitude') || child(loc, 'longitude'))) e.push(`${at}: координаты вне prod`);
  }
  return e;
}

// ── YML «Квартиры в ЖК» ──

/** Параметры офферов (50 §50.10): имена — по образцу Вебмастера `seo/fixtures/yml-sample.xml` (qa-gates) */
export const YML_PARAMS = {
  zhk: ['Конверсия', 'Тип предложения', 'Рынок жилья', 'Класс жилья', 'Адрес', 'Число этажей', 'Сайт застройщика', 'Отделка'],
  group: ['Конверсия', 'Тип предложения', 'Рынок жилья', 'Число комнат', 'Площадь', 'Число объявлений'],
  plan: ['Конверсия', 'Тип предложения', 'Рынок жилья', 'Площадь', 'Число комнат', 'Этажи', 'Число объявлений'],
} as const;
const PARAM_NAMES = new Set<string>(Object.values(YML_PARAMS).flat());
const YML_NUM = /^\d+(?:\.\d+)?$/;
const YML_INT = /^\d+$/;
const FINISH_ONE = '(?:Черновая|Чистовая|Под ключ)';
/** Значения param по справке Вебмастера (`seo/fixtures/yml-sample.xml`, комментарий образца); «Этажи» — свой диапазон */
export const YML_VALUES: Readonly<Record<string, RegExp>> = {
  Конверсия: YML_NUM,
  'Тип предложения': /^Продажа$/,
  'Рынок жилья': /^(?:Первичный|Вторичный)$/,
  'Класс жилья': /^(?:Эконом|Комфорт\+?|Бизнес|Премиум|Элитный)(?:, ?(?:Эконом|Комфорт\+?|Бизнес|Премиум|Элитный))*$/,
  'Число этажей': YML_INT,
  Отделка: new RegExp(`^${FINISH_ONE}(?:, ?${FINISH_ONE})*$`),
  'Число комнат': YML_INT,
  Площадь: YML_NUM,
  'Число объявлений': YML_INT,
  Этажи: /^\d+(?:–\d+)?$/,
};
/** Категории (50 §50.10): 101 ЖК; 1 Квартира → 10–14 Студия · 1 · 2 · 3 · 4+; 2 Таунхаус */
export const YML_CATEGORIES = [
  { id: 1, name: 'Квартира' },
  { id: 10, parentId: 1, name: 'Студия' },
  { id: 11, parentId: 1, name: '1-комнатная квартира' },
  { id: 12, parentId: 1, name: '2-комнатная квартира' },
  { id: 13, parentId: 1, name: '3-комнатная квартира' },
  { id: 14, parentId: 1, name: '4-комнатная квартира и больше' },
  { id: 2, name: 'Таунхаус' },
  { id: 101, name: 'Жилой комплекс' },
] as const;
export const YML_PICTURES_MAX = 10;

/** Ошибки структуры YML; `forbid` — URL, которых в фиде быть не должно (T08 лотов, признаковые T05) */
export function checkYml(xml: string, o: { forbid?: (url: string) => boolean } = {}): string[] {
  const e: string[] = [];
  let root: XNode;
  try {
    root = parse(xml);
  } catch (err) {
    return [(err as Error).message];
  }
  if (root.name !== 'yml_catalog') e.push(`корень <${root.name}>, ждали <yml_catalog>`);
  if (!DATETIME.test(root.attrs.date ?? '')) e.push('yml_catalog@date: не ISO с +03:00');
  const shop = child(root, 'shop');
  if (!shop) return [...e, 'нет <shop>'];
  for (const n of ['name', 'company']) if (!text(child(shop, n))) e.push(`shop: нет <${n}>`);
  if (!HTTPS.test(text(child(shop, 'url')) ?? '')) e.push('shop/url: не https');
  const cur = child(shop, 'currencies');
  if (!cur || !kids(cur, 'currency').some((c) => c.attrs.id === 'RUR' && c.attrs.rate === '1')) e.push('currencies: нет RUR rate="1"');
  const cats = new Map<string, XNode>();
  for (const c of kids(child(shop, 'categories') ?? { name: '', attrs: {}, children: [] }, 'category')) {
    if (!INT.test(c.attrs.id ?? '') || cats.has(c.attrs.id ?? '')) e.push(`category id «${c.attrs.id}»: не целое или повтор`);
    cats.set(c.attrs.id ?? '', c);
  }
  for (const c of cats.values()) if (c.attrs.parentId && !cats.has(c.attrs.parentId)) e.push(`category ${c.attrs.id}: нет родителя`);
  const sets = new Map<string, XNode>();
  for (const s of kids(child(shop, 'sets') ?? { name: '', attrs: {}, children: [] }, 'set')) {
    if (!s.attrs.id || sets.has(s.attrs.id)) e.push(`set id «${s.attrs.id}»: пусто или повтор`);
    if (!text(child(s, 'name')) || !HTTPS.test(text(child(s, 'url')) ?? '')) e.push(`set ${s.attrs.id}: нужны <name> и https <url>`);
    sets.set(s.attrs.id ?? '', s);
  }
  const offersEl = child(shop, 'offers');
  const offers = offersEl ? kids(offersEl, 'offer') : [];
  if (!offers.length) e.push('нет <offer>');
  const ids = new Set<string>();
  const inSet = new Map<string, { urls: Set<string>; pictures: Set<string> }>();
  const ALLOWED = new Set(['name', 'url', 'price', 'currencyId', 'categoryId', 'set-ids', 'picture', 'description', 'param']);
  for (const of of offers) {
    const id = of.attrs.id ?? '';
    const at = `offer ${id || '?'}`;
    if (!/^[a-z0-9-]{1,80}$/.test(id) || ids.has(id)) e.push(`${at}: id пустой, не [a-z0-9-] или повтор`);
    ids.add(id);
    for (const c of kids(of)) if (!ALLOWED.has(c.name)) e.push(`${at}: лишний <${c.name}>`);
    for (const n of ['name', 'url', 'price', 'currencyId', 'categoryId', 'set-ids', 'description'])
      if (kids(of, n).length !== 1) e.push(`${at}: <${n}> ×${kids(of, n).length}, нужен 1`);
    const u = text(child(of, 'url')) ?? '';
    if (!HTTPS.test(u)) e.push(`${at}: url не https`);
    if (o.forbid?.(u)) e.push(`${at}: запрещённый url ${u}`);
    const price = child(of, 'price');
    if (!INT.test(text(price) ?? '') || (price && price.attrs.from !== undefined && price.attrs.from !== 'true'))
      e.push(`${at}: <price> — целое, from="true" или без атрибута`);
    if (text(child(of, 'currencyId')) !== 'RUR') e.push(`${at}: currencyId ≠ RUR`);
    if (!cats.has(text(child(of, 'categoryId')) ?? '')) e.push(`${at}: categoryId вне <categories>`);
    const desc = text(child(of, 'description')) ?? '';
    if (!desc || desc.length > DESCRIPTION_MAX) e.push(`${at}: description пусто или > ${DESCRIPTION_MAX}`);
    const pics = kids(of, 'picture').map((p) => text(p) ?? '');
    if (!pics.length || pics.length > YML_PICTURES_MAX) e.push(`${at}: picture ${pics.length} (1–${YML_PICTURES_MAX})`);
    if (pics.some((p) => !HTTPS.test(p))) e.push(`${at}: picture не https`);
    for (const p of kids(of, 'param')) {
      if (!PARAM_NAMES.has(p.attrs.name ?? '')) e.push(`${at}: param «${p.attrs.name}» вне YML_PARAMS`);
      if (!text(p)) e.push(`${at}: пустой param «${p.attrs.name}»`);
      const re = YML_VALUES[p.attrs.name ?? ''];
      if (re && !re.test(text(p) ?? '')) e.push(`${at}: param «${p.attrs.name}» = «${text(p)}» — не по справке`);
      if (p.attrs.unit !== undefined) e.push(`${at}: param «${p.attrs.name}» с unit — не нужен`);
    }
    for (const sid of (text(child(of, 'set-ids')) ?? '').split(',').filter(Boolean)) {
      if (!sets.has(sid)) e.push(`${at}: set-ids «${sid}» вне <sets>`);
      const bag = inSet.get(sid) ?? { urls: new Set(), pictures: new Set() };
      if (bag.urls.has(u)) e.push(`${at}: повтор url в сете ${sid}`);
      bag.urls.add(u);
      for (const p of pics) {
        if (bag.pictures.has(p)) e.push(`${at}: повтор picture в сете ${sid}: ${p}`);
        bag.pictures.add(p);
      }
      inSet.set(sid, bag);
    }
  }
  return e;
}
