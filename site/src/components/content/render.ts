// Конвейер текстов зоны content (D94, 50 §50.13, 70 §70.17): даты легенды {{d}} {{m}} {{q}} (D7) → Markdown-подмножество
// → токены данных → типограф (один проход). Ссылки в текстах — ссылки-ключи `@name:arg`, их строят `url.*` (руками URL
// не собираем); неопубликованная цель — ссылка на ближайшего опубликованного родителя (50 §50.12). Голый Node.
import { expand } from '../../lib/legend.ts';
import { isPublished } from '../../lib/published.ts';
import { build, match, route, url, type CompanyPage, type LegalDoc, type Tip, type Way } from '../../lib/routes.ts';
import { tpHtml } from '../../lib/typograf.ts';
import { glueNames } from './typo.ts';
import { telHref } from '../../lib/phone.ts';
import { getCatalog } from '../../lib/catalog/load.ts';
import { ANCHORS } from '../../types/contracts.ts';
import { htmlText, mdToHtml, type MdHeading, type MdLink } from './md.ts';
import { fill, type Dict } from './tokens.ts';

const zhkRef = (id: string | undefined, source: string) => {
  const p = getCatalog().projects.find((x) => x.id === id);
  if (!p) throw new Error(`[link] ${source}: нет ЖК «${id}»`);
  return { slug: p.slug };
};

/** Конструкторы ссылок-ключей: `@tip:tz:3-komnatnye` → url.tip({slug}, '3-komnatnye') */
const REFS: Record<string, (a: string | undefined, b: string | undefined, source: string) => string> = {
  home: () => url.home(),
  zhkList: () => url.zhkList(),
  zhk: (a, _, s) => url.zhk(zhkRef(a, s)),
  catalog: (a, _, s) => url.catalog(zhkRef(a, s)),
  tip: (a, b, s) => url.tip(zhkRef(a, s), b as Tip),
  townhouses: (a, _, s) => url.townhouses(zhkRef(a, s)),
  plans: (a, _, s) => url.plans(zhkRef(a, s)),
  chess: (a, _, s) => url.chess(zhkRef(a, s)),
  genplan: (a, _, s) => url.genplan(zhkRef(a, s)),
  hod: (a, _, s) => url.hod(zhkRef(a, s)),
  location: (a, _, s) => url.location(zhkRef(a, s)),
  gallery: (a, _, s) => url.gallery(zhkRef(a, s)),
  docs: (a, _, s) => url.docs(zhkRef(a, s)),
  kvartiry: () => url.kvartiry(),
  facet: (a) => url.facet(a ?? ''),
  kakKupit: () => url.kakKupit(),
  way: (a) => url.way(a as Way),
  akcii: () => url.akcii(),
  offer: (a) => url.offer(a ?? ''),
  newsList: () => url.news(),
  news: (a) => url.newsItem(a ?? ''),
  journal: () => url.journal(),
  article: (a) => url.article(a ?? ''),
  hodHub: () => url.hodHub(),
  commercial: () => url.commercial(),
  parking: () => url.parking(),
  company: (a) => url.company(a as CompanyPage),
  legal: () => url.legal(),
  legalDoc: (a) => url.legalDoc(a as LegalDoc),
  faq: (a) => `${url.company('faq')}${a ? `#q${a}` : ''}`,
};
const REF_RE = /^@([a-zA-Z]+)(?::([a-z0-9-]+))?(?::([a-z0-9-]+))?(?:#([a-z0-9-]+))?$/;
const HASHES = new Set<string>(ANCHORS);

/** Опубликованный путь или ближайший опубликованный родитель по ROUTES (T05 → T04 → T03, T16 → T15) */
export function publishedOrParent(path: string, source = 'текст'): { path: string; exact: boolean } {
  let p = path;
  for (let hop = 0; hop < 4; hop++) {
    if (isPublished(p)) return { path: p, exact: hop === 0 };
    const m = match(p);
    if (!m?.route.parent) break;
    p = build(route(m.route.parent).p, m.params);
  }
  throw new Error(`[link] ${source}: «${path}» не опубликован и без опубликованного родителя`);
}

/** Ссылка-ключ → href; внешние ссылки и пути руками запрещены; `@mail:privacy`, `@mail:sales`, `@tel` — контакты company */
export function resolveRef(ref: string, source: string): string {
  const c = getCatalog().company;
  const mail = /^@mail:(privacy|sales)$/.exec(ref)?.[1] as 'privacy' | 'sales' | undefined;
  if (mail) return `mailto:${c.email[mail]}`;
  if (ref === '@tel') return telHref(c.phone);
  const m = REF_RE.exec(ref);
  const make = m && REFS[m[1] as string];
  if (!m || !make) throw new Error(`[link] ${source}: ссылка «${ref}» — только ключом @name:arg (render.ts, REFS)`);
  const [, name, a, b, hash] = m;
  if (hash && !HASHES.has(hash)) throw new Error(`[link] ${source}: якорь #${hash} вне §7.3 Д`);
  const raw = make(a, b, source);
  const [path, inner] = raw.split('#') as [string, string | undefined];
  const r = publishedOrParent(path, source);
  const frag = r.exact ? (hash ?? inner) : undefined; // у родителя якоря цели нет
  if (name === 'faq' && !r.exact) throw new Error(`[link] ${source}: /faq/ не опубликован`);
  return frag ? `${r.path}#${frag}` : r.path;
}

export interface Rendered {
  /** HTML после типографа */
  html: string;
  /** Видимый текст (слова, уникальность, [kw-stuff]) */
  text: string;
  words: number;
  /** Разделы «## » статьи: якорь и текст заголовка после токенов и типографа (оглавление) */
  headings: { id: string; text: string }[];
}

/** Слова видимого текста: последовательности букв и цифр (как считают [words] и uniqueness) */
export const wordsOf = (text: string) => text.match(/[\p{L}\d]+(?:[-\u2011][\p{L}\d]+)*/gu) ?? [];

/**
 * \u0420\u0443\u043a\u043e\u043f\u0438\u0441\u043d\u044b\u0435 \u0441\u043b\u043e\u0432\u0430 \u0438\u0441\u0445\u043e\u0434\u043d\u0438\u043a\u0430 Markdown \u2014 \u0441\u0447\u0451\u0442 \u0433\u0435\u0439\u0442\u0430 uniqueness (qa-gates `mdWords`, 50 \u00a750.13, D94 \u043f. 3): \u0431\u0435\u0437
 * \u043a\u043e\u043c\u043c\u0435\u043d\u0442\u0430\u0440\u0438\u0435\u0432, \u0442\u0435\u0433\u043e\u0432 \u0438 \u0430\u0434\u0440\u0435\u0441\u043e\u0432 \u0441\u0441\u044b\u043b\u043e\u043a (\u043f\u043e\u0434\u043f\u0438\u0441\u044c \u0441\u0441\u044b\u043b\u043a\u0438 \u2014 \u0441\u043b\u043e\u0432\u0430); \u0442\u043e\u043a\u0435\u043d `{\u2026}` \u0438 `{{\u2026}}` \u2014 \u043e\u0434\u043d\u043e \u0441\u043b\u043e\u0432\u043e, \u0438 \u0441 \u0444\u043e\u0440\u043c\u0430\u043c\u0438
 * \u0447\u0438\u0441\u043b\u0430 `{n|\u0433\u043e\u0434,\u0433\u043e\u0434\u0430,\u043b\u0435\u0442}`; \u0441\u043b\u043e\u0432\u0430 \u2014 \u0431\u0443\u043a\u0432\u044b \u0438 \u0446\u0438\u0444\u0440\u044b, \u0434\u0435\u0444\u0438\u0441 \u0434\u0435\u043b\u0438\u0442 (\u00ab\u043a\u0443\u0445\u043d\u044f-\u0433\u043e\u0441\u0442\u0438\u043d\u0430\u044f\u00bb \u2014 \u0434\u0432\u0430)
 */
export const mdWords = (src: string) =>
  (
    src
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/\{\{[^}]*\}\}/g, ' \u0442\u043e\u043a\u0435\u043d ')
      .replace(/\{[^{}]+\}/g, ' \u0442\u043e\u043a\u0435\u043d ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\]\([^)]*\)/g, ' ')
      .match(/[\p{L}\d]+/gu) ?? []
  ).length;

/** Шаги конвейера, которые отличаются у текстов: ссылки и подстановка токенов в готовый HTML */
export interface RenderSteps {
  link: (ref: string) => string | MdLink | null;
  /** Токены в HTML до типографа */
  fill: (html: string) => string;
  /** После типографа: значения, которые типограф уже прошли по отдельности (юр. документы — legal.ts) */
  after?: (html: string) => string;
  /** Разделы «## » с якорями (статьи, юр. документы) */
  sections?: boolean;
}

/** Даты легенды → Markdown → токены → типограф (один проход); заголовки «## » — из готового HTML */
export function renderWith(src: string, source: string, s: RenderSteps): Rendered {
  const marks: MdHeading[] = [];
  const md = mdToHtml(expand(src), { source, link: s.link, sections: s.sections }, marks);
  const typed = tpHtml(s.fill(md));
  // имена ЖК в «…» не рвутся между строками и в тексте, и в ячейках таблиц (ревью design r1 P1-4)
  const html = glueNames(s.after ? s.after(typed) : typed);
  const text = htmlText(html);
  // заголовки — из готового HTML: те же токены и типограф, что видит читатель
  const headings = marks.map((m) => {
    const inner = new RegExp(`<h2 id="${m.id}">([\\s\\S]*?)</h2>`).exec(html)?.[1] ?? '';
    return { id: m.id, text: htmlText(inner) };
  });
  return { html, text, words: wordsOf(text).length, headings };
}

export interface RenderOptions {
  /** Разделы «## » статьи */
  sections?: boolean;
  /** `@author` — ссылка на автора демо (↗, новая вкладка); null или нет — подпись без ссылки (70 §70.14.3) */
  author?: MdLink | null;
}

/** Ссылка-ключ текста: `@author` — из опций, прочие — resolveRef() */
const textLink = (source: string, o: RenderOptions) => (ref: string) => (ref === '@author' ? (o.author ?? null) : resolveRef(ref, source));

/** Текст Markdown-подмножества → HTML с токенами и типографом; `sections` — разделы «## » статьи */
export const renderMd = (src: string, dict: Dict, source: string, o: RenderOptions = {}): Rendered =>
  renderWith(src, source, { link: textLink(source, o), fill: (html) => fill(html, dict, source), sections: o.sections });

/** Первый абзац и остальное (B19: «первый абзац — лид», 20 §20.3) */
export function splitLead(html: string): { lead: string; body: string } {
  const m = /^<p>[\s\S]*?<\/p>/.exec(html);
  return m ? { lead: m[0], body: html.slice(m[0].length) } : { lead: '', body: html };
}
