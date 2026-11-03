// Реестр опубликованного (D79, 50 §50.3; порт lib/published «Сажени» 🔧): один список для getStaticPaths, sitemap,
// /karta-sayta/, меню, футера, llms.txt, templates.json и гейтов. Публикацию решают гейты маршрута на asOf, а не
// наличие файла страницы: `[route-contract]` сверяет dist с этим списком. Источники — lib/catalog через адаптер
// каркаса (ЖК, очереди, гейты, планировки, лоты, корпуса, акции), seo/landings.json (T05, T05t, T16).
// TODO(content): T21p, T22 новости, T23a статьи — из content collections (content, фаза 1).
// Голый Node (скрипты гейтов): относительные импорты с .ts, без алиасов.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GALLERY_MIN, ZHK, galleryCount } from '../components/layout/chrome-data.ts';
import { getCatalog } from './catalog/load.ts';
import { lotView, lotsOf, plansOf, publishedOffers } from './catalog/indexes.ts';
import type { ZhkView } from '../types/catalog.ts';
import {
  COMPANY,
  LEGAL,
  SERVICE,
  WAYS,
  route,
  url,
  type CompanyPage,
  type Ix,
  type LegalDoc,
  type ServicePage,
  type Sitemap,
  type Way,
} from './routes.ts';

export interface Pub {
  path: string;
  t: string;
  ix: Ix;
  sm?: Sitemap;
  /** Путь canonical: у i и n — свой, у c — планировка или её 301-цель */
  canonical: string;
  /** Подпись в меню, крошках и /karta-sayta/ */
  label: string;
  parent?: string;
  /** Максимум дат источников страницы (D93); нет источника — нет lastmod */
  lastmod?: string;
  ctx: { zhk?: ZhkView['id'] } & Record<string, unknown>;
}

export const LABELS = {
  T01: 'Главная',
  T02: 'Жилые комплексы',
  T15: 'Квартиры',
  T17: 'Как купить',
  T19: 'Акции',
  T21: 'Новости',
  T23: 'Журнал',
  T24: 'Ход строительства',
  T25: 'Коммерческая недвижимость',
  T26: 'Паркинг и кладовые',
  T28: 'Правовая информация',
} as const;
export const COMPANY_LABELS: Record<CompanyPage, string> = {
  'o-kompanii': 'О компании',
  'o-proekte': 'О проекте',
  dokumenty: 'Документы',
  kontakty: 'Контакты',
  'zapis-na-prosmotr': 'Запись на показ',
  partneram: 'Агентам и брокерам',
  vladelcam: 'Владельцам',
  faq: 'Вопросы и ответы',
  'karta-sayta': 'Карта сайта',
};
export const WAY_LABELS: Record<Way, string> = {
  ipoteka: 'Ипотека',
  'semeynaya-ipoteka': 'Семейная ипотека',
  rassrochka: 'Рассрочка',
  'trade-in': 'Обмен квартиры (трейд-ин)',
  eskrou: 'Эскроу',
  bronirovanie: 'Бронирование',
  distancionno: 'Купить дистанционно',
};
export const LEGAL_LABELS: Record<LegalDoc, string> = {
  politika: 'Политика обработки персональных данных',
  'soglasie-pd': 'Согласие на обработку персональных данных',
  'soglasie-reklama': 'Согласие на получение рекламы',
  cookies: 'Файлы cookie',
  dostupnost: 'Доступность',
};
export const SERVICE_LABELS: Record<ServicePage, string> = { izbrannoe: 'Избранное', sravnenie: 'Сравнение', spasibo: 'Заявка принята' };
/** Подборки T05, T05t, T16: подписи меню, крошек и /karta-sayta/ (тексты H1 — 50 §50.8, meta()) */
export const FACET_LABELS: Record<string, string> = {
  studii: 'Студии',
  '1-komnatnye': '1-комнатные квартиры',
  '2-komnatnye': '2-комнатные квартиры',
  '3-komnatnye': '3-комнатные квартиры',
  '4-komnatnye': '4-комнатные квартиры',
  penthausy: 'Пентхаусы',
  's-terrasoy': 'Квартиры с террасой',
  's-otdelkoy': 'Квартиры с отделкой',
  's-patio': 'Квартиры с патио',
  dvuhurovnevye: 'Двухуровневые квартиры',
  gotovye: 'Готовые квартиры',
  'pod-semeynuyu-ipoteku': 'Квартиры под семейную ипотеку',
  's-vysokimi-potolkami': 'Квартиры с высокими потолками',
  taunhausy: 'Таунхаусы',
};
export const facetLabel = (facet: string) =>
  FACET_LABELS[facet] ?? (/^sdacha-(\d{4})$/.exec(facet) ? `Сдача в ${facet.slice(7)} году` : facet);

/** Разделы ЖК: подписи подменю (20 §20.2.5) */
export const ZHK_SECTION_LABELS = {
  T03: 'Обзор',
  T04: 'Квартиры',
  T06: 'Планировки',
  T09: 'Шахматка',
  T10: 'Генплан',
  T11: 'Стройка',
  T12: 'Локация',
  T13: 'Галерея',
  T14: 'Документы',
} as const;

function pub(t: string, path: string, label: string, ctx: Pub['ctx'] = {}, parent?: string): Pub {
  const r = route(t);
  return { path, t, ix: r.ix, sm: r.sm, canonical: path, label, parent: parent ?? r.parent, ctx };
}

/** Посадочные D94 на эталонной эпохе — seo/landings.json (data, D108) */
interface LandingRow {
  path: string;
  t: 'T05' | 'T05t' | 'T16';
  zhk?: ZhkView['id'];
  facet: string;
}
// путь — от import.meta.url; в бандле Astro (там он указывает на чанк) — от cwd site/, как lib/catalog/load.ts
const here = fileURLToPath(new URL('../../seo/', import.meta.url));
const SEO_DIR = existsSync(join(here, 'landings.json')) ? here : join(process.env.OKOEM_SITE_DIR ?? process.cwd(), 'seo');
const landingRows = (): LandingRow[] => (JSON.parse(readFileSync(join(SEO_DIR, 'landings.json'), 'utf8')) as { pages: LandingRow[] }).pages;

/** Страницы ЖК по гейтам 50 §50.3 (на сайте ВЛ = vl-1, D82) */
function zhkPages(z: ZhkView, rows: readonly LandingRow[]): Pub[] {
  const ref = { slug: z.slug };
  const ctx = { zhk: z.id };
  const L = ZHK_SECTION_LABELS;
  const sale = z.saleState === 'sale' || z.saleState === 'built';
  const out = [pub('T03', url.zhk(ref), `ЖК «${z.name}»`, ctx)];
  if (sale) out.push(pub('T04', url.catalog(ref), L.T04, ctx));
  for (const r of rows.filter((x) => x.zhk === z.id)) out.push(pub(r.t, r.path, facetLabel(r.facet), { ...ctx, facet: r.facet }));
  out.push(pub('T06', url.plans(ref), L.T06, ctx));
  for (const p of plansOf(z.id)) out.push(pub('T07', p.url, p.titleShort, { ...ctx, plan: p.id }));
  if (sale)
    for (const u of lotsOf({ projectId: z.id, scope: 'pages' })) {
      const v = lotView(u);
      const label = v.kind === 'townhouse' ? `ТХ ${v.number}, блок ${v.building.n}` : `Кв. ${v.number}, корп. ${v.building.n}`;
      out.push({
        ...pub(v.kind === 'townhouse' ? 'T08t' : 'T08', v.url, label, { ...ctx, lot: v.id }),
        canonical: v.plan.url,
        lastmod: v.updatedAt,
      });
    }
  if (z.gates.chess) {
    out.push(pub('T09', url.chess(ref), L.T09, ctx));
    const houses = getCatalog().buildings.filter((b) => b.projectId === z.id && b.kind === 'house' && b.n >= 2);
    for (const b of houses)
      if (lotsOf({ buildingId: b.id }).length)
        out.push(pub('T09k', url.chess(ref, b.n), `${L.T09}, корпус ${b.n}`, { ...ctx, korpus: b.n }));
  }
  out.push(pub('T10', url.genplan(ref), L.T10, ctx)); // not-concept: ЖК без concept-статуса (vl — presale)
  if (z.gates.hod) out.push(pub('T11', url.hod(ref), L.T11, ctx));
  out.push(pub('T12', url.location(ref), L.T12, ctx));
  if (galleryCount(z.id) >= GALLERY_MIN) out.push(pub('T13', url.gallery(ref), L.T13, ctx));
  out.push(pub('T14', url.docs(ref), L.T14, ctx));
  return out;
}

function compute(): Pub[] {
  const rows = landingRows();
  const out: Pub[] = [
    pub('T01', url.home(), LABELS.T01),
    pub('T02', url.zhkList(), LABELS.T02),
    ...ZHK.flatMap((z) => zhkPages(z, rows)),
    pub('T15', url.kvartiry(), LABELS.T15),
    ...rows.filter((r) => r.t === 'T16').map((r) => pub('T16', r.path, facetLabel(r.facet), { facet: r.facet })),
    pub('T17', url.kakKupit(), LABELS.T17),
    ...WAYS.map((w) => pub('T18', url.way(w), WAY_LABELS[w])),
    pub('T19', url.akcii(), LABELS.T19),
    ...publishedOffers().map((o) => pub('T20', url.offer(o.id), o.title, { offer: o.id })),
    pub('T21', url.news(), LABELS.T21),
    pub('T23', url.journal(), LABELS.T23),
    pub('T24', url.hodHub(), LABELS.T24),
    pub('T25', url.commercial(), LABELS.T25),
    pub('T26', url.parking(), LABELS.T26),
    ...COMPANY.map((s) => pub('T27', url.company(s), COMPANY_LABELS[s])),
    pub('T28', url.legal(), LABELS.T28),
    ...LEGAL.map((d) => pub('T28d', url.legalDoc(d), LEGAL_LABELS[d])),
    ...SERVICE.map((s) => pub('T29', url.service(s), SERVICE_LABELS[s])),
  ];
  return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)); // детерминированный порядок
}

let cache: Pub[] | undefined;
/** Все опубликованные страницы (i, c, n), мемо на сборку */
export const published = (): readonly Pub[] => (cache ??= compute());
let index: Map<string, Pub> | undefined;
const byPath = () => (index ??= new Map(published().map((p) => [p.path, p])));
export const isPublished = (path: string) => byPath().has(path.split(/[?#]/)[0] ?? '');
export const pubOf = (path: string) => byPath().get(path.split(/[?#]/)[0] ?? '');
/** Ссылка только на опубликованное: иначе undefined (пункт меню не рисуем) */
export const ifPublished = (path: string) => (isPublished(path) ? path : undefined);
