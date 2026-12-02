// API текстов для страниц зон (сборка, astro:content): complex — zhkText() для T03, catalog — landingText() и
// catalogText() для B19 T04/T05/T15/T16, все — faqItems() для B13 и /faq/, content — pageMeta() для T27/T28.
// Неизвестная посадочная, ЖК без текста, вопрос вне faq.yaml — ошибка сборки (`[facet-text]`, D94).
import { getCollection, getEntry } from 'astro:content';
import { PUBLIC_DEMO_AUTHOR_URL, PUBLIC_YM_ID } from 'astro:env/client';
import { SITE_DEMO } from '~/components/layout/chrome-data';
import { iconHref } from '~/components/ui/icons';
import { zhkView } from '~/lib/catalog/indexes';
import type { ZhkId } from '~/types/contracts';
import { companyTokens, type LandingRef } from './dict';
import { buildArticle, publishedArticles, type Article } from './articles';
import { buildLegalDoc, extLink, sortLegal, verifiedAt, type LegalCtx, type LegalDocView } from './legal';
import { ukRows } from './company';
import { renderMd, splitLead } from './render';
import type { Dict } from './tokens';
import {
  CATALOG_PAGE_ID,
  buildFaq,
  buildPageSections,
  buildZhkText,
  facetPageId,
  faqNumber,
  ownFaq,
  pageMetaOf,
  renderLanding,
  type FaqItem,
  type LandingText,
  type ZhkText,
} from './texts';

export type { Article, FaqItem, LandingRef, LandingText, LegalCtx, LegalDocView, ZhkText };

/** Файл текста ЖК — по слагу из данных: `zhk/{slug}.md` (D94 п. 3) */
const slugOf = (id: ZhkId) => zhkView(id).slug;

const zhkCache = new Map<ZhkId, Promise<ZhkText>>();
/** Тексты ЖК (секции B04, свои вопросы, посадочные) — один рендер на сборку */
export function zhkText(id: ZhkId): Promise<ZhkText> {
  let hit = zhkCache.get(id);
  if (!hit) {
    hit = (async () => {
      const e = await getEntry('zhk', slugOf(id));
      if (!e) throw new Error(`[content] нет src/content/zhk/${slugOf(id)}.md`);
      if (e.data.zhk !== id) throw new Error(`[content] zhk/${e.id}.md: zhk: ${e.data.zhk}, ждём ${id}`);
      return buildZhkText({ data: e.data, body: e.body ?? '' }, `zhk/${e.id}.md`);
    })();
    zhkCache.set(id, hit);
  }
  return hit;
}

/** Текст посадочной (строка landings.json): T05/T05t — из zhk/{slug}.md, T16 — из pages/kvartiry/{facet}.md */
export async function landingText(ref: LandingRef): Promise<LandingText> {
  if (ref.t !== 'T16') {
    if (!ref.zhk) throw new Error(`[facet-text] ${ref.t} ${ref.facet}: нет zhk`);
    const text = (await zhkText(ref.zhk)).landings[ref.facet as keyof ZhkText['landings']];
    if (!text) throw new Error(`[facet-text] нет landings.${ref.facet} в zhk/${slugOf(ref.zhk)}.md`);
    return text;
  }
  const id = facetPageId(ref.facet);
  const e = await getEntry('pages', id);
  if (!e?.body) throw new Error(`[facet-text] нет src/content/pages/${id}.md`);
  return renderLanding(e.body, ref, `pages/${id}.md`);
}

const facetFaqCache = new Map<string, Promise<FaqItem[]>>();
/**
 * Свои вопросы посадочной (`faq` в pages/kvartiry/{facet}.md, ≤ 2; T05 — по типу, T16 — по фасету, `sdacha-{yyyy}` —
 * общий `sdacha`): B13 T05/T16 ставит их перед общими (`<Faq facet>`). Фасета без файла или без вопросов — пусто
 */
export function facetFaq(facet: string): Promise<FaqItem[]> {
  let hit = facetFaqCache.get(facet);
  if (!hit) {
    hit = (async () => {
      const id = facetPageId(facet);
      const e = await getEntry('pages', id);
      return ownFaq(e?.data.faq ?? [], companyTokens(), `facet-${facet}`, `pages/${id}.md`);
    })();
    facetFaqCache.set(facet, hit);
  }
  return hit;
}

/** Текст T15 `/kvartiry/` (50 §50.13: ≥ 150 рукописных слов) */
export async function catalogText(): Promise<LandingText> {
  const e = await getEntry('pages', CATALOG_PAGE_ID);
  if (!e?.body) throw new Error(`[content] нет src/content/pages/${CATALOG_PAGE_ID}/index.md`);
  const r = renderMd(e.body, companyTokens(), `pages/${CATALOG_PAGE_ID}/index.md`);
  return { ...r, ...splitLead(r.html) };
}

let faqAll: Promise<FaqItem[]> | undefined;
/** Ответы FAQ: все (по номерам) или выбранные `[3, 12, 20]` в заданном порядке */
export async function faqItems(ns?: readonly number[]): Promise<FaqItem[]> {
  faqAll ??= getCollection('faq').then((es) => buildFaq(es.map((e) => e.data)));
  const all = await faqAll;
  if (!ns) return all;
  return ns.map((k) => {
    const hit = all.find((i) => faqNumber(i.id) === k);
    if (!hit) throw new Error(`[content] нет вопроса q${k} в faq.yaml`);
    return hit;
  });
}

/**
 * Мета и лид страницы T27/T28 из pages/{id}.md (50 §50.8): даты и годы легенды {{d}} {{y}} раскрываются (как у meta()
 * core), токены компании (`{company.founded}`, 70 §70.14.2 п. 1) — словарём компании + `extra`, как у лида и секций:
 * H1 и title не расходятся с данными. `entry` — для `meta(t, {path, entry})` и `graph()` core: `h1` — `.main`, `h1Rest` —
 * `.rest` (PageEntry core): meta().h1 = {main, rest}, полный H1 = видимому и = JSON-LD `name` ([jsonld-visible], 50 §50.9 п. 2).
 */
export async function pageMeta(id: string, extra: Dict = {}) {
  const e = await getEntry('pages', id);
  if (!e) throw new Error(`[content] нет src/content/pages/${id}.md`);
  const dict = { ...companyTokens(), ...extra };
  const m = pageMetaOf(e.data, dict, `pages/${id}.md`);
  const { lead } = e.data;
  return {
    ...m,
    entry: { title: m.title, h1: m.h1, h1Rest: m.h1Rest, description: m.description },
    lead: lead ? renderMd(lead, dict, `pages/${id}.md#lead`) : undefined,
  };
}

/** Секции тела pages/{id}.md (`## key`) — тексты блоков страниц компании; словарь — компания + `extra` */
export async function pageSections<K extends string>(id: string, keys: readonly K[], extra: Dict = {}) {
  const e = await getEntry('pages', id);
  if (!e?.body) throw new Error(`[content] нет тела src/content/pages/${id}.md`);
  const { author } = legalCtx();
  return buildPageSections(e.body, keys, { ...companyTokens(), ...extra }, `pages/${id}.md`, {
    author: author ? extLink(author, legalCtx()) : null,
  });
}

/** /vladelcam/: тарифы «Окоём Сервис» — состав услуг из frontmatter `uk`, тариф из данных */
export async function ukTable() {
  const e = await getEntry('pages', 'vladelcam');
  return ukRows(e?.data.uk ?? {});
}

let newsAll: Promise<Article[]> | undefined;
let guidesAll: Promise<Article[]> | undefined;
/** Новости T22 (опубликованные, свежие первыми) — лента T21, страницы, B16; один рендер на сборку */
export const newsArticles = () =>
  (newsAll ??= getCollection('news').then((es) =>
    publishedArticles(es.map((e) => buildArticle('news', { data: e.data, body: e.body ?? '' }, `news/${e.id}.md`))),
  ));
/** Статьи журнала T23a (опубликованные, свежие первыми) */
export const guideArticles = () =>
  (guidesAll ??= getCollection('guides').then((es) =>
    publishedArticles(es.map((e) => buildArticle('guide', { data: e.data, body: e.body ?? '' }, `guides/${e.id}.md`))),
  ));

let legalAll: Promise<LegalDocView[]> | undefined;
/**
 * Условия сборки юр. документов: демо, Метрика (PUBLIC_YM_ID), автор демо, дата полного verify (70 §70.12.6) — одни
 * на сборку; иконка «↗» внешних ссылок — из спрайта core
 */
export function legalCtx(): LegalCtx {
  const author = PUBLIC_DEMO_AUTHOR_URL?.startsWith('https://') ? PUBLIC_DEMO_AUTHOR_URL : undefined;
  return {
    demo: SITE_DEMO,
    ym: Boolean(PUBLIC_YM_ID),
    verified: verifiedAt(),
    author,
    extIcon: `<svg class="icon" aria-hidden="true"><use href="${iconHref('arrow-up-right')}"></use></svg>`,
  };
}
/** Документы T28d по `order` (хаб, страницы, «Другие документы») — один рендер на сборку */
export const legalDocs = () =>
  (legalAll ??= getCollection('legal').then((es) =>
    sortLegal(es.map((e) => buildLegalDoc({ id: e.id, data: e.data, body: e.body ?? '' }, legalCtx()))),
  ));
