// Тексты ЖК, посадочных и FAQ (D94, D89 п. 5, 50 §50.13) из записей коллекций: секции T03, лиды и тела B19,
// ответы B13 и /faq/, узел FAQPage. Чистые функции над { data, body } — их зовут content.ts (сборка, astro:content)
// и тесты (файлы с диска, fs.ts). Голый Node.
import { expand } from '../../lib/legend.ts';
import { tpMeta } from '../../lib/typograf.ts';
import type { ZhkId } from '../../types/contracts.ts';
import { companyTokens, landingTokens, zhkTokens, type LandingRef } from './dict.ts';
import { renderMd, splitLead, type Rendered, type RenderOptions } from './render.ts';
import {
  FAQ_GROUPS,
  ZHK_SECTIONS,
  type FaqEntry,
  type FaqGroup,
  type LandingKey,
  type ZhkEntry,
  type ZhkFaq,
  type ZhkSection,
} from './schema.ts';
import { fill, n, type Dict } from './tokens.ts';
import { tpv } from './typo.ts';

export type { LandingRef, Rendered };

/** Мета страницы T27/T28 из frontmatter pages/{id}.md */
export interface PageMetaSrc {
  title?: string;
  h1?: string;
  h1Rest?: string;
  description?: string;
}

/**
 * Мета страницы (50 §50.8): даты и годы легенды {{d}} {{y}} (как у meta() core) и токены словаря — компании
 * (`{company.founded}`, 70 §70.14.2 п. 1): H1 и title не расходятся с данными; неизвестный токен — ошибка сборки
 */
export function pageMetaOf(d: PageMetaSrc, dict: Dict, source: string) {
  const { title, h1, h1Rest, description } = d;
  if (!title || !h1 || !description) throw new Error(`[content] ${source}: нужны title, h1 и description`);
  const x = (s: string, part: string) => fill(expand(s), dict, `${source}#${part}`, { text: true });
  return {
    title: x(title, 'title'),
    h1: x(h1, 'h1'),
    h1Rest: h1Rest ? x(h1Rest, 'h1Rest') : undefined,
    description: x(description, 'description'),
  };
}

/** Текст посадочной для B19 (20 §20.3): лид — первый абзац, тело — остальное */
export interface LandingText extends Rendered {
  lead: string;
  body: string;
}
/** Ответ FAQ: вопрос и ответ после токенов и типографа; `a.text` — для JSON-LD (= видимому) */
export interface FaqItem {
  /** `q{n}` — якорь на /faq/ и `data-faq-ref` в B13 */
  id: string;
  n: number;
  group?: FaqGroup;
  /** Вопрос для JSON-LD FAQPage — tpMeta (обычные пробелы, 50 §50.7) */
  q: string;
  /** Тот же вопрос для страницы — tpv() (неразрывные пробелы после предлогов и внутри имён ЖК, 70 §70.17) */
  qText: string;
  a: Rendered;
}
export interface ZhkText {
  zhk: ZhkId;
  sections: Record<ZhkSection, Rendered>;
  /** Свои вопросы ЖК (≤ 2) — к 6 шаблонным complex в FAQPage T03 */
  faq: FaqItem[];
  landings: Partial<Record<LandingKey, LandingText>>;
}

/**
 * Тело с секциями-маркерами `## key` → исходники секций по ключам; текст до первой секции, повтор, пропуск и
 * неизвестный ключ — ошибка. Тексты ЖК (D94 п. 3) и страниц компании T27 (pages/{id}.md).
 */
export function splitSections<K extends string>(body: string, source: string, keys: readonly K[]): Record<K, string> {
  const marks = [...body.matchAll(/^## ([a-z][a-z0-9-]*)\s*$/gm)];
  const head = body.slice(0, marks[0]?.index ?? body.length).trim();
  if (head) throw new Error(`[sections] ${source}: текст до первой секции «## ${keys[0]}»`);
  const out: Partial<Record<K, string>> = {};
  marks.forEach((m, i) => {
    const key = m[1] as K;
    if (!keys.includes(key)) throw new Error(`[sections] ${source}: неизвестная секция ${key} (ждём ${keys.join(', ')})`);
    if (out[key] !== undefined) throw new Error(`[sections] ${source}: секция ${key} дважды`);
    out[key] = body.slice((m.index ?? 0) + m[0].length, marks[i + 1]?.index ?? body.length).trim();
  });
  const miss = keys.filter((k) => !out[k]);
  if (miss.length) throw new Error(`[sections] ${source}: нет секций ${miss.join(', ')}`);
  return out as Record<K, string>;
}

const landing = (r: Rendered): LandingText => ({ ...r, ...splitLead(r.html) });

/** Текст посадочной из исходника с её словарём (компания, ЖК, лоты) */
export const renderLanding = (src: string, ref: LandingRef, source: string): LandingText =>
  landing(renderMd(src, landingTokens(ref), source));

/** Свои вопросы страницы (ЖК — FAQPage T03, посадочная — B13 T05/T16): id `{prefix}-faq-{n}`, ответ — renderMd */
export const ownFaq = (list: readonly ZhkFaq[], dict: Dict, prefix: string, source: string): FaqItem[] =>
  list.map((f, i) => ({
    id: `${prefix}-faq-${i + 1}`,
    n: i + 1,
    q: tpMeta(f.q),
    qText: tpv(f.q),
    a: renderMd(f.a, dict, `${source}#faq-${i + 1}`),
  }));

/** Текст ЖК: секции, свои вопросы, посадочные T05/T05t */
export function buildZhkText(entry: { data: ZhkEntry; body: string }, source: string): ZhkText {
  const { zhk } = entry.data;
  const dict: Dict = { ...companyTokens(), ...zhkTokens(zhk) };
  const src = splitSections(entry.body, source, ZHK_SECTIONS);
  const sections = Object.fromEntries(ZHK_SECTIONS.map((k) => [k, renderMd(src[k], dict, `${source}#${k}`)])) as ZhkText['sections'];
  const faq = ownFaq(entry.data.faq, dict, zhk, source);
  const landings: ZhkText['landings'] = {};
  for (const [facet, text] of Object.entries(entry.data.landings) as [LandingKey, string][])
    landings[facet] = renderLanding(text, { t: facet === 'taunhausy' ? 'T05t' : 'T05', zhk, facet }, `${source}#landings.${facet}`);
  return { zhk, sections, faq, landings };
}

/** Запись pages для T16 (D94 п. 3, 50 §50.4): `kvartiry/{facet}`; `sdacha-{yyyy}` — общий `kvartiry/sdacha` с {year} */
export const facetPageId = (facet: string) => `kvartiry/${/^sdacha-20\d{2}$/.test(facet) ? 'sdacha' : facet}`;
/** Текст T15 (50 §50.13): файл `kvartiry/index.md`, id glob-лоадера — `kvartiry` (Astro отбрасывает `/index`) */
export const CATALOG_PAGE_ID = 'kvartiry';

/** Номер вопроса из id `q{n}` */
export const faqNumber = (id: string) => Number(id.slice(1));

/** Ответы FAQ по порядку номеров; словарь — компания + {faq.count} */
export function buildFaq(entries: readonly FaqEntry[], source = 'faq.yaml'): FaqItem[] {
  const dict: Dict = { ...companyTokens(), 'faq.count': n(entries.length) };
  return [...entries]
    .sort((a, b) => faqNumber(a.id) - faqNumber(b.id))
    .map((e) => ({
      id: e.id,
      n: faqNumber(e.id),
      group: e.group,
      q: tpMeta(e.q),
      qText: tpv(e.q),
      a: renderMd(e.a, dict, `${source}#${e.id}`),
    }));
}

/** Группы /faq/ в порядке FAQ_GROUPS, пустых нет */
export function faqGroups(items: readonly FaqItem[]) {
  return FAQ_GROUPS.map((g) => ({ ...g, items: items.filter((i) => i.group === g.key) })).filter((g) => g.items.length > 0);
}

/** Секции страницы компании T27 (`pages/{id}.md`, `## key`): HTML конвейера со словарём компании и ЖК (`dict`) */
export function buildPageSections<K extends string>(
  body: string,
  keys: readonly K[],
  dict: Dict,
  source: string,
  o: RenderOptions = {},
): Record<K, Rendered> {
  const src = splitSections(body, source, keys);
  return Object.fromEntries(keys.map((k) => [k, renderMd(src[k], dict, `${source}#${k}`, o)])) as Record<K, Rendered>;
}
