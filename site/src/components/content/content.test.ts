// Самопроверка текстов зоны content (D94, 50 §50.13, 70 §70.8–70.9): покрытие landings.json, объём, уникальность
// шинглами по 5 слов, [kw-stuff], запрет-лист, реклама кредита вне [data-ad], литералы чисел, ссылки, FAQ.
// Гейты qa-gates (lint-content, lint-ads, uniqueness) идут по dist; здесь — те же правила по исходникам, до сборки.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FACET_LABELS, isPublished } from '../../lib/published.ts';
import { match } from '../../lib/routes.ts';
import { faqEntries, pageEntries, zhkEntries } from './fs.ts';
import { CATALOG_PAGE_ID, buildFaq, buildZhkText, faqGroups, faqPageNode, facetPageId, renderLanding } from './texts.ts';
import { FAQ_GROUPS, ZHK_SECTIONS } from './schema.ts';
import { renderMd, type Rendered } from './render.ts';
import { companyTokens } from './dict.ts';
import { tokenKeys } from './tokens.ts';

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

// ── Правила 70 §70.8–70.9 (подмножество по видимому тексту) ──
const B = String.raw`(?<![\p{L}\d])`;
const E = String.raw`(?![\p{L}\d])`;
const BAN = new RegExp(
  [
    B +
      String.raw`(?:лучш|уникальн|элитн|престижн|эксклюзивн|идеальн|роскошн|единственн|доходност|окупаем|гарантиру|гарантированн|сдадим|успей)`,
    B + String.raw`сам(?:ый|ая|ое|ые|ого|ой|ому|ую|ым|ыми|ых)` + E,
    String.raw`без переплат|без удорожани|в шаговой доступности|экологически чист|в подарок|вид навсегда`,
    String.raw`(?<![\d,.])0\s?%|осталось\s+\d|цен\p{L}*\s+(?:раст|выраст)`,
    String.raw`(?:перв\p{L}*|№\s?1|лидер\p{L}*)\s+(?:застройщик|девелопер)`,
    B + String.raw`(?:лобби|шоурум|лаунж|коммьюнити|сторадж|ресепшен|смарт|вью|велнес|спа)` + E,
  ].join('|'),
  'iu',
);
const N = String.raw`\d+(?:[.,]\d+)?(?:\s?[–—-]\s?\d+(?:[.,]\d+)?)?`;
const AD_RE = new RegExp(
  [
    String.raw`₽\s?\/\s?мес`,
    String.raw`(?:тыс\.?|млн)\s?₽?\s?(?:\/|в)\s?мес`,
    String.raw`(?<!раз\s)в\s+месяц`,
    String.raw`ежемесячн\p{L}*\s+плат`,
    String.raw`плат[её]ж\p{L}*\s+(?:от|—|–|-|:)?\s*\d`,
    B + String.raw`(?:ипотек\p{L}*|под|от|ставк\p{L}*)\s*[—–:-]?\s*` + N + String.raw`\s?%`,
    String.raw`%\s*годовых`,
    String.raw`взнос\p{L}*\s*[—–:-]?\s*(?:от\s+)?\d`,
    B + String.raw`ПВ(?![\p{L}\d])`,
    String.raw`без\s+(?:первоначальн\p{L}*\s+)?взнос\p{L}*`,
    B + String.raw`ПСК(?![\p{L}\d])\s*[—–:-]?\s*(?:от\s+)?\d`,
    String.raw`(?:срок|сумм)\p{L}*\s+кредит\p{L}*\s*[—–:-]?\s*(?:до\s+|от\s+)?\d`,
    String.raw`лимит\p{L}*(?:\s+семейн\p{L}*)?(?:\s+ипотек\p{L}*)?\s*[—–:-]?\s*(?:до\s+)?\d`,
  ].join('|'),
  'iu',
);
/** Латиница вне разрешённого (70 §70.9 [latin]): домены — да, слова — нет */
const latinWords = (text: string) =>
  (text.replace(/\b[\w.-]+\.(?:ru|рф|example)\b/g, '').match(/[A-Za-z]{2,}/g) ?? []).filter(
    (w) => !/^(?:MAX|IT|PDF|VK|[IVX]{1,4})$/.test(w),
  );
const norm = (s: string) =>
  s
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/[\u2011]/g, '-')
    .replace(/\u2060/g, '');

function lint(where: string, text: string) {
  const t = norm(text);
  expect(BAN.exec(t)?.[0], `${where}: запрет-лист`).toBeUndefined();
  expect(AD_RE.exec(t)?.[0], `${where}: условия кредита вне [data-ad]`).toBeUndefined();
  expect(latinWords(t), `${where}: латиница`).toEqual([]);
  expect(t, `${where}: «!»`).not.toMatch(/!/);
  expect(t.match(/\p{Lu}{5,}/gu)?.filter((w) => !['ЕИСЖС', 'ЕГРЮЛ'].includes(w)) ?? [], `${where}: капс`).toEqual([]);
  expect(t, `${where}: «Окоём» с «ё»`).not.toMatch(/Окоем/);
  expect(t, `${where}: даты легенды литералами`).not.toMatch(
    /\d{1,2}\s(?:январ|феврал|март|апрел|ма[йя]|июн|июл|август|сентябр|октябр|ноябр|декабр)|\d{2}\.\d{2}\.20\d{2}|20\d{2}-Q\d/iu,
  );
}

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

describe('объём (50 §50.13, D94 п. 5)', () => {
  it.each(zt.map((z) => [z.zhk, z] as const))('ЖК %s: секции 80–200 слов, рукописных ≥ 500', (_, z) => {
    for (const k of ZHK_SECTIONS) {
      expect(z.sections[k].words, `${z.zhk}#${k}`).toBeGreaterThanOrEqual(80);
      expect(z.sections[k].words, `${z.zhk}#${k}`).toBeLessThanOrEqual(200);
    }
    const total = ZHK_SECTIONS.reduce((s, k) => s + z.sections[k].words, 0) + z.faq.reduce((s, f) => s + f.a.words, 0);
    expect(total).toBeGreaterThanOrEqual(500);
  });
  it('T05/T05t ≥ 80, T16 ≥ 150, T15 ≥ 150 слов', () => {
    for (const { r, text } of texts) expect(text.words, r.path).toBeGreaterThanOrEqual(r.t === 'T16' ? 150 : 80);
    expect(catalog.words).toBeGreaterThanOrEqual(150);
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
  it('в исходниках ЖК и подборок числа — только токены', () => {
    for (const e of zhk) sourceDigits(e.file, readFileSync(e.file, 'utf8').replace(/^---[\s\S]*?\nzhk:/m, 'zhk:'));
    for (const [, e] of pages) if (e.id.startsWith('kvartiry')) sourceDigits(e.file, e.body);
  });
  it('цена в тексте — только в [data-price] (D105): порог семейной ипотеки', () => {
    const fam = texts.find((x) => x.r.facet === 'pod-semeynuyu-ipoteku');
    expect(fam?.text.html).toMatch(/<span data-price="\d+">[^<]*млн\s₽<\/span>/);
    for (const { r, text } of texts) {
      const outside = text.html.replace(/<span data-price="\d+">[^<]*<\/span>/g, '');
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
  it('39 ответов q1…q39 в 8 группах по порядку', () => {
    expect(faq.map((i) => i.id)).toEqual(Array.from({ length: 39 }, (_, i) => `q${i + 1}`));
    const groups = faqGroups(faq);
    expect(groups.map((g) => g.key)).toEqual(FAQ_GROUPS.map((g) => g.key));
    expect(groups.flatMap((g) => g.items.map((i) => i.n))).toEqual(faq.map((i) => i.n)); // группы — подряд
  });
  it('вопросы уникальны по сайту: /faq/ и свои вопросы ЖК не пересекаются ([question])', () => {
    const qs = [...faq.map((i) => i.q), ...zt.flatMap((z) => z.faq.map((f) => f.q))].map((q) => norm(q).toLowerCase());
    expect(new Set(qs).size).toBe(qs.length);
    for (const z of zt) expect(z.faq.length).toBeLessThanOrEqual(2);
  });
  it('FAQPage = видимым вопросам и ответам', () => {
    const node = faqPageNode(faq, 'https://localhost/faq/');
    expect(node['@id']).toBe('https://localhost/faq/#faq');
    expect(node.mainEntity).toHaveLength(39);
    expect(node.mainEntity[2]?.name).toBe('Можно забронировать квартиру?');
    expect(norm(node.mainEntity[2]?.acceptedAnswer.text ?? '')).toMatch(/^Да, бесплатно\. Бронь действует 72 часа/);
    expect(node.mainEntity.every((q) => !/[<>{}\u2060\u2011]/.test(q.acceptedAnswer.text))).toBe(true);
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
