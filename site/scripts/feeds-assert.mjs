#!/usr/bin/env node
// Фиды по dist (SPEC §6.4, 50 §50.10, 10 §10.25, D92, D93). usage:
//   node scripts/feeds-assert.mjs [--dist dist-audit] [--profile realty|yml|yrl] [--mode open|closed|prod] [--site …]
//                                  [--zone <z>] [--json файл]
// Профиль realty (MVP) — оба файла: YRL /feeds/yrl-realty.xml и YML «Квартиры в ЖК» /feeds/yml-realty.xml; direct — P1.
// Правила:
//  [xml]         валидный XML (строгий разбор), корень и namespace профиля, дата генерации — эпоха T00:05+03:00
//  [yrl]         обязательные теги оффера, словари (category, deal-status, building-state, rooms/studio), план первым
//                <image tag="plan"> = /plans/{zhk}-{plan}{-m}.png ≥ 1200 px, затем 2–4 JPEG; /feeds/img/ нет;
//                creation-date T10:00:00+03:00, last-update-date = updatedAt (D93); ID Яндекса = данные
//  [yml]         категории 101 · 1 → 10–14 · 2, сеты (zhk + ЖК), офферы ЖК (≥ 4 JPEG, 8 param), строки-группы и
//                строки-планировки (D92), имена param — по seo/fixtures/yml-sample.xml; нет URL лотов, признаковых T05,
//                повтора url и picture в сете
//  [feed-url]    url и картинки есть в dist (страница шаблона, который не сдан, — предупреждение)
//  [feed-desc]   описание кончается feedDescription() побуквенно (ч. 7 ст. 28), ≤ 1000 знаков, без условий кредита
//  [feed-geo]    вне prod координат нет (D32)
//  [price-sync]  цены = данные: YRL — цена лота, YML — минимум свободных выдачи; оффер ЖК = минимум ЖК = минимум YRL;
//                значения = данные: YRL — площади (lotView: кухня и жилая из экспликации), этажность, потолок, ЖК, год
//                сдачи, building-state (50 §50.10, с прошедшим readyQuarter), факты тела описания (площадь, этаж, ЖК);
//                YML — Класс жилья, Отделка (без завышения), Число этажей, Адрес; строки — Число комнат (roomsLegal,
//                студия 0), Площадь (группа — минимум, планировка — номинал), Этажи, name; «N в продаже» и «от X» — lotStats()
//  [yrl]/[yml]   sales-agent/organization = developerName очереди, district = округ ЖК; кадры — /_astro/{slug ЖК}-… своего ЖК
//  [count-sync]  офферов YRL = свободных квартир и ТХ sale/built; «Число объявлений» = свободных выдачи
//  ревью r1·10.11: XML-декларация — encoding UTF-8; YRL — теги оффера только из контракта (50 §50.10, 10 §10.25),
//                region «Московская область», locality-name — населённый пункт (Project.feed.locality, без «г. о.»),
//                address — Project.address, building-section — корпус, renovation — словарь и отделка лота,
//                sales-agent: category «застройщик», phone — company.phone; описание — корпус, строка вида (viewLine)
//                и отделка; floors-total ТХ — уровни (LotView.levels). YML — currencies с RUR rate 1, без
//                available="false", shop/name и shop/company — company.ts; Этажи строки-планировки — этажи, занятые
//                свободными лотами (нижний — верхний + уровни − 1), как у ТХ «1–3»
//  SPEC 1.4 (своя копия правил, не побуквенное сравнение с feedDescription() data — ревью data r1 spec):
//                [feed-desc] кадры ИИ (`ai: true` манифеста media) — в описании «Изображения — визуализация.» (D137 п. 7,
//                ч. 7 ст. 28; у сданных ЖК тоже); строка солнца < 1 ч — «Без прямого солнца в марте» / «Меньше 1 ч
//                солнца в марте», «0 ч» и «0,x ч солнца» — нет (D134 п. 12); дата словами — с «года» (D135);
//                [price-sync] building-state hand-over — только при РВЭ очереди (D137 п. 7); [yrl] creation-date и
//                last-update-date = yrlDates() data (D136: время T10:00, у даты, равной эпохе, — T00:05)
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  Report,
  SITE_DIR,
  adMetaHit,
  cliArgs,
  decode,
  distMissing,
  finish,
  gateOptions,
  graphemes,
  imageSize,
  internalPath,
  loadContext,
  notReady,
  onlyGuard,
  parseXml,
  pendingAt,
  priceMatches,
  priceOfText,
  walkDist,
  xkid,
  xkids,
  xtext,
} from './seo-assert.mjs';
import { match } from '../src/lib/routes.ts';
import { parseLock } from './seo-lock.mjs';

export const YRL_NS = 'http://webmaster.yandex.ru/schemas/feed/realty/2010-06';
export const SAMPLE = join(SITE_DIR, 'seo/fixtures/yml-sample.xml');
export const ROOM_TIPS = ['studii', '1-komnatnye', '2-komnatnye', '3-komnatnye', '4-komnatnye'];
export const TIP_CATEGORY = { studii: '10', '1-komnatnye': '11', '2-komnatnye': '12', '3-komnatnye': '13', '4-komnatnye': '14' };
/** categoryId по roomsLegal: студия 10, 1–3 → 11–13, ≥ 4 → 14; ТХ — 2 */
export const categoryOf = (l) => (l.kind === 'townhouse' ? '2' : l.studio ? '10' : String(10 + Math.min(4, l.roomsLegal ?? 1)));
const GROUP_MIN = 20; // ЖК < 20 свободных — строки-планировки (D92)
const YRL_REQ = ['type', 'property-type', 'category', 'url', 'creation-date', 'last-update-date', 'location', 'sales-agent', 'deal-status', 'price', 'area', 'building-name', 'yandex-building-id', 'yandex-house-id', 'building-state', 'image', 'description']; // prettier-ignore
const YML_ZHK_PARAMS = [
  'Конверсия',
  'Тип предложения',
  'Рынок жилья',
  'Класс жилья',
  'Адрес',
  'Число этажей',
  'Сайт застройщика',
  'Отделка',
];
const YML_GROUP_PARAMS = ['Число комнат', 'Площадь', 'Число объявлений'];
const YML_PLAN_PARAMS = ['Площадь', 'Число комнат', 'Этажи', 'Число объявлений'];
const DESC_MAX = 1000;
/** Коды feeds-assert (--only сверяется с ними) */
export const CODES = ['xml', 'yrl', 'yml', 'feed-url', 'feed-desc', 'feed-geo', 'price-sync', 'count-sync'];
/** Класс жилья YML по Project.class — без завышения: «бизнес+» — «Бизнес» (своя таблица гейта, справка Вебмастера) */
export const YML_CLASS = { economy: 'Эконом', comfort: 'Комфорт', comfort_plus: 'Комфорт+', business: 'Бизнес', business_plus: 'Бизнес', premium: 'Премиум', elite: 'Элитный' }; // prettier-ignore
/** Отделка YML по finish.base (FinishId data): предчистовой в справке нет — «Черновая» (ст. 5 38-ФЗ: не завышаем) */
export const YML_FINISH = { none: 'Черновая', prefinish: 'Черновая', final: 'Чистовая', design: 'Под ключ' };
/** renovation YRL по отделке лота (словарь Вебмастера: без отделки · предчистовая · чистовая · под ключ) */
export const YRL_RENOVATION = { none: 'без отделки', prefinish: 'предчистовая', final: 'чистовая', design: 'под ключ' };
/** Теги оффера YRL по контракту (50 §50.10, 10 §10.25): прочие — лишние (ипотека, скидки — не в фиде, D85) */
const YRL_TAGS = new Set([...YRL_REQ, 'living-space', 'kitchen-space', 'lot-area', 'renovation', 'new-flat', 'studio', 'rooms', 'floor', 'floors-total', 'ceiling-height', 'building-section', 'built-year', 'ready-quarter']); // prettier-ignore
const YRL_KIDS = {
  location: new Set(['country', 'region', 'district', 'locality-name', 'address', 'latitude', 'longitude']),
  'sales-agent': new Set(['phone', 'category', 'organization', 'url']),
};
/** Регион ЖК: легенда — Подмосковье (schema/nodes.ts, address() data — та же строка) */
const REGION = 'Московская область';
/** Телефон как в фиде: «+» и цифры */
const phoneOf = (s) => `+${String(s ?? '').replace(/\D/g, '')}`;
const lc = (s) => s.charAt(0).toLowerCase() + s.slice(1);
/** XML-декларация фида: версия 1.0 и UTF-8 (сервер отдаёт charset=utf-8, D92) */
/** XML-декларация: версия 1.0, кодировка UTF-8 в любом регистре (имя кодировки по XML 1.0 — без учёта регистра) */
export const XML_DECL = /^<\?xml version=(["'])1\.0\1 encoding=(["'])[Uu][Tt][Ff]-8\2\s*\?>/;
/** Последний день квартала «2027-Q2» → «2027-06-30» */
export const quarterEnd = (q) => {
  const m = /^(\d{4})-Q([1-4])$/.exec(String(q ?? ''));
  return m ? `${m[1]}-${['03-31', '06-30', '09-30', '12-31'][Number(m[2]) - 1]}` : null;
};
/**
 * building-state YRL: hand-over — только при РВЭ очереди (D137 п. 7; прошедший readyQuarter без РВЭ — нет, как и
 * commissioned без РВЭ); constructed → built (10, feedBuildingState); иначе unfinished
 * @param {string} state
 * @param {{ date?: string } | null | undefined} rve
 */
export function buildingStateOf(state, rve) {
  if (rve?.date) return 'hand-over';
  return state === 'constructed' ? 'built' : 'unfinished';
}
/** D134 п. 12 (D66): строка солнца меньше часа — словами; null — час и больше (число, как viewLine) */
export function sunLine(/** @type {number} */ h) {
  if (h < 0.5) return 'Без прямого солнца в марте';
  if (h < 1) return 'Меньше 1 ч солнца в марте';
  return null;
}
/** «0 ч», «0,4 ч солнца» — число меньше часа цифрами (D134 п. 12) */
export const SUN_ZERO = /(?<![\d,])0(?:,\d+)? ч солнца/u;
/** Дата словами без «года» (D135: {x:text} = «1 ноября 2026 года» — и в фидах) */
export const DATE_NO_YEAR =
  /(?<!\d)\d{1,2} (?:января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря) \d{4}(?! года)/u;
/** Раскрытие кадров ИИ в описании (D137 п. 7, ч. 7 ст. 28) */
export const AI_NOTE = 'Изображения — визуализация.';
/**
 * Кадры ИИ манифеста media: основы имён файлов (`src/assets/media/…/{основа}.jpg` → `/_astro/{основа}.{хеш}.jpg`) с `ai: true`
 * @param {string} root — site/ рабочей копии
 */
export function aiStems(root) {
  const f = join(root, 'src/data/media-manifest.json');
  if (!existsSync(f)) return new Set();
  const m = JSON.parse(readFileSync(f, 'utf8'));
  const out = new Set();
  for (const e of Object.values(m))
    if (e && typeof e === 'object' && e.ai === true && typeof e.src === 'string')
      out.add(
        e.src
          .split('/')
          .pop()
          .replace(/\.[a-z0-9]+$/i, ''),
      );
  return out;
}
/** Основа имени кадра фида: `/_astro/sosnovaya-gryada-fasad.TfX_UQFE.jpg` → `sosnovaya-gryada-fasad` */
export const stemOf = (/** @type {string} */ path) => (path.split('/').pop() ?? '').replace(/\..*$/, '');
/** Первая дата пути в seo/published-urls.lock (D93 creation-date); нет lock — пусто */
export function lockDates(root) {
  const f = join(root, 'seo/published-urls.lock');
  return existsSync(f) ? parseLock(readFileSync(f, 'utf8')).entries : new Map();
}
/** «N в продаже» описания (сумма чисел фразы: «11 квартир и 2 таунхауса в продаже») и «от X» после него */
export function descStats(desc) {
  const at = desc.indexOf('в продаже');
  if (at < 0) return null;
  const clause =
    desc
      .slice(0, at)
      .split(/[.:;]\s/)
      .at(-1) ?? '';
  const nums = [...clause.matchAll(/(?<![\d,])\d+(?![\d,]|\s?м²)/g)].map((m) => Number(m[0]));
  const rest = desc.slice(at);
  const from = /от\s+\d[\d ,]*\s*(?:млн\s*)?₽/u.exec(rest)?.[0];
  return { count: nums.length ? nums.reduce((a, b) => a + b, 0) : null, price: from ? priceOfText(from) : null };
}
/** Текст фида — как tpMeta(): обычные пробелы и дефисы (50 §50.7); концовку feedDescription() сверяем в этом виде */
export const plain = (s) =>
  s
    .replace(/[\u00a0\u202f\u2009]/g, ' ')
    .replace(/\u2011/g, '-')
    .replace(/[\u00ad\u2060]/g, '');
/** Сотки участка ТХ, как в фиде: plotArea м² / 100, до сотых, запятая («3,08») */
export const sot = (/** @type {number} */ m2) => String(Math.round((m2 / 100) * 100) / 100).replace('.', ',');
const escRe = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/**
 * Факт целым словом: не часть числа или слова («корпус 1» ≠ «корпус 14», «146 м²» ≠ «1146 м²»); граница — только у края
 * факта на букве или цифре («, дом 2» после «из 4» — можно)
 */
export function wordIn(/** @type {string} */ fact, /** @type {string} */ text) {
  const W = /[\d\p{L}]/u;
  const L = W.test(fact.at(0) ?? '') ? '(?<![\\d\\p{L}])' : '';
  const R = W.test(fact.at(-1) ?? '') ? '(?![\\d\\p{L}])' : '';
  return new RegExp(`${L}${escRe(fact)}${R}`, 'u').test(text);
}
/**
 * Голова описания оффера по данным лота (D92): «{заголовок D21 через запятую}, {этаж из N | участок S сот.}, {корпус},
 * ЖК «{name}». {строка вида}. {отделка}.» — null, если данных для неё нет (заглушка без viewLine/finishLabel)
 * @param {FeedLot} lot
 */
export function descHead(lot) {
  if (!lot.title || !lot.zhkName || !lot.view || !lot.finishText) return null;
  const where =
    lot.kind === 'townhouse'
      ? `участок ${sot(lot.plot ?? 0)} сот., ${lc(lot.section)}`
      : `${lot.floor}-й этаж из ${lot.floors}, ${lc(lot.section)}`;
  return plain(`${lot.title.replace(' · ', ', ')}, ${where}, ЖК «${lot.zhkName}». ${lot.view}. ${lot.finishText}.`);
}
/** Значения param по справке Вебмастера «Недвижимость» (сверено 03.11.2026): число, словарь или строка */
const NUM = /^\d+(?:\.\d+)?$/;
const INT = /^\d+$/;
const listOf = (words) => new RegExp(`^(?:${words.join('|')})(?:, ?(?:${words.join('|')}))*$`);
export const PARAM_VALUES = {
  Конверсия: NUM,
  'Тип предложения': /^Продажа$/, // справка: Продажа · Аренда; у «Окоёма» — только продажа
  'Рынок жилья': /^(?:Первичный|Вторичный)$/,
  'Класс жилья': listOf(['Эконом', 'Комфорт\\+?', 'Бизнес', 'Премиум', 'Элитный']),
  Отделка: listOf(['Черновая', 'Чистовая', 'Под ключ']),
  Ремонт: /^(?:Косметический|Евро|Дизайнерский|Требуется)$/,
  'Число комнат': INT,
  'Число этажей': INT,
  'Число объявлений': INT,
  Этаж: INT,
  'Год постройки': INT,
  Площадь: NUM,
  'Площадь участка': NUM,
  'Минимальная ипотека': NUM,
  Широта: /^-?\d+\.\d+$/,
  Долгота: /^-?\d+\.\d+$/,
  Этажи: /^\d+(?:–\d+)?$/,
  'Сайт застройщика': /^https:\/\/\S+$/,
};

/** Имена param из образца (комментарии и значения образца — справка, имена — норма, D92) */
export function sampleParams(file = SAMPLE) {
  const { root, errors } = parseXml(readFileSync(file, 'utf8'));
  if (errors.length || !root) throw new Error(`yml-sample.xml: ${errors.join('; ')}`);
  const names = new Set();
  const walk = (n) => {
    for (const c of xkids(n)) {
      if (c.name === 'param' && c.attrs.name) names.add(c.attrs.name);
      walk(c);
    }
  };
  walk(root);
  return names;
}

/**
 * @typedef {{ id: string, kind: 'apartment' | 'townhouse', url: string, zhk: string, price: number, area: number, floor: number,
 *   buildingName: string, readyQuarter: string, roomsLegal: number | null, studio: boolean, plot: number | null, png: string,
 *   updatedAt: string, buildingState: string, dealStatus: string, salesStart?: string, yandexBuildingId?: string,
 *   yandexHouseId?: string, description: string, builtYear: string | null, zhkName?: string, floorsTotal?: number,
 *   ceiling?: number, living: number | null, kitchen: number | null, organization: string | null, district: string | null,
 *   slug: string, address: string | null, locality: string | null, section: string, renovation: string | null,
 *   view: string | null, finishText: string | null, floors?: number, title: string,
 *   dates: { creation: string, lastUpdate: string, generation: string } | null, sun: number | null }} FeedLot
 * @typedef {{ id: string, kind: 'zhk' | 'group' | 'plan', zhk: string, slug: string, zhkName: string, url: string,
 *   price: number, count: number, category?: string, png?: string, params?: Record<string, string | null>,
 *   address?: string[], rooms?: number, areaMin?: number | null, areaNominal?: number, townhouse?: boolean, levels?: number,
 *   floors?: [number, number][] }} YmlRow
 * @typedef {{ lots: FeedLot[], yml: YmlRow[], zhks: { id: string, slug: string, name: string, saleState: string }[],
 *   descZhk: (id: string) => string, company: { brand: string, legal: string, phone: string }, ai: Set<string> }} FeedExpect
 */

/**
 * Ожидания фидов из данных (data, §7.3 А2)
 * @param {any} data
 * @param {any[]} landings
 * @param {{ ai?: Set<string>, lock?: Map<string, string> }} [o] — кадры ИИ (aiStems) и lock публикации (lockDates)
 * @returns {FeedExpect}
 */
export function feedExpect(data, landings, o = {}) {
  const { idx, cat } = data;
  const lock = o.lock ?? new Map();
  const zhks = data.zhks.filter((z) => z.saleState === 'sale' || z.saleState === 'built');
  const lots = idx.lotsOf({}, cat).map((u) => {
    const v = idx.lotView(u, cat);
    const phase = cat.phases.find((p) => p.id === u.phaseId);
    const building = cat.buildings.find((b) => b.id === u.buildingId);
    const project = cat.projects.find((p) => p.id === u.projectId);
    return {
      id: v.id,
      kind: v.kind,
      url: v.url,
      zhk: v.zhk.id,
      price: v.price,
      area: v.area,
      floor: v.floor,
      buildingName: v.building.name,
      readyQuarter: v.readyQuarter,
      roomsLegal: v.roomsLegal,
      studio: v.studio,
      plot: v.plotArea,
      png: v.plan.png,
      updatedAt: v.updatedAt,
      // даты оффера — yrlDates() data (D136), firstSeen — своё чтение lock
      dates: data.yrlDates
        ? data.yrlDates({
            asOf: cat.asOf,
            statusDate: u.statusDate,
            updatedAt: v.updatedAt,
            salesStart: phase?.salesStart,
            firstSeen: lock.get(v.url),
          })
        : null,
      buildingState: buildingStateOf(phase?.state ?? 'unfinished', phase?.rve),
      // солнце в марте (D134 п. 12) — только у ветки «солнце» строки вида
      sun: v.view && data.viewLineKind?.(v.view) === 'sun' ? v.view.sunHoursMarch : null,
      builtYear: phase?.rve?.date ? String(phase.rve.date).slice(0, 4) : String(phase?.readyQuarter ?? '').slice(0, 4) || null,
      zhkName: project?.name,
      // floors-total: квартира — этажность корпуса, ТХ — уровни своего дома (data r3: LotView.levels)
      floorsTotal: v.kind === 'townhouse' ? v.levels : (v.floors ?? building?.floors),
      floors: v.floors ?? building?.floors,
      ceiling: v.ceiling ?? building?.ceiling,
      // площади — из lotView (экспликация лота), не сырые поля Unit: у части лотов кухня только в экспликации
      living: v.areaLiving ?? null,
      kitchen: v.areaKitchen ?? null,
      organization: idx.getQueueLegal?.(u.phaseId, cat)?.developerName ?? null,
      district: project?.seo?.okrug ?? null,
      slug: v.zhk.slug ?? project?.slug,
      dealStatus: phase?.contract === 'dkp' ? 'продажа от застройщика' : '214ФЗ',
      salesStart: phase?.salesStart,
      yandexBuildingId: project?.feed?.yandexBuildingId,
      yandexHouseId: building?.feed?.yandexHouseId,
      description: plain(idx.feedDescription(u, { demo: true }, cat)),
      address: project?.address ? plain(project.address) : null,
      // населённый пункт: Project.feed.locality, иначе хвост locality («…, Апрелевка»); округ — в district
      locality: project
        ? plain(
            project.feed?.locality ??
              String(project.locality ?? '')
                .split(', ')
                .at(-1) ??
              '',
          ) || null
        : null,
      section: v.building.name,
      renovation: YRL_RENOVATION[v.finish] ?? null,
      view: data.viewLine && v.view ? plain(data.viewLine(v.view)) : null,
      finishText: data.finishLabel ? plain(data.finishLabel(v.finish)) : null,
      // «4-комнатная (евро-5) · 147,8 м²» (D21) — голова описания оффера
      title: plain(v.title ?? ''),
    };
  });
  const yml = [];
  for (const z of zhks) {
    const free = idx.lotsOf({ projectId: z.id }, cat);
    const stats = idx.lotStats(free, cat);
    const p = cat.projects.find((x) => x.id === z.id);
    const houses = cat.buildings.filter(
      (b) => b.projectId === z.id && cat.phases.find((ph) => ph.id === b.phaseId)?.saleState !== 'concept',
    );
    yml.push({
      id: `zhk-${z.id}`,
      kind: 'zhk',
      zhk: z.id,
      slug: z.slug,
      zhkName: z.name,
      url: `/zhk/${z.slug}/`,
      price: stats.min,
      count: stats.count,
      params: {
        'Класс жилья': YML_CLASS[p?.class] ?? null,
        Отделка: YML_FINISH[p?.finish?.base] ?? null,
        'Число этажей': houses.length ? String(Math.max(...houses.map((b) => b.floors ?? 0))) : null,
      },
      address: [p?.address, p?.seo?.okrug].filter(Boolean),
    });
    const t05 = new Set(landings.filter((r) => r.t === 'T05' && r.zhk === z.id && ROOM_TIPS.includes(r.facet)).map((r) => r.facet));
    if (free.length >= GROUP_MIN)
      for (const tip of t05) {
        const set = idx.lotsOf({ projectId: z.id, tip }, cat);
        const s = idx.lotStats(set, cat);
        const cheapest = set.reduce((m, u) => (u.price < m.price ? u : m), set[0]);
        const png = cheapest ? `/plans/${idx.lotView(cheapest, cat).plan.floorPlanId}.png` : undefined;
        yml.push({
          id: `${z.id}-${tip}`,
          kind: 'group',
          zhk: z.id,
          slug: z.slug,
          zhkName: z.name,
          url: `/zhk/${z.slug}/kvartiry/${tip}/`,
          price: s.min,
          count: s.count,
          category: TIP_CATEGORY[tip],
          png,
          // «Число комнат» — целое, студия — 0 (yml-sample.xml); «Площадь» — минимальная выдачи
          rooms: tip === 'studii' ? 0 : Number(tip[0]),
          areaMin: s.Smin,
        });
      }
    const tipOf = (l) => (l.kind === 'townhouse' ? null : l.studio ? 'studii' : `${Math.min(4, l.roomsLegal ?? 1)}-komnatnye`);
    const plans = new Map();
    for (const u of free) {
      const v = idx.lotView(u, cat);
      const tip = tipOf(v);
      if (free.length >= GROUP_MIN && (tip === null || t05.has(tip))) continue;
      const pv = plans.has(v.plan.floorPlanId) ? null : idx.planView(v.plan.floorPlanId, cat);
      const row = plans.get(v.plan.floorPlanId) ?? {
        id: v.plan.floorPlanId,
        kind: 'plan',
        zhk: z.id,
        slug: z.slug,
        zhkName: z.name,
        url: v.plan.url,
        price: Infinity,
        count: 0,
        category: categoryOf(v),
        png: `/plans/${v.plan.floorPlanId}.png`,
        // SPEC §6.4: rooms = roomsLegal (студия — 0); площадь — номинал планировки (середина диапазона лотов)
        rooms: pv?.studio ? 0 : (pv?.roomsLegal ?? v.roomsLegal),
        areaNominal: pv && Array.isArray(pv.area) ? Math.round((pv.area[0] + pv.area[1]) / 2) : Math.round(v.area),
        townhouse: v.kind === 'townhouse',
        levels: v.levels ?? 1,
        floors: [],
      };
      row.price = Math.min(row.price, v.price);
      row.count++;
      row.floors.push([v.floor, v.levels ?? 1]);
      plans.set(v.plan.floorPlanId, row);
    }
    yml.push(...plans.values());
  }
  const company = { brand: cat.company.brand, legal: cat.company.legal?.name, phone: phoneOf(cat.company.phone) };
  return {
    lots,
    yml,
    zhks,
    descZhk: (id) => plain(idx.feedDescription(id, { demo: true }, cat)),
    company,
    ai: o.ai ?? new Set(),
  };
}

/**
 * Правила SPEC 1.4 к описанию оффера — своей копией, не feedDescription() data: кадры ИИ → «Изображения — визуализация.»
 * (D137 п. 7), солнце < 1 ч словами (D134 п. 12), даты с «года» (D135). Нарушения копятся по правилу (см. tailReport)
 * @param {string} desc
 * @param {string[]} pics — пути кадров оффера (без плана)
 * @param {{ ai: Set<string> }} exp
 * @param {number | null} [sun] — часы солнца в марте лота (ветка «солнце»)
 * @returns {string[]} правила, которые нарушены
 */
export function tailRules(desc, pics, exp, sun = null) {
  const out = [];
  const ai = pics.map(stemOf).filter((x) => exp.ai.has(x));
  if (ai.length && !desc.includes(AI_NOTE)) out.push(`кадры ИИ без «${AI_NOTE}» (D137 п. 7, ч. 7 ст. 28)`);
  const want = sun === null ? null : sunLine(sun);
  if (want && !desc.includes(want)) out.push(`солнце < 1 ч без «${want}» (D134 п. 12)`);
  else if (SUN_ZERO.test(desc)) out.push('«0 ч солнца в марте» — меньше часа словами (D134 п. 12)');
  if (DATE_NO_YEAR.test(desc)) out.push('дата словами без «года» (D135: «1 ноября 2026 года»)');
  return out;
}
/** Нарушения tailRules по правилу → одна строка на фид: число офферов и первые id (627 одинаковых строк — шум) */
function tailReport(r, at, bag) {
  for (const [rule, ids] of bag)
    r.add('feed-desc', at, `${rule}: офферов ${ids.length} (${ids.slice(0, 3).join(', ')}${ids.length > 3 ? ' …' : ''})`);
}

function checkYrl(xml, ctx, r, site, exp) {
  const at = '/feeds/yrl-realty.xml';
  const { root, errors } = parseXml(xml);
  for (const e of errors) r.add('xml', at, e);
  if (!root) return;
  if (root.name !== 'realty-feed' || root.attrs.xmlns !== YRL_NS) r.add('xml', at, `корень ≠ <realty-feed xmlns="${YRL_NS}">`);
  const gen = xtext(xkid(root, 'generation-date'));
  if (gen !== `${ctx.epoch}T00:05:00+03:00`) r.add('xml', at, `generation-date ${gen || '—'} ≠ ${ctx.epoch}T00:05:00+03:00`);
  const offers = xkids(root, 'offer');
  const byId = new Map(exp?.lots.map((l) => [l.id, l]) ?? []);
  const seen = new Set();
  const minBy = new Map();
  /** @type {Map<string, string[]>} нарушения правил SPEC 1.4 → id офферов */
  const tail = new Map();
  for (const o of offers) {
    const id = o.attrs['internal-id'];
    const here = `${at}#${id ?? `строка ${o.line}`}`;
    if (!id) r.add('yrl', here, 'нет internal-id');
    if (seen.has(id)) r.add('yrl', here, 'повтор internal-id');
    seen.add(id);
    for (const k of YRL_REQ) if (!xkid(o, k)) r.add('yrl', here, `нет <${k}>`);
    for (const c of xkids(o)) if (!YRL_TAGS.has(c.name)) r.add('yrl', here, `лишний тег <${c.name}> — нет в контракте (50 §50.10)`);
    for (const [k, allowed] of Object.entries(YRL_KIDS))
      for (const c of xkids(xkid(o, k))) if (!allowed.has(c.name)) r.add('yrl', here, `лишний тег <${k}/${c.name}>`);
    const kid = (path) => path.split('/').reduce((n, k) => xkid(n, k), o);
    for (const k of [
      'location/country',
      'location/locality-name',
      'location/address',
      'sales-agent/phone',
      'sales-agent/category',
      'sales-agent/organization',
      'price/value',
      'price/currency',
      'area/value',
      'area/unit',
    ])
      if (!xtext(kid(k))) r.add('yrl', here, `нет <${k}>`);
    if (xtext(kid('type')) !== 'продажа') r.add('yrl', here, 'type ≠ «продажа»');
    if (xtext(kid('property-type')) !== 'жилая') r.add('yrl', here, 'property-type ≠ «жилая»');
    const category = xtext(kid('category'));
    if (!['квартира', 'таунхаус'].includes(category)) r.add('yrl', here, `category «${category}» ∉ квартира, таунхаус`);
    if (!['214ФЗ', 'продажа от застройщика'].includes(xtext(kid('deal-status'))))
      r.add('yrl', here, `deal-status «${xtext(kid('deal-status'))}»`);
    const bs = xtext(kid('building-state'));
    if (!['unfinished', 'built', 'hand-over'].includes(bs)) r.add('yrl', here, `building-state «${bs}»`);
    if (bs !== 'hand-over' && (!xtext(kid('built-year')) || !xtext(kid('ready-quarter'))))
      r.add('yrl', here, 'строящийся без built-year/ready-quarter');
    if (!['RUB', 'RUR'].includes(xtext(kid('price/currency')))) r.add('yrl', here, 'price/currency ∉ RUB, RUR');
    if (xtext(kid('area/unit')) !== 'кв. м') r.add('yrl', here, 'area/unit ≠ «кв. м»');
    if (category === 'квартира' && xtext(kid('new-flat')) !== 'да') r.add('yrl', here, 'new-flat ≠ «да»');
    if (category === 'квартира' && !xtext(kid('floor'))) r.add('yrl', here, 'нет <floor>');
    const studio = xtext(kid('studio'));
    const rooms = xtext(kid('rooms'));
    if (category === 'квартира' && !rooms && studio !== '1' && studio !== 'да') r.add('yrl', here, 'нет rooms или studio');
    if (category === 'таунхаус' && (!xtext(kid('lot-area/value')) || xtext(kid('lot-area/unit')) !== 'сотка'))
      r.add('yrl', here, 'ТХ без lot-area в сотках');
    for (const k of ['creation-date', 'last-update-date'])
      if (xtext(kid(k)) && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+03:00$/.test(xtext(kid(k)))) r.add('yrl', here, `${k} не ISO с +03:00`);
    // время T10:00, у даты, равной эпохе, — T00:05 (D136)
    for (const k of ['creation-date', 'last-update-date']) {
      const v = xtext(kid(k));
      if (v && !v.endsWith('T10:00:00+03:00') && v !== `${ctx.epoch}T00:05:00+03:00`)
        r.add('yrl', here, `${k} ${v}: время не T10:00:00+03:00 (T00:05 — только у даты эпохи, D136)`);
    }
    if (xtext(kid('creation-date')).slice(0, 10) > ctx.epoch) r.add('yrl', here, 'creation-date позже эпохи');
    const lud = xtext(kid('last-update-date'));
    if (lud && gen && Date.parse(lud) > Date.parse(gen)) r.add('yrl', here, `last-update-date ${lud} позже generation-date ${gen}`);
    if (xtext(kid('creation-date')) && lud && Date.parse(xtext(kid('creation-date'))) > Date.parse(lud))
      r.add('yrl', here, 'creation-date позже last-update-date');
    const phone = xtext(kid('sales-agent/phone'));
    if (phone && !/^\+7\d{10}$/.test(phone.replace(/[\s()-]/g, ''))) r.add('yrl', here, `sales-agent/phone «${phone}» — не +7 и 10 цифр`);
    else if (phone && exp?.company?.phone && phoneOf(phone) !== exp.company.phone)
      r.add('yrl', here, `sales-agent/phone «${phone}» ≠ company.phone ${exp.company.phone}`);
    if (xtext(kid('sales-agent/category')) && xtext(kid('sales-agent/category')) !== 'застройщик')
      r.add('yrl', here, `sales-agent/category «${xtext(kid('sales-agent/category'))}» ≠ «застройщик» (organization — застройщик очереди)`);
    if (xtext(kid('location/region')) !== REGION)
      r.add('yrl', here, `location/region «${xtext(kid('location/region')) || '—'}» ≠ «${REGION}»`);
    const locality = xtext(kid('location/locality-name'));
    if (/г\.\s?о\.|городской округ/u.test(locality)) r.add('yrl', here, `locality-name «${locality}» — округ, не населённый пункт`);
    const reno = xtext(kid('renovation'));
    if (reno && !Object.values(YRL_RENOVATION).includes(reno)) r.add('yrl', here, `renovation «${reno}» — не по словарю Вебмастера`);
    // [feed-geo]
    if (ctx.mode !== 'prod' && (xkid(xkid(o, 'location'), 'latitude') || xkid(xkid(o, 'location'), 'longitude')))
      r.add('feed-geo', here, 'координаты вне prod');
    // картинки
    const images = xkids(o, 'image');
    const first = images[0];
    if (!first || first.attrs.tag !== 'plan') r.add('yrl', here, 'первым не <image tag="plan">');
    images.forEach((im, i) => {
      const u = xtext(im);
      const path = internalPath(u, '/', ctx.site);
      if (!path) return r.add('feed-url', here, `картинка не на ${ctx.site}: ${u}`);
      if (path.startsWith('/feeds/img/')) r.add('yrl', here, `/feeds/img/ запрещён (D92): ${path}`);
      if (i === 0 && !/^\/plans\/[a-z0-9-]+\.png$/.test(path)) r.add('yrl', here, `план не /plans/{zhk}-{plan}{-m}.png: ${path}`);
      if (i > 0 && !/\.jpe?g$/i.test(path)) r.add('yrl', here, `не JPEG: ${path}`);
      if (!site.files.has(path.slice(1))) r.add('feed-url', here, `картинки нет в dist: ${path}`, notReadyPlans(ctx, path));
      else if (i === 0) {
        const sz = imageSize(readFileSync(join(ctx.dist, path.slice(1))));
        if (!sz || sz.w < 1200) r.add('yrl', here, `PNG плана ${sz ? sz.w : '?'} px < 1200`);
      }
    });
    const jpegs = images.length - 1;
    if (jpegs < 2 || jpegs > 4) r.add('yrl', here, `JPEG ЖК ${jpegs} (2–4)`);
    // url
    const url = xtext(kid('url'));
    checkUrl(url, here, ctx, r, site, ['T08', 'T08t']);
    // описание
    const desc = xtext(kid('description'));
    checkDesc(desc, here, r, byId.get(id)?.description);
    if (exp) {
      const pics = images.slice(1).map((im) => internalPath(xtext(im), '/', ctx.site) ?? '');
      for (const rule of tailRules(desc, pics, exp, byId.get(id)?.sun ?? null)) tail.set(rule, [...(tail.get(rule) ?? []), id]);
    }
    // сверка с данными
    const lot = byId.get(id);
    if (exp && !lot) r.add('count-sync', here, 'оффер не свободный лот sale/built');
    if (lot) {
      const price = Number(xtext(kid('price/value')));
      if (price !== lot.price) r.add('price-sync', here, `цена ${price} ≠ ${lot.price}`);
      minBy.set(lot.zhk, Math.min(minBy.get(lot.zhk) ?? Infinity, price));
      if (url !== ctx.site + lot.url) r.add('yrl', here, `url ${url} ≠ ${ctx.site}${lot.url}`);
      const wantCat = lot.kind === 'townhouse' ? 'таунхаус' : 'квартира';
      if (category !== wantCat) r.add('yrl', here, `category ${category} ≠ ${wantCat}`);
      if (lot.kind === 'apartment') {
        if (lot.studio ? studio !== '1' && studio !== 'да' : Number(rooms) !== lot.roomsLegal)
          r.add('price-sync', here, `rooms ${rooms || studio} ≠ roomsLegal ${lot.studio ? 'студия' : lot.roomsLegal} (D21)`);
      }
      if (bs !== lot.buildingState) r.add('price-sync', here, `building-state ${bs} ≠ ${lot.buildingState}`);
      if (Number(xtext(kid('area/value'))) !== lot.area) r.add('price-sync', here, `area ${xtext(kid('area/value'))} ≠ ${lot.area}`);
      const living = xtext(kid('living-space/value'));
      if (living && Number(living) > Number(xtext(kid('area/value'))))
        r.add('yrl', here, `living-space ${living} > area ${xtext(kid('area/value'))}`);
      if (living && lot.living != null && Number(living) !== lot.living)
        r.add('price-sync', here, `living-space ${living} ≠ ${lot.living}`);
      const kitchen = xtext(kid('kitchen-space/value'));
      if (kitchen && lot.kitchen != null && Number(kitchen) !== lot.kitchen)
        r.add('price-sync', here, `kitchen-space ${kitchen} ≠ ${lot.kitchen}`);
      const org = xtext(kid('sales-agent/organization'));
      if (lot.organization && org && org !== lot.organization)
        r.add('yrl', here, `sales-agent/organization «${org}» ≠ застройщик очереди «${lot.organization}» (50 §50.10)`);
      const district = xtext(kid('location/district'));
      if (lot.district && district && district !== lot.district) r.add('yrl', here, `district «${district}» ≠ округ ЖК «${lot.district}»`);
      if (lot.kind === 'apartment' && lot.kitchen != null && !kitchen)
        r.add('yrl', here, `нет kitchen-space (по экспликации ${lot.kitchen})`);
      // кадры — своего ЖК: /_astro/{slug ЖК}-… (кропы media называются по слагу ЖК)
      for (const im of images.slice(1)) {
        const file = (internalPath(xtext(im), '/', ctx.site) ?? '').split('/').pop() ?? '';
        if (lot.slug && !file.startsWith(`${lot.slug}-`)) r.add('yrl', here, `кадр чужого ЖК: ${file} (ждём /_astro/${lot.slug}-…)`);
      }
      // тело описания — факты лота (концовку сверяет [feed-desc]): каждый факт — целым словом (без границ «корпус 1»
      // проходил в «корпус 14», «146 м²» — в «1146 м²»); все на месте — голова целиком, как хвост (лишний текст — ✗)
      const tailOk = desc.endsWith(lot.description ?? '');
      const body = tailOk ? desc.slice(0, desc.length - (lot.description ?? '').length) : desc;
      const facts = [
        `${String(lot.area).replace('.', ',')} м²`,
        `ЖК «${lot.zhkName}»`,
        `, ${lc(lot.section)}`,
        ...(lot.kind === 'apartment' ? [`${lot.floor}-й этаж${lot.floors ? ` из ${lot.floors}` : ''}`] : []),
        ...(lot.kind === 'townhouse' && lot.plot != null ? [`участок ${sot(lot.plot)} сот.`] : []),
        ...(lot.view ? [lot.view] : []),
        ...(lot.finishText ? [lot.finishText] : []),
      ];
      const miss = lot.zhkName ? facts.filter((f) => !wordIn(f, body)) : [];
      for (const f of miss) r.add('price-sync', here, `описание без «${f}» (данные лота)`);
      const head = descHead(lot);
      if (tailOk && !miss.length && head && body.trim() !== head) {
        const got = body.trim();
        let i = 0;
        while (i < got.length && got[i] === head[i]) i++;
        const at = (t) => `${i > 24 ? '…' : ''}${t.slice(Math.max(0, i - 24), i + 36)}`;
        r.add('price-sync', here, `голова описания «${at(got)}» ≠ «${at(head)}» (данные лота, с ${i + 1}-го знака)`);
      }
      if (lot.address && xtext(kid('location/address')) !== lot.address)
        r.add('price-sync', here, `location/address «${xtext(kid('location/address'))}» ≠ адрес ЖК «${lot.address}»`);
      if (lot.locality && locality && locality !== lot.locality)
        r.add('price-sync', here, `locality-name «${locality}» ≠ населённый пункт ЖК «${lot.locality}» (Project.feed.locality)`);
      if (xtext(kid('building-section')) && xtext(kid('building-section')) !== lot.section)
        r.add('price-sync', here, `building-section «${xtext(kid('building-section'))}» ≠ корпус лота «${lot.section}»`);
      if (reno && lot.renovation && reno !== lot.renovation)
        r.add('price-sync', here, `renovation «${reno}» ≠ отделка лота «${lot.renovation}»`);
      if (lot.zhkName && xtext(kid('building-name')) !== lot.zhkName)
        r.add('yrl', here, `building-name «${xtext(kid('building-name'))}» ≠ ЖК «${lot.zhkName}»`);
      if (lot.floorsTotal && xtext(kid('floors-total')) && Number(xtext(kid('floors-total'))) !== lot.floorsTotal)
        r.add(
          'price-sync',
          here,
          `floors-total ${xtext(kid('floors-total'))} ≠ ${lot.floorsTotal}${lot.kind === 'townhouse' ? ' (уровни ТХ, LotView.levels)' : ''}`,
        );
      if (lot.ceiling && xtext(kid('ceiling-height')) && Number(xtext(kid('ceiling-height'))) !== lot.ceiling)
        r.add('price-sync', here, `ceiling-height ${xtext(kid('ceiling-height'))} ≠ ${lot.ceiling}`);
      if (lot.builtYear && xtext(kid('built-year')) && xtext(kid('built-year')) !== lot.builtYear)
        r.add(
          'price-sync',
          here,
          `built-year ${xtext(kid('built-year'))} ≠ ${lot.builtYear} (${lot.buildingState === 'hand-over' ? 'год РВЭ' : 'год readyQuarter'})`,
        );
      if (lot.kind === 'apartment' && Number(xtext(kid('floor'))) !== lot.floor)
        r.add('yrl', here, `floor ${xtext(kid('floor')) || '—'} ≠ ${lot.floor}`);
      if (xtext(kid('deal-status')) !== lot.dealStatus) r.add('yrl', here, `deal-status ≠ ${lot.dealStatus}`);
      if (lot.dates) {
        // D136: одна функция yrlDates() data — гейт сверяет фид с ней на тех же входах (lock читает сам)
        if (xtext(kid('creation-date')) !== lot.dates.creation)
          r.add('yrl', here, `creation-date ${xtext(kid('creation-date')) || '—'} ≠ yrlDates() ${lot.dates.creation} (D136)`);
        if (lud !== lot.dates.lastUpdate) r.add('yrl', here, `last-update-date ${lud || '—'} ≠ yrlDates() ${lot.dates.lastUpdate} (D136)`);
      } else if (lud.slice(0, 10) < lot.updatedAt.slice(0, 10))
        r.add('yrl', here, `last-update-date раньше updatedAt ${lot.updatedAt} (D93)`);
      if (lot.salesStart && xtext(kid('creation-date')).slice(0, 10) < lot.salesStart)
        r.add('yrl', here, `creation-date раньше старта продаж ${lot.salesStart}`);
      if (first && internalPath(xtext(first), '/', ctx.site) !== lot.png) r.add('yrl', here, `план ${xtext(first)} ≠ ${lot.png}`);
      if (xtext(kid('yandex-building-id')) !== lot.yandexBuildingId) r.add('yrl', here, 'yandex-building-id ≠ Project.feed');
      if (xtext(kid('yandex-house-id')) !== lot.yandexHouseId) r.add('yrl', here, 'yandex-house-id ≠ Building.feed');
    }
  }
  tailReport(r, at, tail);
  if (exp) {
    const missing = exp.lots.filter((l) => !seen.has(l.id));
    if (missing.length || offers.length !== exp.lots.length)
      r.add(
        'count-sync',
        at,
        `офферов ${offers.length} ≠ свободных ${exp.lots.length}${
          missing.length
            ? `; нет ${missing
                .slice(0, 3)
                .map((l) => l.id)
                .join(', ')}${missing.length > 3 ? ' …' : ''}`
            : ''
        }`,
      );
  }
  return minBy;
}

/**
 * «Этажи» строки-планировки: этажи, занятые свободными лотами — от нижнего этажа до верхнего с уровнями (этаж + уровни − 1):
 * ТХ в 3 уровня — «1–3», двухуровневый пентхаус на 8-м — «…–9» (50 §50.10 «{a}–{b}»; толкование — inbox core)
 * @param {[number, number][]} floors [этаж, уровни]
 */
export function floorsRange(floors) {
  const lo = Math.min(...floors.map(([f]) => f));
  const hi = Math.max(...floors.map(([f, l]) => f + Math.max(1, l) - 1));
  return lo === hi ? String(lo) : `${lo}–${hi}`;
}

/** H1 страницы dist (текст без тегов, пробелы типографа — обычные) или null — страницы нет */
export function pageH1(dist, path) {
  const f = join(dist, path.replace(/^\//, ''), 'index.html');
  if (!existsSync(f)) return null;
  const m = /<h1\b[^>]*>([\s\S]*?)<\/h1>/.exec(readFileSync(f, 'utf8'));
  return m
    ? plain(decode(m[1].replace(/<[^>]+>/g, '')))
        .replace(/\s+/g, ' ')
        .trim()
    : null;
}

/** /plans/** — у plans; без сборки планов — предупреждение */
const notReadyPlans = (ctx, path) =>
  path.startsWith('/plans/') && !existsSync(join(ctx.root ?? SITE_DIR, 'src/pages/plans')) ? 'plans ещё не сдала файлы' : null;

function checkUrl(url, here, ctx, r, site, ban = []) {
  const path = internalPath(url, '/', ctx.site);
  if (!url.startsWith(`${ctx.site}/`) || !path) return r.add('feed-url', here, `url не на ${ctx.site}: ${url}`);
  const t = match(path)?.route.t ?? null;
  if (ban.length && !ban.includes(t ?? '')) return r.add('feed-url', here, `url ${path} — шаблон ${t ?? '—'}`);
  if (!site.byPath.has(path)) r.add('feed-url', here, `страницы ${path} нет в dist`, pendingAt(ctx, path));
  return t;
}

function checkDesc(desc, here, r, want) {
  if (!desc) return r.add('feed-desc', here, 'нет описания');
  if (/[\u00a0\u202f\u2009\u2011\u00ad\u2060]/.test(desc)) r.add('feed-desc', here, 'U+00A0/U+2011 в описании (tpMeta, 50 §50.7)');
  if (graphemes(desc) > DESC_MAX) r.add('feed-desc', here, `описание ${graphemes(desc)} > ${DESC_MAX}`);
  if (want && !desc.endsWith(want)) r.add('feed-desc', here, `описание не кончается feedDescription(): «…${desc.slice(-50)}» (D92)`);
  const hit = adMetaHit(desc);
  if (hit) r.add('feed-desc', here, `условия кредита /${hit}/ в описании`);
}

function checkYml(xml, ctx, r, site, exp, names, yrlMin) {
  const at = '/feeds/yml-realty.xml';
  const { root, errors } = parseXml(xml);
  for (const e of errors) r.add('xml', at, e);
  if (!root) return;
  if (root.name !== 'yml_catalog') r.add('xml', at, 'корень ≠ <yml_catalog>');
  if (root.attrs.date !== `${ctx.epoch}T00:05:00+03:00`)
    r.add('xml', at, `yml_catalog date ${root.attrs.date ?? '—'} ≠ ${ctx.epoch}T00:05:00+03:00`);
  const shop = xkid(root, 'shop');
  if (!shop) return r.add('yml', at, 'нет <shop>');
  for (const k of ['name', 'company', 'url']) if (!xtext(xkid(shop, k))) r.add('yml', at, `shop без <${k}>`);
  if (xtext(xkid(shop, 'url')) && xtext(xkid(shop, 'url')) !== `${ctx.site}/`) r.add('yml', at, `shop/url ≠ ${ctx.site}/`);
  if (exp?.company) {
    if (xtext(xkid(shop, 'name')) && xtext(xkid(shop, 'name')) !== exp.company.brand)
      r.add('yml', at, `shop/name «${xtext(xkid(shop, 'name'))}» ≠ бренд «${exp.company.brand}» (company.ts)`);
    if (xtext(xkid(shop, 'company')) && plain(xtext(xkid(shop, 'company'))) !== plain(exp.company.legal ?? ''))
      r.add('yml', at, `shop/company «${xtext(xkid(shop, 'company'))}» ≠ «${exp.company.legal}» (company.ts)`);
  }
  if (!xkids(xkid(shop, 'currencies'), 'currency').some((c) => c.attrs.id === 'RUR' && c.attrs.rate === '1'))
    r.add('yml', at, 'currencies без <currency id="RUR" rate="1">');
  // категории
  const cats = new Map(xkids(xkid(shop, 'categories'), 'category').map((c) => [c.attrs.id, c]));
  for (const id of ['101', '1', '2', '10', '11', '12', '13', '14']) if (!cats.has(id)) r.add('yml', at, `нет категории ${id}`);
  for (const id of ['10', '11', '12', '13', '14'])
    if (cats.get(id) && cats.get(id).attrs.parentId !== '1') r.add('yml', at, `категория ${id} без parentId="1"`);
  // сеты
  const sets = new Map(
    xkids(xkid(shop, 'sets'), 'set').map((s) => [s.attrs.id, { url: xtext(xkid(s, 'url')), name: xtext(xkid(s, 'name')) }]),
  );
  if (!sets.has('zhk')) r.add('yml', at, 'нет сета zhk');
  const zhkSet = new Map();
  for (const [id, s] of sets) {
    if (!s.name || !s.url) r.add('yml', at, `сет ${id} без name/url`);
    const path = internalPath(s.url, '/', ctx.site);
    if (path && /^\/zhk\/[a-z0-9-]+\/$/.test(path)) zhkSet.set(path, id);
  }
  if (exp) for (const z of exp.zhks) if (!zhkSet.has(`/zhk/${z.slug}/`)) r.add('yml', at, `нет сета ЖК /zhk/${z.slug}/`);
  // офферы
  const offers = xkids(xkid(shop, 'offers'), 'offer');
  const want = new Map(exp?.yml.map((x) => [x.id, x]) ?? []);
  const seen = new Set();
  const inSet = new Map(); // сет → Set(url | picture)
  /** @type {Map<string, string[]>} нарушения правил SPEC 1.4 → id офферов */
  const tail = new Map();
  for (const o of offers) {
    const id = o.attrs.id;
    const here = `${at}#${id ?? `строка ${o.line}`}`;
    if (!id) r.add('yml', here, 'нет id');
    if (seen.has(id)) r.add('yml', here, 'повтор id');
    seen.add(id);
    for (const k of ['name', 'url', 'price', 'currencyId', 'categoryId', 'picture', 'description'])
      if (!xtext(xkid(o, k))) r.add('yml', here, `нет <${k}>`);
    if (xtext(xkid(o, 'currencyId')) && xtext(xkid(o, 'currencyId')) !== 'RUR') r.add('yml', here, 'currencyId ≠ RUR');
    // available: нет атрибута или «true» (YML: true|false); «false», «0» и прочее — ✗ (в фиде только то, что в продаже)
    if (o.attrs.available !== undefined && o.attrs.available !== 'true')
      r.add('yml', here, `available="${o.attrs.available}": в фиде — только то, что в продаже (true или без атрибута)`);
    const price = xkid(o, 'price');
    if (price && price.attrs.from !== 'true') r.add('yml', here, 'price без from="true"');
    const params = new Map(xkids(o, 'param').map((p) => [p.attrs.name, xtext(p)]));
    for (const [n, v] of params) {
      if (!names.has(n)) r.add('yml', here, `param «${n}» нет в yml-sample.xml`);
      else if (PARAM_VALUES[n] && !PARAM_VALUES[n].test(v))
        r.add('yml', here, `param «${n}» = «${v}» — не по справке (${PARAM_VALUES[n].source})`);
      else if (!v) r.add('yml', here, `param «${n}» пустой`);
    }
    for (const n of ['Конверсия', 'Тип предложения']) if (!params.has(n)) r.add('yml', here, `нет param «${n}»`);
    if (ctx.mode !== 'prod' && (params.has('Широта') || params.has('Долгота'))) r.add('feed-geo', here, 'координаты вне prod');
    const url = xtext(xkid(o, 'url'));
    const t = url ? checkUrl(url, here, ctx, r, site) : null;
    if (t === 'T08' || t === 'T08t') r.add('yml', here, 'URL лота в YML (D92)');
    const path = internalPath(url, '/', ctx.site) ?? '';
    const tip = /^\/zhk\/[^/]+\/kvartiry\/([^/]+)\/$/.exec(path)?.[1];
    if (t === 'T05' && tip && !ROOM_TIPS.includes(tip)) r.add('yml', here, `признаковая T05 в YML: ${tip}`);
    const setIds = xtext(xkid(o, 'set-ids'))
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const isZhk = t === 'T03';
    const own = zhkSet.get(path);
    if (isZhk) {
      if (own && setIds.includes(own)) r.add('yml', here, 'оффер ЖК в своём сете');
      const slug = /^\/zhk\/([^/]+)\/$/.exec(path)?.[1];
      for (const pc of xkids(o, 'picture')) {
        const file = (internalPath(xtext(pc), '/', ctx.site) ?? '').split('/').pop() ?? '';
        if (slug && !file.startsWith(`${slug}-`)) r.add('yml', here, `picture чужого ЖК: ${file} (ждём /_astro/${slug}-…)`);
      }
      if (xtext(xkid(o, 'categoryId')) !== '101') r.add('yml', here, 'оффер ЖК: categoryId ≠ 101');
      for (const n of YML_ZHK_PARAMS) if (!params.has(n)) r.add('yml', here, `оффер ЖК без param «${n}»`);
      const pics = xkids(o, 'picture');
      if (pics.length < 4) r.add('yml', here, `оффер ЖК: picture ${pics.length} < 4`);
      for (const pc of pics) if (!/\.jpe?g$/i.test(xtext(pc))) r.add('yml', here, `picture не JPEG: ${xtext(pc)}`);
    } else {
      if (!setIds.length) r.add('yml', here, 'нет set-ids');
      for (const n of t === 'T05' ? YML_GROUP_PARAMS : YML_PLAN_PARAMS) if (!params.has(n)) r.add('yml', here, `нет param «${n}»`);
      const zhkPath = /^\/zhk\/[^/]+\//.exec(path)?.[0];
      if (zhkPath && zhkSet.get(zhkPath) && !setIds.includes(zhkSet.get(zhkPath)))
        r.add('yml', here, `не в сете своего ЖК ${zhkSet.get(zhkPath)}`);
      if (t !== 'T05' && t !== 'T07') r.add('yml', here, `строка не T05 и не T07: ${path}`);
    }
    if (xkids(o, 'picture').length > 10) r.add('yml', here, `picture ${xkids(o, 'picture').length} > 10`);
    for (const s of setIds) {
      if (!sets.has(s)) r.add('yml', here, `set-ids: нет сета ${s}`);
      const bag = inSet.get(s) ?? new Set();
      for (const v of [url, ...xkids(o, 'picture').map(xtext)]) {
        if (bag.has(v)) r.add('yml', here, `повтор в сете ${s}: ${v}`);
        bag.add(v);
      }
      inSet.set(s, bag);
    }
    for (const pc of xkids(o, 'picture')) {
      const ip = internalPath(xtext(pc), '/', ctx.site);
      if (!ip) r.add('feed-url', here, `picture не на ${ctx.site}`);
      else if (!site.files.has(ip.slice(1))) r.add('feed-url', here, `picture нет в dist: ${ip}`, notReadyPlans(ctx, ip));
    }
    // сверка с данными
    const w = want.get(id);
    if (exp && !w) r.add('yml', here, 'строки нет в ожидаемых (D92: ЖК, группы комнатных T05, планировки)');
    checkDesc(xtext(xkid(o, 'description')), here, r, w ? exp?.descZhk(w.zhk) : undefined);
    if (exp) {
      const pics = xkids(o, 'picture').map((pc) => internalPath(xtext(pc), '/', ctx.site) ?? '');
      for (const rule of tailRules(xtext(xkid(o, 'description')), pics, exp)) tail.set(rule, [...(tail.get(rule) ?? []), id]);
    }
    if (w) {
      const v = Number(xtext(price));
      if (v !== w.price) r.add('price-sync', here, `price ${v} ≠ минимум свободных ${w.price}`);
      if (w.kind !== 'zhk' && Number(params.get('Число объявлений')) !== w.count)
        r.add('count-sync', here, `Число объявлений ${params.get('Число объявлений')} ≠ ${w.count}`);
      if (w.category && xtext(xkid(o, 'categoryId')) !== w.category)
        r.add('yml', here, `categoryId ${xtext(xkid(o, 'categoryId'))} ≠ ${w.category}`);
      if (url !== ctx.site + w.url) r.add('yml', here, `url ${url} ≠ ${ctx.site}${w.url}`);
      if (w.kind === 'zhk' && yrlMin?.has(w.zhk) && yrlMin.get(w.zhk) !== v)
        r.add('price-sync', here, `оффер ЖК ${v} ≠ минимум YRL ${yrlMin.get(w.zhk)}`);
      const pic = internalPath(xtext(xkid(o, 'picture')), '/', ctx.site);
      if (w.png && pic !== w.png) r.add('yml', here, `picture ${pic} ≠ план ${w.png} (D92)`);
      for (const [n, want] of Object.entries(w.params ?? {}))
        if (want !== null && params.has(n) && params.get(n) !== want)
          r.add('price-sync', here, `param «${n}» = «${params.get(n)}» ≠ по данным «${want}»`);
      if (w.address && params.has('Адрес')) {
        const a = params.get('Адрес') ?? '';
        const miss = w.address.filter((x) => !a.includes(x));
        if (miss.length) r.add('price-sync', here, `param «Адрес» без «${miss.join('», «')}» (адрес ЖК по данным)`);
      }
      // строки-группы и планировки: Число комнат (roomsLegal, студия 0), Площадь, Этажи, name — по данным (SPEC §6.4)
      if (w.rooms !== undefined && params.has('Число комнат') && params.get('Число комнат') !== String(w.rooms))
        r.add('price-sync', here, `param «Число комнат» = «${params.get('Число комнат')}» ≠ roomsLegal ${w.rooms}`);
      const area = Number(params.get('Площадь'));
      if (w.areaMin != null && params.has('Площадь') && Math.abs(area - w.areaMin) > 0.051)
        r.add('price-sync', here, `param «Площадь» = «${params.get('Площадь')}» ≠ минимум выдачи ${w.areaMin}`);
      if (w.areaNominal != null && params.has('Площадь') && area !== w.areaNominal)
        r.add('price-sync', here, `param «Площадь» = «${params.get('Площадь')}» ≠ номинал планировки ${w.areaNominal}`);
      if (w.floors && params.has('Этажи')) {
        const want = floorsRange(w.floors);
        if (params.get('Этажи') !== want)
          r.add('price-sync', here, `param «Этажи» = «${params.get('Этажи')}» ≠ ${want} (этажи, занятые свободными лотами)`);
      }
      const name = xtext(xkid(o, 'name'));
      if (w.kind !== 'zhk' && w.zhkName && !name.endsWith(` в ЖК «${w.zhkName}»`))
        r.add('yml', here, `name «${name}» не кончается «в ЖК «${w.zhkName}»»`);
      if (w.areaNominal != null && !new RegExp(`(?<![\\d,])${w.areaNominal} м²`).test(name.replace(/\u00a0/g, ' ')))
        r.add('price-sync', here, `name «${name}» без «${w.areaNominal} м²»`);
      if (w.kind === 'group') {
        const h1 = pageH1(ctx.dist, w.url);
        if (h1 && name !== h1) r.add('yml', here, `name «${name}» ≠ H1 страницы T05 «${h1}» (50 §50.10 «{h1} в {Z}»)`);
      }
      const ds = descStats(xtext(xkid(o, 'description')));
      if (ds?.count != null && ds.count !== w.count) r.add('count-sync', here, `описание: ${ds.count} в продаже ≠ ${w.count} (lotStats)`);
      if (ds?.price && !priceMatches(ds.price, w.price)) r.add('price-sync', here, `описание: «от …» ≠ минимум ${w.price} (lotStats)`);
    }
  }
  tailReport(r, at, tail);
  if (exp) for (const id of want.keys()) if (!seen.has(id)) r.add('yml', at, `нет строки ${id}`);
}

/** @param {{ profile?: string, exp?: FeedExpect | null, names?: Set<string>, only?: string[] }} [o] */
export function run(ctx, o = {}) {
  const { profile = 'realty', exp = null, names = sampleParams(), only = [] } = o;
  const r = new Report(only);
  const files = walkDist(ctx.dist);
  const pages = files.filter((f) => f.endsWith('.html')).map((f) => `/${f.replace(/(^|\/)index\.html$/, '$1')}`);
  const site = { files: new Set(files), byPath: new Set(pages) };
  if (profile === 'direct') {
    r.add('xml', '/feeds/yrl-direct.xml', 'профиль direct — P1 (§4.2)');
    return { errors: r.errors, warnings: r.warnings, offers: 0 };
  }
  const read = (rel) => (site.files.has(rel) ? readFileSync(join(ctx.dist, rel), 'utf8') : null);
  let yrlMin = null;
  let offers = 0;
  if (profile === 'realty' || profile === 'yrl') {
    const xml = read('feeds/yrl-realty.xml');
    if (xml === null) r.add('xml', '/feeds/yrl-realty.xml', 'нет в dist', notReady(ctx, 'feeds'));
    else {
      if (!XML_DECL.test(xml)) r.add('xml', '/feeds/yrl-realty.xml', 'XML-декларация ≠ <?xml version="1.0" encoding="UTF-8"?>');
      yrlMin = checkYrl(xml, ctx, r, site, exp);
      offers += (xml.match(/<offer\b/g) ?? []).length;
    }
  }
  if (profile === 'realty' || profile === 'yml') {
    const xml = read('feeds/yml-realty.xml');
    if (xml === null) r.add('xml', '/feeds/yml-realty.xml', 'нет в dist', notReady(ctx, 'feeds'));
    else {
      if (!XML_DECL.test(xml)) r.add('xml', '/feeds/yml-realty.xml', 'XML-декларация ≠ <?xml version="1.0" encoding="UTF-8"?>');
      checkYml(xml, ctx, r, site, exp, names, yrlMin);
      offers += (xml.match(/<offer\b/g) ?? []).length;
    }
  }
  for (const f of files)
    if (/^feeds\//.test(f) && !['feeds/yrl-realty.xml', 'feeds/yml-realty.xml'].includes(f))
      r.add('xml', `/${f}`, 'лишний файл фидов (MVP — 2, D92)');
  return { errors: r.errors, warnings: r.warnings, offers };
}

/** CLI: без top-level await — иначе динамический import() модулей гейтов (pdf-check, lint-content) ждёт сам себя */
async function main() {
  const args = cliArgs(process.argv.slice(2));
  const o = gateOptions(args);
  onlyGuard('feeds-assert', o.only, CODES);
  const profile = String(args.profile ?? 'realty');
  if (!['realty', 'yml', 'yrl', 'direct'].includes(profile)) throw new Error(`--profile ${profile}`);
  if (distMissing('feeds-assert', o.dist)) return 1;
  const ctx = await loadContext(o);
  const exp = ctx.data ? feedExpect(ctx.data, ctx.landings, { ai: aiStems(o.root), lock: lockDates(o.root) }) : null;
  const res = run(ctx, { profile, exp, only: o.only });
  return finish('feeds-assert', res, args, `профиль ${profile}, офферов ${res.offers}`);
}

if (import.meta.main) main().then((code) => process.exit(code));
