// Новости T22 и статьи журнала T23a (D67, 50 §50.8, §50.13, 20 §20.17): запись коллекции (frontmatter NewsItem /
// GuideItem с датами от anchor + тело) → статья для страниц, ленты T21, журнала T23 и B16. Даты сдвигает легенда
// сборки (D7), заголовки и мета — {{d}} и типограф, тело — конвейер render.ts со словарём articleTokens().
// Публикация — дата ≤ asOf (как published() core); порядок ленты — свежие первыми. Голый Node (тесты).
import { expand, legend } from '../../lib/legend.ts';
import { NEWS_PAGE } from '../../lib/published.ts';
import { url } from '../../lib/routes.ts';
import { tpMeta } from '../../lib/typograf.ts';
import { getCatalog } from '../../lib/catalog/load.ts';
import type { GuideItem, NewsItem, ProjectId, Source } from '../../types/catalog.ts';
import { articleTokens } from './dict.ts';
import { renderMd, splitLead, type Rendered } from './render.ts';
import { NEWS_KINDS } from './schema.ts';
import { tpv } from './typo.ts';

export type ArticleKind = 'news' | 'guide';
type Item = NewsItem | GuideItem;

export interface Article {
  kind: ArticleKind;
  t: 'T22' | 'T23a';
  slug: string;
  url: string;
  /** title, H1, description и лид после {{d}} и tpMeta — для meta(), JSON-LD и ItemList (H1 ≠ title — zod) */
  title: string;
  h1: string;
  description: string;
  lead: string;
  /** Те же строки для страницы: tpv() — неразрывные пробелы после предлогов, перед тире и внутри имён ЖК (70 §70.17) */
  titleText: string;
  h1Text: string;
  leadText: string;
  /** ISO после сдвига легенды */
  date: string;
  updatedDate?: string;
  /** Рубрика новости (бейдж и чипы T21); у статьи — «Журнал» */
  rubric: string;
  newsKind?: NewsItem['kind'];
  projectIds: ProjectId[];
  promoId?: string;
  cover: string;
  body: Rendered;
  /** Гайд: источники чисел (≥ 1), коммерческие ссылки (≥ 2 пути ROUTES), дата рынка литералом (D7) */
  sources: Source[];
  money: string[];
  market: boolean;
  /** ЖК цен в тексте (`[data-price][data-queue]`): их Dz — в конце статьи (70 §70.3.6, D105 п. 3) */
  priced: ProjectId[];
  /** Даты версий текста `data-before`/`data-after` (D83) — конец акции статьи; страница передаёт их в Base `dates.end` */
  guards: string[];
}

/** ЖК очередей из `data-queue` цен HTML — порядок первого появления */
export function pricedZhk(html: string, cat = getCatalog()): ProjectId[] {
  const queues = [...html.matchAll(/data-queue="([^"]+)"/g)].flatMap((m) => (m[1] as string).split(' '));
  const ids = queues.map((q) => {
    const p = cat.phases.find((x) => x.id === q);
    if (!p) throw new Error(`[content] data-queue «${q}» — нет такой очереди`);
    return p.projectId;
  });
  return [...new Set(ids)];
}

/** Даты версий в HTML: только конец акции статьи — иначе предохранитель не знал бы, старт это или конец (D83) */
export function guardsOf(html: string, promoId: string | undefined, source: string, cat = getCatalog()): string[] {
  const dates = [...new Set([...html.matchAll(/data-(?:before|after)="([^"]+)"/g)].map((m) => m[1] as string))];
  const end = promoId ? cat.offers.find((o) => o.id === promoId)?.end : undefined;
  const bad = dates.filter((x) => x !== end);
  if (bad.length) throw new Error(`[content] ${source}: версии «до / после» — только по концу акции статьи, а не ${bad.join(', ')}`);
  return dates;
}

const isGuide = (d: Item): d is GuideItem => 'money' in d;
const meta = (s: string) => tpMeta(expand(s));
const view = (s: string) => tpv(expand(s));

/** Запись → статья; `source` — путь файла для ошибок сборки */
export function buildArticle(kind: ArticleKind, e: { data: Item; body: string }, source: string): Article {
  const d = e.data;
  const l = legend();
  const guide = isGuide(d) ? d : undefined;
  if ((kind === 'guide') !== !!guide)
    throw new Error(`[content] ${source}: ${kind === 'guide' ? 'статье нужны sources и money' : 'у новости нет money'}`);
  const body = renderMd(e.body, articleTokens(d), source, { sections: true });
  return {
    kind,
    t: kind === 'news' ? 'T22' : 'T23a',
    slug: d.slug,
    url: kind === 'news' ? url.newsItem(d.slug) : url.article(d.slug),
    title: meta(d.title),
    h1: meta(d.h1),
    description: meta(d.description),
    lead: meta(d.lead),
    titleText: view(d.title),
    h1Text: view(d.h1),
    leadText: view(d.lead),
    date: l.d(d.date),
    updatedDate: d.updatedDate ? l.d(d.updatedDate) : undefined,
    rubric: kind === 'news' ? NEWS_KINDS[d.kind] : 'Журнал',
    newsKind: kind === 'news' ? d.kind : undefined,
    projectIds: [...d.projectIds],
    promoId: d.promoId,
    cover: d.cover,
    body,
    sources: guide ? [...guide.sources] : [],
    money: guide ? [...guide.money] : [],
    market: !!guide?.market,
    priced: pricedZhk(body.html),
    guards: guardsOf(body.html, d.promoId, source),
  };
}

/** Опубликованные (дата ≤ asOf), свежие первыми; при равной дате — по слагу */
export function publishedArticles(all: readonly Article[], asOf = getCatalog().asOf): Article[] {
  return all.filter((a) => a.date <= asOf).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.slug < b.slug ? -1 : 1));
}

/** Страница n ленты (1 — /novosti/); по NEWS_PAGE core (> 12 — T21p `stranica-{n}/`, §4.1) */
export const newsPage = (all: readonly Article[], n: number) => all.slice((n - 1) * NEWS_PAGE, n * NEWS_PAGE);
export const newsPages = (all: readonly Article[]) => Math.max(1, Math.ceil(all.length / NEWS_PAGE));

/**
 * Раскладка первой карточки страницы ленты T21 и журнала T23 при ≥ 64em (20 §20.17 «первая на 2 колонки»): первая
 * всегда крупнее прочих — она LCP (`img[data-lcp]`, D113), — и без сирот в 3 колонках (смысл 30 §30.9.3):
 * `wide` — 2 колонки × 1 ряд, при n % 3 = 2 (и n = 1); `block` — 2 × 2, рядом две карточки столбиком, при n % 3 = 0;
 * `row` — во всю ширину (кадр на 2 колонки, текст в третьей), при n % 3 = 1.
 */
export type LeadLayout = 'wide' | 'block' | 'row';
export function leadLayout(n: number): LeadLayout | undefined {
  if (n < 1) return undefined;
  if (n === 1 || n % 3 === 2) return 'wide';
  return n % 3 === 0 ? 'block' : 'row';
}

/** Похожие: общий ЖК, затем та же рубрика, затем свежие; без самой статьи */
export function related(a: Article, all: readonly Article[], k = 3): Article[] {
  const score = (b: Article) =>
    (b.projectIds.some((p) => a.projectIds.includes(p)) ? 2 : 0) + (b.newsKind && b.newsKind === a.newsKind ? 1 : 0);
  return all
    .filter((b) => b.slug !== a.slug)
    .map((b, i) => ({ b, s: score(b), i }))
    .sort((x, y) => y.s - x.s || x.i - y.i)
    .slice(0, k)
    .map((x) => x.b);
}

/**
 * B13 статьи журнала (20 §20.17): общие ответы faq.yaml по теме статьи, без FAQPage (D89 п. 5) — самые близкие к теме,
 * не пересказ самой статьи. Ответ — ≈ 100–230 Б br HTML: у Г4 и Г5 (бюджет 25 КБ, D76) их два — место отдано «Читайте
 * также» и источникам со ссылками (ревью сайта r1 seo P2-3, P2-12; q20 «Какая отделка» повторял Г5, q25 о тарифе УК —
 * не о классе), у Г1 (бюджет с расчётом 28 КБ, D130) — три. Схема GuideItem строгая (§7.3 А1) — поля для вопросов в
 * frontmatter нет, поэтому подбор живёт здесь.
 */
export const GUIDE_FAQ: Readonly<Record<string, readonly number[]>> = {
  'semeynaya-ipoteka-s-1-oktyabrya-2026': [16, 18, 13],
  'klassy-zhilya': [12, 38],
  'otdelka-predchistovaya-chistovaya-dizaynerskaya': [24, 32],
};

/**
 * Кто проверил статью журнала (E-E-A-T, ревью сайта r1 seo P2-12): отдел или роль — без имени и без `Person` в JSON-LD
 * (D56: роли без имён), видимо в hero рядом с «Редакция «Окоёма»» и «обновлено». Схема GuideItem строгая — поля во
 * frontmatter нет, подбор живёт здесь, как GUIDE_FAQ; у каждой статьи журнала запись есть (тест).
 */
export const GUIDE_CHECKED: Readonly<Record<string, string>> = {
  'semeynaya-ipoteka-s-1-oktyabrya-2026': 'ипотечный отдел и юрист',
  'klassy-zhilya': 'служба технического надзора',
  'otdelka-predchistovaya-chistovaya-dizaynerskaya': 'служба технического надзора и юрист',
};

/**
 * Статьи с блоком расчёта `#raschet` в конце (D85 п. 6, 50 §50.13): только Г1 — список, а не признак «ссылка на
 * ипотеку»: будущая статья со ссылкой на /kak-kupit/ipoteka/ не получает расчёт и buy.css сама собой
 */
export const GUIDE_RASCHET: ReadonlySet<string> = new Set(['semeynaya-ipoteka-s-1-oktyabrya-2026']);

/** Минуты чтения: 180 слов в минуту, не меньше одной */
export const readingMinutes = (words: number) => Math.max(1, Math.round(words / 180));

export { splitLead };
