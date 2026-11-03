// Реестр опубликованного (D79, 50 §50.3; порт lib/published «Сажени» 🔧): один список для getStaticPaths, sitemap,
// /karta-sayta/, меню, футера, llms.txt, templates.json и гейтов. Публикацию решают гейты маршрута на asOf, а не
// наличие файла страницы: `[route-contract]` сверяет dist с этим списком.
// TODO(data): ЖК, очереди и гейты — из lib/catalog (zhkFacts, lotsOf, landings.json); лоты, планировки, посадочные,
// акции — data; новости и статьи — content. Пока источник — фикстура каркаса (components/layout/chrome-data.ts).
import { ZHK, type ZhkChrome } from '../components/layout/chrome-data.ts';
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
  ctx: { zhk?: ZhkChrome['id'] } & Record<string, unknown>;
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

/** Страницы ЖК по гейтам 50 §50.3 (на сайте ВЛ = vl-1, D82) */
function zhkPages(z: ZhkChrome): Pub[] {
  const ref = { slug: z.slug };
  const ctx = { zhk: z.id };
  const L = ZHK_SECTION_LABELS;
  const out = [pub('T03', url.zhk(ref), `ЖК «${z.name}»`, ctx)];
  if (z.saleState === 'sale' || z.saleState === 'built') out.push(pub('T04', url.catalog(ref), L.T04, ctx));
  out.push(pub('T06', url.plans(ref), L.T06, ctx));
  if (z.gates.chess) out.push(pub('T09', url.chess(ref), L.T09, ctx));
  out.push(pub('T10', url.genplan(ref), L.T10, ctx)); // not-concept: ЖК без concept-статуса (vl — presale)
  if (z.gates.hod) out.push(pub('T11', url.hod(ref), L.T11, ctx));
  out.push(pub('T12', url.location(ref), L.T12, ctx));
  if (z.gates.gallery) out.push(pub('T13', url.gallery(ref), L.T13, ctx));
  out.push(pub('T14', url.docs(ref), L.T14, ctx));
  return out;
}

function compute(): Pub[] {
  const out: Pub[] = [
    pub('T01', url.home(), LABELS.T01),
    pub('T02', url.zhkList(), LABELS.T02),
    ...ZHK.flatMap(zhkPages),
    pub('T15', url.kvartiry(), LABELS.T15),
    pub('T17', url.kakKupit(), LABELS.T17),
    ...WAYS.map((w) => pub('T18', url.way(w), WAY_LABELS[w])),
    pub('T19', url.akcii(), LABELS.T19),
    pub('T21', url.news(), LABELS.T21),
    pub('T23', url.journal(), LABELS.T23),
    pub('T24', url.hodHub(), LABELS.T24),
    pub('T25', url.commercial(), LABELS.T25),
    pub('T26', url.parking(), LABELS.T26),
    ...COMPANY.map((s) => pub('T27', url.company(s), COMPANY_LABELS[s])),
    pub('T28', url.legal(), LABELS.T28),
    ...LEGAL.map((d) => pub('T28d', url.legalDoc(d), LEGAL_LABELS[d])),
    ...SERVICE.map((s) => pub('T29', url.service(s), SERVICE_LABELS[s])),
    // TODO(data): T05/T16 по site/seo/landings.json, T07 планировки, T08/T08t лоты, T09k корпуса, T20 акции
    // TODO(content): T21p, T22 новости, T23a статьи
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
