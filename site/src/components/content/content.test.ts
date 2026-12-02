// Самопроверка текстов зоны content (D94, 50 §50.13, 70 §70.8–70.9): покрытие landings.json, объём, уникальность
// шинглами по 5 слов, [kw-stuff], запрет-лист, реклама кредита вне [data-ad], литералы чисел, ссылки, FAQ; новости,
// журнал и страницы компании (20 §20.17–20.19).
// Гейты qa-gates (lint-content, lint-ads, uniqueness) идут по dist; здесь — те же правила по исходникам, до сборки.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FACET_LABELS, isPublished } from '../../lib/published.ts';
import { match, url } from '../../lib/routes.ts';
import { graph } from '../../lib/schema/index.ts';
import { faqEntries, guideEntries, newsEntries, pageEntries, zhkEntries } from './fs.ts';
import {
  CATALOG_PAGE_ID,
  buildFaq,
  buildPageSections,
  buildZhkText,
  faqGroups,
  facetPageId,
  ownFaq,
  pageMetaOf,
  renderLanding,
  splitSections,
} from './texts.ts';
import { DOC_CODE, glueNames, nameErrors, tpv } from './typo.ts';
import { FAQ_GROUPS, ZHK_SECTIONS } from './schema.ts';
import { mdWords, renderMd, type Rendered } from './render.ts';
import { FRAME_SLOT, htmlText, unlinkSelf } from './md.ts';
import { AD_RE, adFree, cardCellErrors, hangErrors, norm, quoteErrors, violations } from './rules.ts';
import { companyTokens } from './dict.ts';
import { tokenKeys } from './tokens.ts';
import {
  GUIDE_CHECKED,
  GUIDE_FAQ,
  GUIDE_RASCHET,
  buildArticle,
  guardsOf,
  leadLayout,
  newsPage,
  newsPages,
  pricedZhk,
  publishedArticles,
  readingMinutes,
  related,
  type Article,
} from './articles.ts';
import { moneyLink, suitableLots } from './links.ts';
import { buildingNow, deliveredRows, developers, inZhk, ukRows } from './company.ts';
import { zhkTokens } from './dict.ts';
import { newsItems } from '../../lib/published.ts';
import { getCatalog } from '../../lib/catalog/load.ts';
import { companyFacts, lotsOf } from '../../lib/catalog/indexes.ts';
import { dateText } from '../../lib/format.ts';
import { ZHK_IDS } from '../../types/contracts.ts';

type Row = { path: string; t: 'T05' | 'T05t' | 'T16'; zhk?: 'sg' | 'sl' | 'tz' | 'oy' | 'vl'; facet: string };
const L = JSON.parse(readFileSync(new URL('../../../seo/landings.json', import.meta.url), 'utf8')) as { pages: Row[]; near: Row[] };
const rows = [...L.pages, ...L.near];

const zhk = zhkEntries();
const zt = zhk.map((e) => buildZhkText(e, e.id));
const pages = new Map(pageEntries().map((e) => [e.id, e]));
const landing = (r: Row): Rendered => {
  if (r.t === 'T16') {
    const e = pages.get(facetPageId(r.facet));
    if (!e) throw new Error(`нет pages/${facetPageId(r.facet)}.md`);
    return renderLanding(e.body, r, r.path);
  }
  const t = zt.find((z) => z.zhk === r.zhk)?.landings[r.facet as 'studii'];
  if (!t) throw new Error(`нет landings.${r.facet} у ${r.zhk}`);
  return t;
};
const texts = rows.map((r) => ({ r, text: landing(r) }));
const catalog = (() => {
  const e = pages.get(CATALOG_PAGE_ID);
  if (!e) throw new Error('нет pages/kvartiry/index.md');
  return renderMd(e.body, companyTokens(), 'kvartiry/index.md');
})();
const faq = buildFaq(faqEntries());
/** Свои вопросы посадочных (B13 T05/T16 — `<Faq facet>`): по файлу pages/kvartiry/{facet}.md */
const facetFaqs = [...pages.values()]
  .filter((e) => e.id.startsWith('kvartiry/') && e.data.faq)
  .map((e) => ({ id: e.id, items: ownFaq(e.data.faq ?? [], companyTokens(), e.id, e.id) }));

/** Шинглы по 5 слов (uniqueness «Сажени»): уникальность A = доля шинглов, которых нет у остальных */
const shingles = (text: string) => {
  const w = text.toLowerCase().match(/[\p{L}\d]+/gu) ?? [];
  const out = new Set<string>();
  for (let i = 0; i + 5 <= w.length; i++) out.add(w.slice(i, i + 5).join(' '));
  return out;
};
const uniqueness = (a: Set<string>, others: Set<string>[]) => {
  const pool = new Set(others.flatMap((o) => [...o]));
  return a.size ? 1 - [...a].filter((x) => pool.has(x)).length / a.size : 1;
};

/**
 * `dates: false` — по готовому тексту, где даты легенды уже раскрыты из {{d}} (литералы ловит sourceDates);
 * `guide` — статья журнала: «элитн…» можно (Г4 объясняет термин, как в lint-content qa-gates)
 */
function lint(where: string, text: string, o: { dates?: boolean; guide?: boolean } = {}) {
  expect(violations(text, { guide: o.guide }), `${where}: правила 70 §70.8–70.9`).toEqual([]);
  if (o.dates !== false) sourceDates(where, norm(text));
}
const DATE_RE =
  /\d{1,2}\s(?:январ|феврал|март|апрел|ма[йя]|июн|июл|август|сентябр|октябр|ноябр|декабр)|\d{2}\.\d{2}\.20\d{2}|20\d{2}-Q\d/iu;
/** Даты легенды — только {{d}} и токены (D7) */
const sourceDates = (where: string, src: string) => expect(src.match(DATE_RE)?.[0], `${where}: даты легенды литералами`).toBeUndefined();

/** Ссылки текста: только опубликованные внутренние пути (якоря §7.3 Д) */
function links(where: string, html: string) {
  for (const [, href] of html.matchAll(/<a href="([^"]+)"/g)) {
    const path = (href as string).split('#')[0] as string;
    expect(path.startsWith('/') && match(path) !== null, `${where}: ${href} — не маршрут`).toBe(true);
    expect(isPublished(path), `${where}: ${href} не опубликован`).toBe(true);
  }
}

/** Исходник: числа — только токены, кроме «N-комнатн…» (50 §50.13, D7); ₽ — только литералы 70 §70.9 */
function sourceDigits(where: string, src: string) {
  const bare = src
    .replace(/^\s*#.*$/gm, '')
    .replace(/^\s*[a-z0-9-]+:/gm, '') // ключи YAML (`1-komnatnye:`)
    .replace(/\{[^{}]+\}/g, '')
    .replace(/\]\(@[^)]+\)/g, ']')
    .replace(/\d-комнатн\p{L}*/gu, '')
    .replace(/корпус\p{L}*\s+\d+(?:(?:,\s*|\s+и\s+)\d+)*/gu, '') // номер корпуса — имя, не величина
    .replace(/евро-\d/g, '')
    .replace(/(?:младше|до) \d+ лет/g, ''); // условие программы, не легенда (70 §70.4.9)
  expect(bare.match(/\d+/g) ?? [], `${where}: число литералом — нужен токен`).toEqual([]);
}

describe('покрытие seo/landings.json (D94, [facet-text])', () => {
  it('у каждой строки pages ∪ near есть текст', () => {
    expect(texts).toHaveLength(rows.length);
    expect(rows.length).toBeGreaterThan(30);
  });
  it('ключи landings в zhk/*.md — строго строки landings.json своего ЖК', () => {
    for (const z of zt) {
      const want = rows
        .filter((r) => r.zhk === z.zhk && r.t !== 'T16')
        .map((r) => r.facet)
        .sort();
      expect(Object.keys(z.landings).sort(), z.zhk).toEqual(want);
    }
  });
  it('у ВЛ (presale) посадочных нет, у каждого ЖК — файл с его id', () => {
    expect(zt.map((z) => z.zhk).sort()).toEqual(['oy', 'sg', 'sl', 'tz', 'vl']);
    expect(Object.keys(zt.find((z) => z.zhk === 'vl')?.landings ?? {})).toEqual([]);
  });
  it('лишних файлов kvartiry/*.md нет', () => {
    const used = new Set([...rows.filter((r) => r.t === 'T16').map((r) => facetPageId(r.facet)), CATALOG_PAGE_ID]);
    const files = [...pages.keys()].filter((id) => id.startsWith('kvartiry'));
    expect(files.filter((id) => !used.has(id))).toEqual([]);
  });
});

/** Исходник текста посадочной: landings.{facet} ЖК (T05, T05t) или тело pages/kvartiry/{facet}.md (T16) */
const landingSrc = (r: Row) =>
  r.t === 'T16'
    ? (pages.get(facetPageId(r.facet))?.body ?? '')
    : (zhk.find((e) => e.data.zhk === r.zhk)?.data.landings[r.facet as 'studii'] ?? '');

describe('объём (50 §50.13, D94 п. 5)', () => {
  it.each(zt.map((z, i) => [z.zhk, z, zhk[i]?.body ?? ''] as const))('ЖК %s: секции 80–200 слов, рукописных ≥ 500', (_, z, body) => {
    for (const k of ZHK_SECTIONS) {
      expect(z.sections[k].words, `${z.zhk}#${k}`).toBeGreaterThanOrEqual(80);
      expect(z.sections[k].words, `${z.zhk}#${k}`).toBeLessThanOrEqual(200);
    }
    // рукописные — как гейт uniqueness: тело .md без faq и без раскрытия токенов (токен — одно слово)
    expect(mdWords(body), z.zhk).toBeGreaterThanOrEqual(500);
  });
  it('B04 «Архитектура» — без чисел «Класса в цифрах»: они строкой ниже в той же карточке (просьба complex r2)', () => {
    for (const e of zhk) expect(splitSections(e.body, e.file, ZHK_SECTIONS).architecture, e.file).not.toMatch(/\{zhk\.(?:spec\.|ceiling)/);
  });
  it('рукописных T05/T05t ≥ 80, T16 ≥ 150, T15 ≥ 150 — счётом гейта, токен — одно слово', () => {
    for (const { r } of texts) expect(mdWords(landingSrc(r)), r.path).toBeGreaterThanOrEqual(r.t === 'T16' ? 150 : 80);
    expect(mdWords(pages.get(CATALOG_PAGE_ID)?.body ?? '')).toBeGreaterThanOrEqual(150);
  });
  it('просьба catalog: у подборок однокомнатных и под семейную ипотеку ≥ 200 своих слов (uniqueness [text] пары)', () => {
    for (const f of ['1-komnatnye', 'pod-semeynuyu-ipoteku'])
      expect(mdWords(pages.get(facetPageId(f))?.body ?? ''), f).toBeGreaterThanOrEqual(200);
  });
  it('T23a: рукописных ≥ 1200 (50 §50.13 «1200–2500 рукописных», по исходнику, как T03 и T15)', () => {
    for (const e of guideSrc) expect(mdWords(e.body), e.file).toBeGreaterThanOrEqual(1200);
  });
  it('mdWords: имена директив статьи — не слова, подпись кадра — слова', () => {
    expect(mdWords(':::kratko\n\n- Раз два')).toBe(2);
    expect(mdWords(':::frame tz-FIN-pre Предчистовая отделка')).toBe(2);
    expect(mdWords(':::before {offer.endIso}\nДо конца акции')).toBe(3);
  });
  it('mdWords: токен с формами числа и подпись ссылки — как гейт', () => {
    expect(mdWords('Гарантия — {company.warranty.finishYears|год,года,лет} по договору')).toBe(4);
    expect(mdWords('Свободны {lots.plans|планировка,планировки,планировок}, {{d 14.11.2026}}.')).toBe(3);
    expect(mdWords('В [каталоге «Сосновой гряды»](@catalog:sg) <!-- заметка --> кухня-гостиная')).toBe(6);
  });
});

describe('уникальность шинглами по 5 слов (06 §3.4)', () => {
  it('тексты ЖК друг против друга ≥ 0,85 (порог страницы T03 — 0,8)', () => {
    const sets = zt.map((z) => shingles(ZHK_SECTIONS.map((k) => z.sections[k].text).join(' ')));
    sets.forEach((s, i) =>
      expect(
        uniqueness(
          s,
          sets.filter((_, j) => j !== i),
        ),
        zt[i]?.zhk,
      ).toBeGreaterThanOrEqual(0.85),
    );
  });
  it('T05 против всех T05, T16 против всех T16 ≥ 0,75 (порог страницы — 0,6)', () => {
    // sdacha-{yyyy} — один текст с {year} на все годы (50 §50.4): между собой не сравниваем
    const sdacha = (r: Row) => r.facet.startsWith('sdacha-');
    for (const g of [texts.filter((x) => x.r.t !== 'T16'), texts.filter((x) => x.r.t === 'T16')]) {
      const sets = g.map((x) => shingles(x.text.text));
      g.forEach((x, i) => {
        const others = sets.filter((_, j) => j !== i && !(sdacha(x.r) && sdacha(g[j]?.r as Row)));
        expect(uniqueness(sets[i] as Set<string>, others), x.r.path).toBeGreaterThanOrEqual(0.75);
      });
    }
  });
  it('[kw-stuff]: подпись подборки и имя ЖК — не больше двух раз в тексте посадочной', () => {
    for (const { r, text } of texts) {
      const t = norm(text.text).toLowerCase();
      // фраза из двух и более слов — H1 подборки (50 §50.8 FACET); «Студии» одним словом — не фраза H1
      const label = (FACET_LABELS[r.facet] ?? '').toLowerCase();
      if (label.includes(' ')) expect(t.split(label).length - 1, `${r.path}: «${label}»`).toBeLessThanOrEqual(2);
      const z = zt.find((x) => x.zhk === r.zhk);
      if (z) expect(t.split('жк «').length - 1, `${r.path}: «ЖК «…»»`).toBeLessThanOrEqual(2);
    }
  });
});

describe('язык и право (70 §70.8–70.9, ядро §2.3)', () => {
  it('ЖК: секции и свои вопросы', () => {
    for (const z of zt) {
      for (const k of ZHK_SECTIONS) lint(`${z.zhk}#${k}`, z.sections[k].text);
      for (const f of z.faq) lint(`${z.zhk}#faq`, `${f.q} ${f.a.text}`);
    }
  });
  it('посадочные и T15', () => {
    for (const { r, text } of texts) lint(r.path, text.text);
    lint('T15', catalog.text);
  });
  it('FAQ', () => {
    for (const i of faq) lint(i.id, `${i.q} ${i.a.text}`);
  });
  it('свои вопросы посадочных: у каждой опубликованной T05/T16 — 1–2, правила 70 и ссылки как у /faq/ (ревью сайта r1 seo P2-9)', () => {
    for (const r of L.pages)
      expect(
        pages.get(facetPageId(r.facet))?.data.faq?.length ?? 0,
        `${r.path}: нет faq в pages/${facetPageId(r.facet)}.md`,
      ).toBeGreaterThan(0);
    for (const f of facetFaqs)
      for (const i of f.items) {
        lint(`${f.id}#${i.id}`, `${i.q} ${i.a.text}`);
        links(`${f.id}#${i.id}`, i.a.html);
        expect(hangErrors(i.qText), i.id).toEqual([]);
        expect(nameErrors(i.qText), i.id).toEqual([]);
        expect(quoteErrors(`${i.qText} ${i.a.text}`), i.id).toEqual([]);
      }
  });
  it('в исходниках ЖК и подборок числа — только токены', () => {
    for (const e of zhk) sourceDigits(e.file, readFileSync(e.file, 'utf8').replace(/^---[\s\S]*?\nzhk:/m, 'zhk:'));
    for (const [, e] of pages) if (e.id.startsWith('kvartiry')) sourceDigits(e.file, e.body);
  });
  it('цена в тексте — только в [data-price] (D105): порог семейной ипотеки', () => {
    const fam = texts.find((x) => x.r.facet === 'pod-semeynuyu-ipoteku');
    expect(fam?.text.html).toMatch(/<span data-price="\d+" data-queue="[a-z]{2}-\d(?: [a-z]{2}-\d)*">[^<]*млн\s₽<\/span>/);
    for (const { r, text } of texts) {
      const outside = text.html.replace(/<span data-price="\d+" data-queue="[^"]+">[^<]*<\/span>/g, '');
      expect(norm(outside), r.path).not.toMatch(/\d\s?(?:млн\s)?₽/);
    }
  });
});

describe('ссылки текстов (50 §50.12)', () => {
  it('ведут только на опубликованные страницы', () => {
    for (const z of zt) {
      for (const k of ZHK_SECTIONS) links(`${z.zhk}#${k}`, z.sections[k].html);
      for (const f of z.faq) links(`${z.zhk}#faq`, f.a.html);
    }
    for (const { r, text } of texts) links(r.path, text.html);
    for (const i of faq) links(i.id, i.a.html);
  });
  it('у неопубликованной цели — ближайший опубликованный родитель', () => {
    const sg = zt.find((z) => z.zhk === 'sg');
    // T05t сосновой гряды у порога → каталог ЖК
    expect(sg?.faq.map((f) => f.a.html).join('')).toContain('href="/zhk/sosnovaya-gryada/kvartiry/"');
  });
  it('анкоры с объектом, без «Подробнее», «Здесь», «Далее»', () => {
    const all = [
      ...zt.flatMap((z) => ZHK_SECTIONS.map((k) => z.sections[k].html)),
      ...texts.map((x) => x.text.html),
      ...faq.map((i) => i.a.html),
    ];
    for (const html of all)
      for (const [, a] of html.matchAll(/<a [^>]*>([^<]+)<\/a>/g))
        expect(norm(a as string).trim()).not.toMatch(/^(?:подробнее|здесь|тут|далее|читать|смотреть|перейти|ещё)$/iu);
  });
});

describe('FAQ (08b §5, 70 §70.14.4, D89 п. 5)', () => {
  it('41 ответ q1…q41 в 8 группах: q1…q39 по SPEC §5 подряд, q40 и q41 (SPEC 1.4) — в своих темах', () => {
    expect(faq.map((i) => i.id)).toEqual(Array.from({ length: 41 }, (_, i) => `q${i + 1}`));
    const groups = faqGroups(faq);
    expect(groups.map((g) => g.key)).toEqual(FAQ_GROUPS.map((g) => g.key));
    // номера — якоря и data-faq-ref других зон: новые не перенумеровывают старые, а встают в конец своей темы
    const order = groups.flatMap((g) => g.items.map((i) => i.n));
    expect(order.filter((n) => n <= 39)).toEqual(Array.from({ length: 39 }, (_, i) => i + 1));
    expect(groups.find((g) => g.key === 'pokupka')?.items.at(-1)?.id).toBe('q40');
    expect(groups.find((g) => g.key === 'kvartira')?.items.at(-1)?.id).toBe('q41');
  });
  it('вопросы по стадии ЖК: q40 — старт продаж без брони, дат и цен (D134 п. 11); q41 — ДКП, цена окончательная', () => {
    const q = (id: string) => faq.find((i) => i.id === id);
    const q40 = norm(q('q40')?.a.text ?? '');
    expect(q40).toMatch(/нельзя забронировать/);
    expect(q40).toMatch(/Узнать о старте продаж первым/); // подпись waitlist 70 §70.14.6
    expect(q40).not.toMatch(/лист[а-я]* ожидания|\d|₽/); // «лист ожидания» — нельзя в подписях; без дат и цен
    expect(q('q40')?.a.html).toContain(`<a href="${url.news()}">`);
    const q41 = norm(q('q41')?.a.text ?? '');
    expect(q41).toMatch(/договору купли-продажи/);
    expect(q41).toMatch(/цена окончательная/);
    expect(q41).not.toMatch(/ДДУ|эскроу|\d/);
    expect(q('q23')?.q).toMatch(/в строящемся доме\?$/);
  });
  it('ответ со ссылкой на текущую страницу — текстом (q25 в B13 /vladelcam/), якорь и прочие ссылки — как есть', () => {
    const q25 = faq.find((i) => i.id === 'q25')?.a.html ?? '';
    expect(q25).toContain('<a href="/vladelcam/">');
    expect(unlinkSelf(q25, '/vladelcam/')).not.toContain('href="/vladelcam/"');
    expect(unlinkSelf(q25, '/vladelcam/')).toMatch(/странице\s«Владельцам»/);
    expect(unlinkSelf(q25, '/faq/')).toBe(q25);
    expect(unlinkSelf('<a href="/vladelcam/#garantii">гарантия</a>', '/vladelcam/')).toBe('<a href="/vladelcam/#garantii">гарантия</a>');
  });
  it('вопросы уникальны по сайту: /faq/, свои вопросы ЖК и посадочных не пересекаются ([question])', () => {
    const qs = [
      ...faq.map((i) => i.q),
      ...zt.flatMap((z) => z.faq.map((f) => f.q)),
      ...facetFaqs.flatMap((f) => f.items.map((i) => i.q)),
    ].map((q) => norm(q).toLowerCase());
    expect(new Set(qs).size).toBe(qs.length);
    for (const z of zt) expect(z.faq.length).toBeLessThanOrEqual(2);
  });
  it('FAQPage graph() core = видимым вопросам и ответам (страница передаёт {q, a: текст})', () => {
    type Q = { name: string; acceptedAnswer: { text: string } };
    const g = graph('T27', { path: '/faq/', page: 'faq', site: 'https://localhost', faq: faq.map((i) => ({ q: i.q, a: i.a.text })) });
    const node = (g['@graph'] as { '@type': string; '@id': string; mainEntity: Q[] }[]).find((n) => n['@type'] === 'FAQPage');
    expect(node?.['@id']).toBe('https://localhost/faq/#faq');
    expect(node?.mainEntity).toHaveLength(41);
    expect(node?.mainEntity[2]?.name).toBe('Можно забронировать квартиру?');
    expect(norm(node?.mainEntity[2]?.acceptedAnswer.text ?? '')).toMatch(/^Да, бесплатно\. Бронь действует 72 часа/);
    expect(node?.mainEntity.every((q) => !/[<>{}\u2060\u2011]/.test(q.acceptedAnswer.text))).toBe(true);
  });
  it('числа компании — токенами (бронь, гарантия, контакты)', () => {
    const src = readFileSync(new URL('../../content/faq.yaml', import.meta.url), 'utf8');
    for (const k of [
      'company.sales.bookingHours',
      'company.warranty.structureYears',
      'company.phone',
      'company.legal.address',
      'company.bank.name',
    ])
      expect(tokenKeys(src)).toContain(k);
    expect(src).not.toMatch(/72 час|000-00-00|Ольшаный/);
  });
});

// ── Этап 2: новости T22, журнал T23a, страницы компании T27 (20 §20.17–20.19, 50 §50.13) ──

const newsSrc = newsEntries();
const guideSrc = guideEntries();
const news = newsSrc.map((e) => buildArticle('news', e, e.file));
const guides = guideSrc.map((e) => buildArticle('guide', e, e.file));
const COMPANY_PAGES = {
  'o-kompanii': ['vid', 'vysota', 'priroda', 'sroki', 'eskrou', 'kompaniya', 'raskrytie', 'garantii', 'komanda'],
  'o-proekte': ['zachem', 'vymysel', 'daty', 'dannye', 'messendzhery'],
  vladelcam: ['uk', 'otchet', 'priemka', 'garantiya', 'remont'],
} as const;
/** ЖК в выдаче первой коммерческой ссылки статьи (как suitableLots) */
const lotsOfScope = (money: readonly string[]) => {
  const m = money.map((p) => match(p)).find((x) => x && ['T16', 'T05', 'T04', 'T03', 'T02'].includes(x.route.t));
  const projectId = getCatalog().projects.find((p) => p.slug === m?.params.zhk)?.id;
  const facet = m?.route.t === 'T16' ? m.params.facet : m?.route.t === 'T05' ? m.params.tip : undefined;
  return lotsOf({ ...(projectId ? { projectId } : {}), ...(facet ? { facet } : {}) }).map((u) => u.projectId);
};
const companyPages = Object.entries(COMPANY_PAGES).map(([id, keys]) => {
  const e = pages.get(id);
  if (!e) throw new Error(`нет pages/${id}.md`);
  return { id, e, s: buildPageSections(e.body, keys, companyTokens(), e.file) };
});

describe('новости и статьи: коллекции (50 §50.13, §7.3 А1)', () => {
  it('6 новостей и 3 статьи; слаг = имя файла; опубликованы на эпохе', () => {
    expect(news).toHaveLength(6);
    expect(guides).toHaveLength(3);
    for (const e of [...newsSrc, ...guideSrc]) expect(e.data.slug, e.file).toBe(e.id);
    expect(publishedArticles(news).map((a) => a.slug)).toEqual(newsItems().map((n) => n.slug)); // как published() core
    expect(publishedArticles(guides)).toHaveLength(3);
  });
  it('лента: свежие первыми, при равной дате — по слагу; > 12 — страницы', () => {
    const feed = publishedArticles(news);
    expect(feed.map((a) => a.date)).toEqual([...feed.map((a) => a.date)].sort().reverse());
    expect(newsPages(feed)).toBe(1);
    const many = Array.from({ length: 25 }, (_, i) => ({ ...feed[0], slug: `n${i}` }) as Article);
    expect(newsPages(many)).toBe(3);
    expect(newsPage(many, 3).map((a) => a.slug)).toEqual(['n24']);
  });
  it('«Ещё новости»: без самой новости, сначала общий ЖК', () => {
    for (const a of news) {
      const more = related(a, news);
      expect(more).toHaveLength(3);
      expect(more.map((b) => b.slug)).not.toContain(a.slug);
      const shared = news.some((b) => b !== a && b.projectIds.some((p) => a.projectIds.includes(p)));
      if (shared)
        expect(
          more[0]?.projectIds.some((p) => a.projectIds.includes(p)),
          a.slug,
        ).toBe(true);
    }
  });
  it('рубрики — 4 чипа 20 §20.17, у каждой рубрики есть новость', () => {
    expect(new Set(news.map((a) => a.rubric))).toEqual(new Set(['Стройка', 'Продажи', 'Компания']));
    for (const g of guides) expect(g.rubric).toBe('Журнал');
  });
  it('с акцией — promoId есть в данных и действует на эпохе (Do и Dz в конце, D105 п. 3)', () => {
    const offers = new Map(getCatalog().offers.map((o) => [o.id, o]));
    for (const a of news.filter((x) => x.promoId)) expect(offers.has(a.promoId as string), a.slug).toBe(true);
  });
  it('ленты ≥ 64em: первая карточка крупнее прочих и без сирот в 3 колонках (20 §20.17, 30 §30.9.3)', () => {
    const cells = { wide: 2, block: 4, row: 3 } as const;
    expect(leadLayout(0)).toBeUndefined();
    expect([1, 2, 3, 4, 5, 6, 12].map(leadLayout)).toEqual(['wide', 'wide', 'block', 'row', 'wide', 'block', 'block']);
    for (let n = 2; n <= 12; n++) {
      const l = leadLayout(n) as keyof typeof cells;
      expect((n - 1 + cells[l]) % 3, `n = ${n}`).toBe(0); // клетки сетки заполнены рядами целиком
    }
  });
  it('новости с акцией: фразы об акции — версиями до и после конца (D83), даты — конец акции', () => {
    const offers = new Map(getCatalog().offers.map((o) => [o.id, o]));
    for (const a of news.filter((x) => x.promoId)) {
      const end = offers.get(a.promoId as string)?.end;
      expect(a.guards, a.slug).toEqual([end]);
      expect(a.body.html, a.slug).toContain(`data-before="${end}"`);
      expect(a.body.html, a.slug).toContain(`data-after="${end}"`);
      // «действует» — только в версии «до»: после конца акции текст не врёт
      const after = [...a.body.html.matchAll(/<(\w+) data-after="[^"]+">([\s\S]*?)<\/\1>/g)].map((m) => m[2]).join(' ');
      expect(after, a.slug).not.toMatch(/действует/);
      expect(after, a.slug).toMatch(/действовала|завершилась/);
      // лид и description без предохранителя (hero, лента, «Ещё новости», B16, мета) — без утверждений о текущей акции
      for (const t of [a.lead, a.description]) expect(t, a.slug).not.toMatch(/действует|уже (?:в|стоит)|сейчас|успе/i);
    }
    for (const a of news.filter((x) => !x.promoId)) expect(a.guards, a.slug).toEqual([]);
    expect(() => guardsOf('<p data-before="2026-01-01">x</p>', undefined, 't')).toThrow(/только по концу акции/);
  });
  it('готовность очереди — по всем её корпусам: одно число или диапазон (Н3: не одно значение k4 на три корпуса)', () => {
    for (const id of ['tz', 'oy'] as const) {
      const d = zhkTokens(id);
      for (const q of [1, 2]) {
        const v = d[`zhk.build.q${q}.pct`];
        if (v) expect(norm(v.text), `${id} q${q}`).toMatch(/^\d+(?:–\d+)? %$/);
      }
    }
    // все новости (ревью r3 P2-4: Н4 повторил дефект Н3): готовность очереди — {zhk.build.qN.pct}, а не процент одного
    // корпуса; этажи — у каждого корпуса свои («корпуса 4 и 5 вышли на {k4.floors}» — неправда при разных этажах)
    for (const e of newsSrc) {
      const src = e.body.replace(/\s+/g, ' ');
      expect(src, e.file).not.toMatch(/(?:корпусов|очереди)[^.]*?— \{zhk\.build\.k\d+\.pct\}/);
      expect(src, e.file).not.toMatch(/корпуса \d+ и \d+[^.]*?\{zhk\.build\.k\d+\.floors\}/);
    }
  });
  it('лиды, H1, title и description новостей — без чисел (D100 «одна правда»: число — токен текста, а в лиде их нет)', () => {
    const NUMERAL =
      /(?<!\p{L})(?:дв[аеу]х?|тр(?:и|ёх|ех)|четыр\p{L}*|пят\p{L}*|шест\p{L}*|сем[ьи]|восем\p{L}*|девят\p{L}*|десят\p{L}*)(?!\p{L})/iu;
    const FLOOR = /(?:втор|трет|четвёрт|пят|шест)\p{L}* этаж/iu;
    for (const e of newsSrc)
      for (const k of ['lead', 'h1', 'title', 'description'] as const) {
        const v = String(e.data[k] ?? '').replace(/\{\{[^}]*\}\}/g, '');
        expect(v, `${e.file}: ${k}`).not.toMatch(/\d/);
        expect(v, `${e.file}: ${k}`).not.toMatch(NUMERAL);
        expect(v, `${e.file}: ${k}`).not.toMatch(FLOOR);
      }
  });
  it('минуты чтения: 180 слов в минуту, не меньше одной', () => {
    expect(readingMinutes(0)).toBe(1);
    expect(readingMinutes(1260)).toBe(7);
    for (const a of [...news, ...guides]) expect(readingMinutes(a.body.words)).toBeGreaterThanOrEqual(1);
  });
});

describe('журнал T23a (20 §20.17, D85 п. 6)', () => {
  it('≥ 1 источник с датой и ≥ 2 коммерческие ссылки на разные опубликованные страницы', () => {
    for (const g of guides) {
      expect(g.sources.length, g.slug).toBeGreaterThanOrEqual(1);
      const hrefs = new Set(g.money.map((p) => moneyLink(p, g.slug).href));
      expect(hrefs.size, g.slug).toBeGreaterThanOrEqual(2);
      for (const h of hrefs) expect(isPublished(h), `${g.slug}: ${h}`).toBe(true);
    }
  });
  it('подписи коммерческих ссылок — с объектом: ЖК, подборка или способ покупки', () => {
    expect(moneyLink('/zhk/tihiy-zaton/').label).toBe('ЖК «Тихий затон»');
    expect(moneyLink('/kak-kupit/semeynaya-ipoteka/').label).toBe('Семейная ипотека');
    for (const g of guides) for (const p of g.money) expect(moneyLink(p).label, p).not.toMatch(/^\//);
  });
  it('таблицы-карточки статей: значение поля переносится — неразрывный кусок не шире столбца 8.5rem', () => {
    for (const g of guides) expect(cardCellErrors(g.body.html), g.slug).toEqual([]);
  });
  it('оглавление при ≥ 4 разделах: якоря уникальны и совпадают с id в тексте', () => {
    for (const g of guides) {
      expect(g.body.headings.length, g.slug).toBeGreaterThanOrEqual(4);
      const ids = g.body.headings.map((h) => h.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const h of g.body.headings) expect(g.body.html).toContain(`<h2 id="${h.id}">`);
    }
  });
  it('«Подходящие квартиры»: 3 свободные из выдачи первой ссылки, разные ЖК, если есть', () => {
    for (const g of guides) {
      const lots = suitableLots(g.money);
      expect(lots.length, g.slug).toBe(3);
      const zhks = new Set(lots.map((l) => l.zhk.id));
      expect(zhks.size, g.slug).toBe(Math.min(3, new Set(lotsOfScope(g.money)).size));
    }
  });
  it('редакционные блоки: «Коротко» до разделов, кадры в тексте — из манифеста media, с подписью', () => {
    const manifest = JSON.parse(readFileSync(new URL('../../data/media-manifest.json', import.meta.url), 'utf8')) as Record<
      string,
      unknown
    >;
    for (const g of guides) {
      const frames = [...g.body.html.matchAll(FRAME_SLOT)];
      for (const [, id, cap] of frames) {
        expect(manifest[id as string], `${g.slug}: ${id}`).toBeTruthy();
        expect(manifest[`${id}~3x2`], `${g.slug}: ${id}~3x2`).toBeTruthy(); // кроп пресета ARTICLE_FRAME
        expect(htmlText(cap ?? '').length, id).toBeGreaterThan(10);
      }
      const short = g.body.html.indexOf('class="prose__short"');
      if (short >= 0) expect(short, g.slug).toBeLessThan(g.body.html.indexOf('<h2'));
    }
    expect(guides.filter((g) => g.body.html.includes('prose__short')).length).toBeGreaterThanOrEqual(2);
    expect(guides.flatMap((g) => [...g.body.html.matchAll(FRAME_SLOT)]).length).toBeGreaterThanOrEqual(2);
  });
  it('E-E-A-T статьи (ревью сайта r1 seo P2-12): кто проверил — роль у каждой, «обновлено» и ссылка у каждого внешнего документа', () => {
    for (const g of guides) {
      expect(GUIDE_CHECKED[g.slug], g.slug).toMatch(/^[а-яё ]+$/);
      expect(g.updatedDate, g.slug).toBeDefined();
      expect((g.updatedDate ?? '') > g.date, g.slug).toBe(true);
    }
    // источник без ссылки — только свои документы «Окоёма» (демо)
    for (const e of guideEntries()) for (const s of e.data.sources) if (!s.url) expect(s.title, e.id).toMatch(/\(.*демо.*\)/);
    // битые адреса (ревью сайта r1 functional P2-12): legalacts.ru отдавал 404 — первоисточники с consultant.ru и сайтов ведомств
    expect(
      guideEntries()
        .flatMap((e) => e.data.sources.map((s) => s.url ?? ''))
        .filter((u) => u.includes('legalacts.ru')),
    ).toEqual([]);
  });
  it('B13 статьи — номера из faq.yaml, без повторов', () => {
    for (const g of guides) {
      const refs = GUIDE_FAQ[g.slug] ?? [];
      expect(refs.length, g.slug).toBeGreaterThanOrEqual(2);
      for (const n of refs)
        expect(
          faq.some((i) => i.n === n),
          `${g.slug}: q${n}`,
        ).toBe(true);
    }
  });
  it('цены в тексте — [data-price] с очередями ЖК (70 §70.3.6): по ним — Dz в конце статьи', () => {
    for (const a of [...news, ...guides]) {
      const prices = [...a.body.html.matchAll(/<span data-price="\d+"( data-queue="[^"]+")?>/g)];
      for (const m of prices) expect(m[1], a.slug).toBeTruthy();
      if (prices.length) expect(a.priced.length, a.slug).toBeGreaterThan(0);
    }
    expect(guides.find((g) => g.slug.startsWith('otdelka'))?.priced.length).toBeGreaterThanOrEqual(2);
    expect(pricedZhk('<span data-price="1" data-queue="tz-1 tz-2">1 ₽</span><span data-queue="vl-1">')).toEqual(['tz', 'vl']);
    expect(() => pricedZhk('<span data-queue="xx-9">')).toThrow(/нет такой очереди/);
  });
  it('блок расчёта — по явному списку, только Г1 (D85 п. 6); в тексте условия кредита без чисел (70 §70.4.9)', () => {
    expect([...GUIDE_RASCHET]).toEqual(['semeynaya-ipoteka-s-1-oktyabrya-2026']);
    for (const slug of GUIDE_RASCHET)
      expect(
        guides.map((g) => g.slug),
        slug,
      ).toContain(slug);
    for (const g of guides) expect(AD_RE.exec(adFree(norm(g.body.text)))?.[0], g.slug).toBeUndefined();
  });
  it('Г4: пара ЖК одним токеном — значения classSpec пары равны (одна правда, D100), лифтов «Тихого затона» ≥ 2', () => {
    const src = guideSrc.find((e) => e.data.slug === 'klassy-zhilya')?.body ?? '';
    // «A» и «B» — {a.spec.поле}: поля пары — явным списком (фраза «Холод — …» стоит без имён); всё, что предложения с
    // именами пары берут у первого ЖК, — в списке
    const PAIRS = [
      { a: 'tz', b: 'sg', names: /«Тихом затоне» и «Сосновой гряде»/, keys: ['rw', 'lnw', 'soundClass', 'ventilation', 'conditioning'] },
      {
        a: 'sl',
        b: 'vl',
        names: /«Старых липах» и «Высоком луге»/,
        keys: ['rw', 'lnw', 'soundClass', 'ventilation', 'conditioning', 'lobby'],
      },
    ] as const;
    const sentences = src.replace(/\s+/g, ' ').split(/(?<=\.)\s/);
    for (const p of PAIRS) {
      const said = sentences.filter((x) => p.names.test(x));
      const found = new Set(said.flatMap((x) => [...x.matchAll(new RegExp(`\\{${p.a}\\.spec\\.(\\w+)`, 'g'))].map((m) => m[1] as string)));
      expect(found.size, `${p.a}+${p.b}`).toBeGreaterThan(0);
      expect(
        [...found].filter((k) => !(p.keys as readonly string[]).includes(k)),
        `${p.a}+${p.b}`,
      ).toEqual([]);
      const [da, db] = [zhkTokens(p.a), zhkTokens(p.b)];
      for (const k of p.keys) expect(db[`zhk.spec.${k}`]?.text, `${p.b}.spec.${k} = ${p.a}.spec.${k}`).toBe(da[`zhk.spec.${k}`]?.text);
    }
    expect(Number(zhkTokens('tz')['zhk.spec.lifts']?.n)).toBeGreaterThanOrEqual(2);
  });
  it('Г1: у налогового вычета — источник «НК РФ, статья 220» с датой сверки (50 §50.13)', () => {
    const g1 = guides.find((g) => g.slug === 'semeynaya-ipoteka-s-1-oktyabrya-2026');
    expect(g1?.body.text).toMatch(/до 2 млн ₽/);
    const nk = g1?.sources.find((x) => /Налоговый кодекс РФ, статья 220/.test(x.title));
    expect(nk?.asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(nk?.url).toMatch(/^https:\/\//);
  });
});

describe('новости, журнал, страницы компании: язык, даты и ссылки (70 §70.8–70.9, D7)', () => {
  it('кавычки видимого текста: ёлочки снаружи, лапки внутри, все закрыты (70 §70.17)', () => {
    expect(quoteErrors('«Квартиры в „Тихом затоне“»')).toEqual([]);
    expect(quoteErrors('«Ход строительства „Тихого затона“.')).toHaveLength(1);
    expect(quoteErrors('«а «б» в»')).toHaveLength(1);
    for (const a of [...news, ...guides])
      for (const t of [a.titleText, a.h1Text, a.leadText, a.description, a.body.text]) expect(quoteErrors(t), a.slug).toEqual([]);
    for (const p of companyPages) for (const [k, r] of Object.entries(p.s)) expect(quoteErrors(r.text), `${p.id}#${k}`).toEqual([]);
    for (const i of faq) expect(quoteErrors(`${i.qText} ${i.a.text}`), i.id).toEqual([]);
  });
  it('имена в ёлочках: 2–3 слова — через U+00A0, длинная цитата и вложенные кавычки — как есть', () => {
    expect(glueNames('В «Тихом затоне» и «Окоём Сервис»')).toBe('В «Тихом\u00a0затоне» и «Окоём\u00a0Сервис»');
    expect(glueNames('«Ход строительства ЖК «Тихий затон»»')).toBe('«Ход строительства ЖК «Тихий\u00a0затон»»');
    expect(glueNames('«Сообщить о старте продаж первым»')).toBe('«Сообщить о старте продаж первым»');
    // имя-ссылка внутри ёлочек (Г4) — склеивается; ссылка, открытая вне «…», — как есть
    expect(glueNames('и «<a href="/zhk/vysokiy-lug/">Высокий луг</a>» по')).toBe('и «<a href="/zhk/vysokiy-lug/">Высокий\u00a0луг</a>» по');
    expect(glueNames('<a href="/x/">«Документы» «Высокого луга</a>»')).toBe('<a href="/x/">«Документы» «Высокого луга</a>»');
    expect(glueNames('ООО «СЗ „Окоём Луг“»')).toBe('ООО «СЗ\u00a0„Окоём\u00a0Луг“»');
    // тело статей: имена из 2–3 слов в «…» (и имя-ссылка) — без обычного пробела
    const short = (html: string) =>
      nameErrors(html.replace(/<[^>]+>/g, '')).filter((e) => (/«([^«»]*)»/.exec(e)?.[1] ?? '').split(/[ \u00a0]/).length <= 3);
    for (const a of [...news, ...guides]) expect(short(a.body.html), a.slug).toEqual([]);
    expect(nameErrors('«Тихого затона»')).toHaveLength(1);
    expect(nameErrors(tpv('Фасады «Тихого затона»'))).toEqual([]);
  });
  it('видимые заголовки и лиды — через tp(): нет висячих предлогов и тире после обычного пробела', () => {
    expect(hangErrors('В «Тихом затоне» — скидка')).toHaveLength(2);
    for (const a of [...news, ...guides])
      for (const t of [a.titleText, a.h1Text, a.leadText]) expect(hangErrors(t), `${a.slug}: ${t}`).toEqual([]);
    for (const i of faq) expect(hangErrors(i.qText), i.id).toEqual([]);
    for (const z of zt) for (const f of z.faq) expect(hangErrors(f.qText), f.id).toEqual([]);
    // имена в «…» (ЖК, «Окоём Сервис») не рвутся между строками заголовков и карточек (ревью design r1 P1-4)
    for (const a of [...news, ...guides])
      for (const t of [a.titleText, a.h1Text, a.leadText]) expect(nameErrors(t), `${a.slug}: ${t}`).toEqual([]);
    for (const i of faq) expect(nameErrors(i.qText), i.id).toEqual([]);
    for (const z of zt) for (const f of z.faq) expect(nameErrors(f.qText), f.id).toEqual([]);
    for (const p of companyPages) {
      const m = pageMetaOf(p.e.data, companyTokens(), p.e.file);
      expect(nameErrors(tpv(`${m.h1} ${m.h1Rest ?? ''}`)), p.id).toEqual([]);
    }
    // мета и JSON-LD — без U+00A0 (50 §50.7)
    for (const a of news) expect(`${a.title}${a.h1}${a.lead}`).not.toMatch(/\u00a0/);
  });
  it('запрет-лист, кредит, латиница, капс — по видимому тексту', () => {
    for (const a of [...news, ...guides])
      lint(a.slug, `${a.title} ${a.h1} ${a.lead} ${a.body.text}`, { dates: false, guide: a.kind === 'guide' });
    for (const p of companyPages) for (const [k, r] of Object.entries(p.s)) lint(`${p.id}#${k}`, r.text, { dates: false });
  });
  it('даты легенды в исходниках — {{d}} и токены; у статьи с рынком (market) — литералы рынка', () => {
    for (const e of newsSrc) sourceDates(e.file, readFileSync(e.file, 'utf8').replace(/^\s*#.*$/gm, ''));
    for (const e of guideSrc) if (!e.data.market) sourceDates(e.file, e.body);
    for (const p of companyPages) sourceDates(p.e.file, p.e.body);
  });
  it('в исходниках новостей числа легенды — только токены', () => {
    for (const e of newsSrc) sourceDigits(e.file, e.body);
  });
  it('ссылки текстов — на опубликованные страницы, анкоры с объектом', () => {
    for (const a of [...news, ...guides]) links(a.slug, a.body.html);
    // одна цитата в анкоре: «<a>Документы» «Высокого луга</a>» — подчёркнута пара цитат с »« внутри (Н1, Н5)
    for (const a of [...news, ...guides])
      for (const [, t] of a.body.html.matchAll(/<a [^>]*>([\s\S]*?)<\/a>/g)) expect(t, a.slug).not.toMatch(/»[^«]*«/);
    for (const p of companyPages) for (const [k, r] of Object.entries(p.s)) links(`${p.id}#${k}`, r.html);
  });
});

describe('переносы номеров документов (SPEC §6.7, 30 §30.4.3)', () => {
  it('номер документа в тексте — в .nowrap с обычным дефисом (U+2011 ломал бы копирование в поиск реестра)', () => {
    for (const a of [...news, ...guides]) {
      const loose = htmlText(a.body.html.replace(/<span class="nowrap">[^<]*<\/span>/g, ' '));
      expect(loose.match(DOC_CODE) ?? [], a.slug).toEqual([]);
      expect(a.body.html, a.slug).not.toMatch(/\d\u2011\d+\u2011\d/);
    }
    // Н1 и Н5 — номер разрешения на строительство {zhk.q1.rns}
    for (const slug of ['razreshenie-na-stroitelstvo-vysokiy-lug', 'start-prodazh-vysokiy-lug'])
      expect(news.find((a) => a.slug === slug)?.body.html, slug).toMatch(/<span class="nowrap">50-00-\d{6}-\d{4}<\/span>/);
  });
});

describe('страницы компании T27 (20 §20.19, 70 §70.14, D100)', () => {
  it('даты легенды — вне H1 новостей и статей (50 §50.8 п. 5, D97): {{d}} только в title и description', () => {
    for (const e of [...newsSrc, ...guideSrc]) expect(e.data.h1, e.file).not.toMatch(/\{\{[dmqy] /);
    expect(news.find((a) => a.slug === 'start-prodazh-vysokiy-lug')?.h1).toBe('Первая очередь «Высокого луга»: старт продаж');
  });
  it('мета frontmatter: H1 с подзаголовком, title ≠ H1, description 107–147', () => {
    for (const p of companyPages) {
      expect(p.e.data.h1, p.id).toBeTruthy();
      expect(p.e.data.h1Rest, p.id).toBeTruthy();
      expect(p.e.data.description?.length ?? 0).toBeGreaterThanOrEqual(107);
    }
  });
  it('«Сданные дома» #sdannye: 9 строк, квартир в них ≥ переданных владельцам, все — в срок', () => {
    const rows = deliveredRows();
    const f = companyFacts();
    expect(rows).toHaveLength(9);
    // в сданных ЖК часть квартир ещё в продаже: передано = ранние очереди + проданные (companyFacts)
    expect(rows.reduce((s, r) => s + r.units, 0)).toBeGreaterThanOrEqual(f.handedOver);
    expect(rows.filter((r) => r.onTime)).toHaveLength(f.keys.onTime);
    expect(rows.map((r) => r.year)).toEqual([...rows.map((r) => r.year)].sort((a, b) => a - b));
    expect(rows.some((r) => r.name.includes('Высокий луг'))).toBe(false); // ВЛ не сдан (D82)
  });
  it('застройщики (D81): СЗ на каждый ЖК, сданные — договор купли-продажи', () => {
    const d = developers();
    expect(d.map((x) => x.id)).toEqual([...ZHK_IDS]);
    expect(d.find((x) => x.id === 'sl')?.contract).toBe('договор купли-продажи');
    expect(d.find((x) => x.id === 'tz')?.contract).toBe('договор участия в долевом строительстве');
  });
  it('тарифы УК /vladelcam/: 5 ЖК по тарифу снизу, ₽ без [data-price], состав из frontmatter', () => {
    const uk = ukRows(pages.get('vladelcam')?.data.uk ?? {});
    expect(uk.map((r) => r.id)).toEqual(['oy', 'sg', 'tz', 'sl', 'vl']); // равный тариф — порядок ZHK_IDS
    for (const r of uk) {
      expect(norm(r.tariff)).toMatch(/^\d+(?:–\d+)? ₽\/м² в месяц$/);
      expect(isPublished(r.href), r.href).toBe(true);
    }
    expect(() => ukRows({ oy: 'x' })).toThrow(/нет состава услуг УК для sg/);
  });
  it('«Что строим сейчас»: ЖК с недостроенными очередями из данных, concept — фразой D10 (D82)', () => {
    const { building, concept } = buildingNow();
    expect(building).toEqual(
      getCatalog()
        .projects.filter((p) => ['tz', 'oy', 'vl'].includes(p.id))
        .map((p) => p.id),
    );
    expect(concept).toEqual([{ n: 2, zhk: 'Высокий луг' }]);
    expect(inZhk(3)).toBe('в трёх жилых комплексах');
    expect(inZhk(7)).toBe('в 7 жилых комплексах');
  });
  it('гарантия (70 §70.13, D55): ДДУ и вариант ДКП одной формулировкой — /vladelcam/, /o-kompanii/, FAQ № 32', () => {
    const at = (id: string, k: string) => norm((companyPages.find((x) => x.id === id)?.s as Record<string, Rendered>)[k]?.text ?? '');
    const q32 = norm(faq.find((i) => i.id === 'q32')?.a.text ?? '');
    for (const t of [at('vladelcam', 'garantiya'), at('o-kompanii', 'garantii'), q32]) {
      expect(t).toMatch(/договору участия в долевом строительстве/);
      expect(t).toMatch(/Гарантия застройщика по договору купли-продажи/);
      // у ДКП — без закона о долевом (D55): закон упомянут только в части ДДУ, до варианта ДКП
      expect(t.split('Гарантия застройщика по договору купли-продажи')[1]).not.toMatch(/закон|214/i);
    }
    expect(at('o-kompanii', 'garantii')).not.toMatch(/указаны в договоре/);
  });
  it('мета страниц — токены компании и {{y}} раскрыты: H1 «О компании» — с года основания из данных (70 §70.14.2 п. 1)', () => {
    const p = pages.get('o-kompanii');
    if (!p) throw new Error('нет pages/o-kompanii.md');
    expect(p.data.h1Rest).toContain('{company.founded}');
    const m = pageMetaOf(p.data, companyTokens(), p.file);
    expect(m.h1Rest).toBe(`Кварталы и клубные дома у воды и леса в Подмосковье — с ${getCatalog().company.founded} года`);
    for (const [, e] of pages)
      if (e.data.title) expect(Object.values(pageMetaOf(e.data, companyTokens(), e.file)).join(' '), e.id).not.toMatch(/[{}]/);
    expect(() => pageMetaOf({ title: 'a', h1: '{company.nope}', description: 'b' }, companyTokens(), 'тест')).toThrow(/неизвестный токен/);
  });
  it('/o-proekte/: легенда и рынок — датами данных, #messendzhery — секция', () => {
    const p = companyPages.find((x) => x.id === 'o-proekte');
    expect(norm(p?.s.daty.text ?? '')).toContain(`Легенда — на ${norm(dateText(getCatalog().asOf))}`);
    expect(p?.s.messendzhery.text).toMatch(/MAX/);
  });
});
