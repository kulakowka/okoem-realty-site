// Тексты ЖК, посадочных и FAQ (D94, D89 п. 5, 50 §50.13) из записей коллекций: секции T03, лиды и тела B19,
// ответы B13 и /faq/, узел FAQPage. Чистые функции над { data, body } — их зовут content.ts (сборка, astro:content)
// и тесты (файлы с диска, fs.ts). Голый Node.
import { tpMeta } from '../../lib/typograf.ts';
import type { ZhkId } from '../../types/contracts.ts';
import { companyTokens, landingTokens, zhkTokens, type LandingRef } from './dict.ts';
import { renderMd, splitLead, type Rendered } from './render.ts';
import { FAQ_GROUPS, ZHK_SECTIONS, type FaqEntry, type FaqGroup, type LandingKey, type ZhkEntry, type ZhkSection } from './schema.ts';
import { n, type Dict } from './tokens.ts';

export type { LandingRef, Rendered };

/** Текст посадочной для B19 (20 §20.3): лид — первый абзац, тело — остальное */
export interface LandingText extends Rendered {
  lead: string;
  body: string;
}
/** Ответ FAQ: вопрос и ответ после токенов и типографа; `text` — для JSON-LD (= видимому) */
export interface FaqItem {
  /** `q{n}` — якорь на /faq/ и `data-faq-ref` в B13 */
  id: string;
  n: number;
  group?: FaqGroup;
  q: string;
  a: Rendered;
}
export interface ZhkText {
  zhk: ZhkId;
  sections: Record<ZhkSection, Rendered>;
  /** Свои вопросы ЖК (≤ 2) — к 6 шаблонным complex в FAQPage T03 */
  faq: FaqItem[];
  landings: Partial<Record<LandingKey, LandingText>>;
}

const SECTION_RE = new RegExp(`^## (${ZHK_SECTIONS.join('|')})\\s*$`, 'gm');

/** Тело `zhk/{slug}.md` → исходники пяти секций; лишний текст, повтор или пропуск — ошибка */
export function splitSections(body: string, source: string): Record<ZhkSection, string> {
  const marks = [...body.matchAll(SECTION_RE)];
  const head = body.slice(0, marks[0]?.index ?? body.length).trim();
  if (head) throw new Error(`[zhk] ${source}: текст до первой секции «## ${ZHK_SECTIONS[0]}»`);
  const out: Partial<Record<ZhkSection, string>> = {};
  marks.forEach((m, i) => {
    const key = m[1] as ZhkSection;
    if (out[key] !== undefined) throw new Error(`[zhk] ${source}: секция ${key} дважды`);
    out[key] = body.slice((m.index ?? 0) + m[0].length, marks[i + 1]?.index ?? body.length).trim();
  });
  const miss = ZHK_SECTIONS.filter((k) => !out[k]);
  if (miss.length) throw new Error(`[zhk] ${source}: нет секций ${miss.join(', ')}`);
  return out as Record<ZhkSection, string>;
}

const landing = (r: Rendered): LandingText => ({ ...r, ...splitLead(r.html) });

/** Текст посадочной из исходника с её словарём (компания, ЖК, лоты) */
export const renderLanding = (src: string, ref: LandingRef, source: string): LandingText =>
  landing(renderMd(src, landingTokens(ref), source));

/** Текст ЖК: секции, свои вопросы, посадочные T05/T05t */
export function buildZhkText(entry: { data: ZhkEntry; body: string }, source: string): ZhkText {
  const { zhk } = entry.data;
  const dict: Dict = { ...companyTokens(), ...zhkTokens(zhk) };
  const src = splitSections(entry.body, source);
  const sections = Object.fromEntries(ZHK_SECTIONS.map((k) => [k, renderMd(src[k], dict, `${source}#${k}`)])) as ZhkText['sections'];
  const faq = entry.data.faq.map((f, i) => ({
    id: `${zhk}-faq-${i + 1}`,
    n: i + 1,
    q: tpMeta(f.q),
    a: renderMd(f.a, dict, `${source}#faq-${i + 1}`),
  }));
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
    .map((e) => ({ id: e.id, n: faqNumber(e.id), group: e.group, q: tpMeta(e.q), a: renderMd(e.a, dict, `${source}#${e.id}`) }));
}

/** Группы /faq/ в порядке FAQ_GROUPS, пустых нет */
export function faqGroups(items: readonly FaqItem[]) {
  return FAQ_GROUPS.map((g) => ({ ...g, items: items.filter((i) => i.group === g.key) })).filter((g) => g.items.length > 0);
}

/**
 * Узел FAQPage (50 §50.9; D89 п. 5 — только /faq/ и T03): name и text = видимым вопросу и ответу (`[jsonld-visible]`).
 * `pageUrl` — абсолютный URL страницы; @id — `{url}#faq`.
 */
export function faqPageNode(items: readonly Pick<FaqItem, 'q' | 'a'>[], pageUrl: string) {
  return {
    '@type': 'FAQPage' as const,
    '@id': `${pageUrl}#faq`,
    mainEntity: items.map((i) => ({
      '@type': 'Question' as const,
      name: tpMeta(i.q),
      acceptedAnswer: { '@type': 'Answer' as const, text: tpMeta(i.a.text) },
    })),
  };
}
