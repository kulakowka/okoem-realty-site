// API текстов для страниц зон (сборка, astro:content): complex — zhkText() для T03, catalog — landingText() и
// catalogText() для B19 T04/T05/T15/T16, все — faqItems() для B13 и /faq/, content — pageMeta() для T27/T28.
// Неизвестная посадочная, ЖК без текста, вопрос вне faq.yaml — ошибка сборки (`[facet-text]`, D94).
import { getCollection, getEntry } from 'astro:content';
import { zhkView } from '~/lib/catalog/indexes';
import type { ZhkId } from '~/types/contracts';
import { companyTokens, type LandingRef } from './dict';
import { renderMd, splitLead } from './render';
import type { Dict } from './tokens';
import {
  CATALOG_PAGE_ID,
  buildFaq,
  buildZhkText,
  facetPageId,
  faqNumber,
  renderLanding,
  type FaqItem,
  type LandingText,
  type ZhkText,
} from './texts';

export type { FaqItem, LandingRef, LandingText, ZhkText };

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

/** Мета и лид страницы T27/T28 из pages/{id}.md (50 §50.8); лид — через токены (компания + `extra`) и типограф */
export async function pageMeta(id: string, extra: Dict = {}) {
  const e = await getEntry('pages', id);
  if (!e) throw new Error(`[content] нет src/content/pages/${id}.md`);
  const { title, h1, h1Rest, description, lead } = e.data;
  if (!title || !h1 || !description) throw new Error(`[content] pages/${id}.md: нужны title, h1 и description`);
  return {
    title,
    h1,
    h1Rest,
    description,
    lead: lead ? renderMd(lead, { ...companyTokens(), ...extra }, `pages/${id}.md#lead`) : undefined,
  };
}
