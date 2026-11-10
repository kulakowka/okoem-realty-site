#!/usr/bin/env node
// Линт контента (SPEC §6.5, 70 §70.9, D7, D37, D105): запрет-лист 08 §2.8 и 01 §6, словарь D37, латиница, «ё», «!», капс
// — по dist; литералы цен, сроков и дат легенды, «одна правда» легенды — по src. usage:
//   node scripts/lint-content.mjs [--dist dist-audit] [--zone <z>] [--root <site/>] [--review f.md] [--only …] [--json f]
//                                 [--quiet]                                    — dist; legal-review.md — своей сборки или --review
//   node scripts/lint-content.mjs --src [--root <site/>] [--only …]             — src (verify, шаг 2)
// Области (70 §70.9): полная — как lint-ads, но с [data-ad] ([ban] [ctx] [d37] [review]); узкая — видимый текст, alt,
//   title, aria-label, placeholder, description, og:title, og:description, og:image:alt, JSON-LD name·headline·
//   description·text, фиды name·description, PDF ([latin] [caps] [bang] [yo]). <code>, <kbd> — вне [latin].
// [review] — предупреждения и legal-review.md (вместе с документами `review: legal`); [token] — неразрешённые {…}, {{, }} в
// тексте, мете, JSON-LD, фидах и llms.txt ({x} острова — только в <template>); [stub] — заглушка D125 (до интеграции △).
// PDF — не здесь: pdf-check в составе lint-ads. src: [literals] [legend-words] [legend-dates] [offers] [one-price]
// [warranty] [legend-sync].
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import picomatch from 'picomatch';
import { attrSegments, B, E, PRICE_RE, around, fileSegments, hits, ldSegments, normalize, textSegments } from './lint-ads.mjs';
import {
  MIXED_WORD,
  Report,
  SITE_DIR,
  cliArgs,
  epochOf,
  distMissing,
  finish,
  gateOptions,
  importFrom,
  loadContext,
  loadSite,
  onlyGuard,
  pendingOf,
} from './seo-assert.mjs';

/** Коды lint-content: dist и --src (--only сверяется с ними) */
export const CODES = ['ban', 'ctx', 'd37', 'review', 'latin', 'caps', 'bang', 'yo', 'date-text', 'token', 'stub', 'literals', 'legend-words', 'legend-dates', 'offers', 'one-price', 'warranty', 'legend-sync']; // prettier-ignore

// ═════════ словари 70 §70.9 ═════════

const re = (src, flags = 'giu') => new RegExp(src, flags);
/** [ban] основы — левая граница, префикс (D105 п. 1) */
const BAN_STEMS = ['лучш\\p{L}*', 'уникальн', 'элитн', 'престижн', 'эксклюзивн', 'идеальн', 'роскошн', 'единственн', 'доходност', 'окупаем', 'гарантиру', 'гарантированн', 'сдадим', 'успе(?:й|йте)']; // prettier-ignore
/** [ban] точечные слова и фразы: B…E; у фраз с основой в конце — только B */
const BAN_WORDS = [
  `${B}сам(?:ый|ая|ое|ые|ого|ой|ому|ую|ым|ыми|ых)${E}`,
  `${B}без\\s+переплат`,
  `${B}без\\s+удорожани`,
  '(?<![\\d,.])0\\s?%',
  `${B}в\\s+шаговой\\s+доступности${E}`,
  `${B}экологически\\s+чист`,
  `${B}в\\s+подарок${E}`,
  `${B}одобрени\\p{L}*\\s+100\\s?%`,
  `${B}цен\\p{L}*\\s+(?:раст|выраст)`,
  `${B}вид\\s+навсегда${E}`,
  `${B}осталось\\s+\\d`,
];
const CTX = [`${B}(?:перв\\p{L}*|№\\s?1|лидер\\p{L}*)\\s+(?:застройщик|девелопер|по\\s|в\\s|среди)`, `${B}скидк\\p{L}*\\s+до\\s+\\d`];
/** [d37] (D37, 08 §5): слово → замена; формы склонения — до 3 букв окончания */
export const D37 = [
  ['лобби', 'холл или вестибюль'],
  ['шоурум\\p{L}{0,3}', 'демонстрационный зал'],
  ['лаунж\\p{L}{0,3}', 'гостиная'],
  ['коммьюнити', 'сообщество'],
  ['сторадж\\p{L}{0,3}', 'кладовая'],
  ['ресепшен\\p{L}{0,3}', 'стойка консьержа'],
  ['смарт', 'русское слово'],
  ['вью', 'вид'],
  ['велнес\\p{L}{0,3}', 'русское слово'],
  ['спа', 'русское слово'],
  ['(?<!\\()трейд-ин(?!\\))', 'обмен квартиры (трейд-ин)'],
  ['SMS', 'СМС'],
  ['e-?mail', 'электронная почта'],
];
const REVIEW = [`${B}пентхаус\\p{L}*`, `${B}таунхаус\\p{L}*`, `${B}сити-вилл\\p{L}*`];
/** [latin] — можно (70 §70.9) */
const LATIN_OK = [
  /https?:\/\/\S+|www\.\S+/giu, // URL
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/giu, // почта
  /(?<![\p{L}\d-])[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:ru|рф|com|org|net|io|me|app|dev|su)(?![\p{L}\d])/giu, // домены
  /(?<![\p{L}\d])[IVX]{1,4}(?![\p{L}\d])/gu, // римские
  /(?<![\p{L}\d])(?:MAX|IT|PDF|VK|Telegram|Firebase|Google LLC|Higgsfield|Astro|WCAG|AA|VoiceOver|iOS|axe)(?![\p{L}\d])/gu,
  /(?<![\p{L}\d])cookies?(?![\p{L}\d])/giu,
  /(?<![\p{L}\d])JavaScript(?![\p{L}\d])/gu, // <noscript> форм — нормативный текст 80 §80.4 (вопрос к ядру — docs/zones/qa-gates.md)
  /(?<![\p{L}\d])IP(?=-адрес)/gu, // «IP-адрес» — финальный текст 70 §70.14.3 и баннера документов (вопрос к ядру — список 70 §70.9)
];
/** Токен острова «{choice}» — можно только в <template> (подставит JS); в живом тексте — [token] */
const ISLAND_TOKEN = /\{[A-Za-z_]+\}/gu;
/** [token]: неразрешённая подстановка — «{x}», «{x.y}», «{x:fmt}», «{{», «}}» */
export const TOKEN_LEFT = /\{\{[^{}]{0,80}\}\}|\{[^{}\s]{1,60}\}|\{\{|\}\}/gu;
/** Остатки подстановок в тексте; в шаблоне острова «{x}» — можно */
export function tokenHits(s, { tpl = false } = {}) {
  const t = tpl ? String(s).replace(ISLAND_TOKEN, (m) => ' '.repeat(m.length)) : String(s);
  return hits(t, TOKEN_LEFT);
}
/** Заглушка межзонного компонента (D125): «… появится вместе с зоной X» — предупреждение [stub] */
export const STUB_RE = /появ(?:и|я)тся вместе с зоной ([a-z-]+)/u;
/** Фраза-метка заглушки — только она (имя зоны латиницей); прочие слова предложения линтуются: «Лучшие … появятся …» — [ban] */
export const STUB_PHRASE = /появ(?:и|я)тся вместе с зоной [a-z-]+/gu;
const CAPS_OK = new Set(['ЕИСЖС', 'ЕГРЮЛ', 'СНИЛС', 'ОКТМО']);
/** {x:text} — «1 ноября 2026 года» (70, обозначения): дата словами без «года» — предупреждение */
const DATE_TEXT = /(?<!\d)\d{1,2} (?:января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря) 20\d{2}(?! г)/gu;

/**
 * Нарушения в строке текста
 * @param {string} s — текст (нормализуется)
 * @param {{ full?: boolean, narrow?: boolean, guide?: boolean, code?: boolean, tpl?: boolean }} o — области; guide — p/li
 *   статьи-гайда (там «элитн» можно); code — <code>/<kbd> (вне [latin] и [token]); tpl — <template> (токены острова {x})
 * @returns {{ rule: string, msg: string, warn?: boolean }[]}
 */
export function contentHits(s, o = {}) {
  const t = o.tpl ? normalize(s).replace(ISLAND_TOKEN, (m) => ' '.repeat(m.length)) : normalize(s);
  const out = [];
  const ctxOf = (h) => around(t, h.at, h.m.length);
  if (o.full) {
    for (const stem of BAN_STEMS)
      for (const h of hits(t, re(B + stem))) {
        if (stem === 'элитн' && o.guide) continue;
        out.push({ rule: 'ban', msg: `«${h.m}» — запрет-лист (08 §2.8): ${ctxOf(h)}` });
      }
    for (const w of BAN_WORDS) for (const h of hits(t, re(w))) out.push({ rule: 'ban', msg: `«${h.m}» — запрет-лист: ${ctxOf(h)}` });
    for (const w of CTX)
      for (const h of hits(t, re(w))) out.push({ rule: 'ctx', msg: `«${h.m}» — превосходство без доказательства: ${ctxOf(h)}` });
    for (const [w, fix] of D37)
      for (const h of hits(t, re(B + w + E))) out.push({ rule: 'd37', msg: `«${h.m}» → «${fix}» (D37): ${ctxOf(h)}` });
    for (const w of REVIEW)
      for (const h of hits(t, re(w))) out.push({ rule: 'review', msg: `«${h.m}» — на проверку юристу (D37)`, warn: true });
  }
  if (o.narrow) {
    if (!o.code) {
      const rest = LATIN_OK.reduce((x, r) => x.replace(r, (m) => ' '.repeat(m.length)), t);
      for (const h of hits(rest, /[A-Za-z]{2,}/gu)) out.push({ rule: 'latin', msg: `латиница «${h.m}» (168-ФЗ, 53-ФЗ): ${ctxOf(h)}` });
      // гомоглиф: «oт 6 %» с латинской o — одно слово из двух алфавитов (обход AD_RE и словарей)
      for (const h of hits(rest, MIXED_WORD))
        out.push({ rule: 'latin', msg: `слово из двух алфавитов «${h.m}» — латиница внутри кириллицы: ${ctxOf(h)}` });
    }
    for (const h of hits(t, /\p{Lu}{5,}/gu))
      if (!CAPS_OK.has(h.m)) out.push({ rule: 'caps', msg: `капс «${h.m}» — только CSS text-transform` });
    for (const h of hits(t, /!/gu)) out.push({ rule: 'bang', msg: `«!» в тексте (70 §70.16): ${ctxOf(h)}` });
    for (const h of hits(t, re(`${B}Окоем`))) out.push({ rule: 'yo', msg: `«${h.m}» — «Окоём» с «ё»` });
    for (const h of hits(t, DATE_TEXT))
      out.push({ rule: 'date-text', msg: `«${h.m}» — {x:text} пишется «… года» (70, обозначения)`, warn: true });
  }
  if (!o.code) for (const h of tokenHits(t)) out.push({ rule: 'token', msg: `неразрешённый токен «${h.m}»: ${ctxOf(h)}` });
  return out;
}

// ═════════ dist ═════════

/** Правила страницы: полная область — весь текст; узкая — без <code>/<kbd> для [latin] */
export function checkPage(p, ctx, r, review) {
  const pend = pendingOf(ctx, p.t, p.path);
  const seen = new Set();
  const put = (h, where) => {
    const msg = `${h.msg}${where ? ` (${where})` : ''}`;
    if (!h.warn) return r.add(h.rule, p.path, msg, pend);
    if (seen.has(h.msg)) return; // предупреждение — раз на страницу
    seen.add(h.msg);
    r.warn(h.rule, p.path, msg);
    if (h.rule === 'review') review.push([p.path, h.msg]);
  };
  const stubs = new Set();
  for (const s of textSegments(p.body)) {
    // заглушка D125: фразу-метку убираем, остаток сегмента линтуем как обычно
    const stub = STUB_RE.exec(s.text);
    if (stub) stubs.add(stub[1]);
    const text = stub ? s.text.replace(STUB_PHRASE, ' ') : s.text;
    for (const h of contentHits(text, { full: true, narrow: true, guide: s.guide, code: s.code, tpl: s.tpl })) put(h);
  }
  for (const z of stubs)
    if (ctx.integrated) r.add('stub', p.path, `заглушка зоны ${z} (D125) на интеграции — компонент не подключён`);
    else r.warn('stub', p.path, `заглушка зоны ${z} (D125)`);
  for (const a of [...attrSegments(p), ...ldSegments(p.ld)])
    for (const h of contentHits(a.text, { full: true, narrow: a.narrow, tpl: a.tpl })) put(h, a.where);
}

/** Документы `review: legal` (70 §70.18) — во frontmatter src/content/** */
export function reviewDocs(dir = join(SITE_DIR, 'src/content')) {
  if (!existsSync(dir)) return [];
  return walk(dir)
    .filter((f) => /\.mdx?$/.test(f))
    .filter((f) => /^---[\s\S]*?^review:\s*legal\s*$[\s\S]*?^---/m.test(readFileSync(f, 'utf8')))
    .map((f) => relative(SITE_DIR, f));
}

/** dist-report/legal-review.md: слова «на проверку» по страницам и документы review: legal */
export function writeReview(file, rows, docs) {
  const by = new Map();
  for (const [path, msg] of rows) {
    const k = msg.toLocaleLowerCase('ru');
    by.set(k, [...(by.get(k) ?? []), path]);
  }
  const out = [
    '# На проверку юристу (70 §70.9 [review], §70.18)',
    '',
    `Слов: ${rows.length} · документов review: legal — ${docs.length}`,
    '',
  ];
  out.push('## Слова', '', ...(by.size ? [...by].map(([m, ps]) => `- ${m} — ${[...new Set(ps)].length} стр.: ${[...new Set(ps)].slice(0, 8).join(', ')}${ps.length > 8 ? ' …' : ''}`) : ['Нет.']), ''); // prettier-ignore
  out.push('## Документы `review: legal`', '', ...(docs.length ? docs.map((d) => `- \`${d}\``) : ['Нет.']), '');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, out.join('\n'));
}

/** Гейт по dist */
export async function run(ctx, only = []) {
  const r = new Report(only);
  const site = loadSite(ctx.dist);
  const review = [];
  for (const p of site.pages) checkPage(p, ctx, r, review);
  for (const f of await fileSegments(ctx, site.files)) {
    if (!f.segs) continue; // нет входов OG — предупреждает lint-ads
    const seen = new Set(); // предупреждение — раз на файл
    for (const s of f.segs)
      for (const h of contentHits(s.text, { full: true, narrow: s.narrow })) {
        if (!h.warn) r.add(h.rule, f.path, `${h.msg} (${s.where})`);
        else if (!seen.has(h.msg)) {
          seen.add(h.msg);
          r.warn(h.rule, f.path, h.msg);
          if (h.rule === 'review') review.push([f.path, h.msg]);
        }
      }
  }
  if (ctx.reviewFile) writeReview(ctx.reviewFile, review, reviewDocs(join(ctx.root ?? SITE_DIR, 'src/content')));
  return { pages: site.pages.length, files: site.files.length, errors: r.errors, warnings: r.warnings };
}

// ═════════ src ═════════

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name));
}
/** Без комментариев кода и разметки — литералы ищем в том, что увидит посетитель или соберёт шаблон */
export function stripComments(src) {
  return src
    .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\{?\/\*[\s\S]*?\*\/\}?/g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:\\'"`])\/\/[^\n]*/g, (m, a) => a + ' '.repeat(m.length - a.length));
}
/** Frontmatter Markdown (простой YAML: ключ: значение) */
const frontmatter = (src) => /^---\n([\s\S]*?)\n---/.exec(src)?.[1] ?? '';
const isMarketGuide = (rel, src) => /^src\/content\/guides\//.test(rel) && /^market:\s*true\s*$/m.test(frontmatter(src));
const lineOf = (src, at) => src.slice(0, at).split('\n').length;

/** [literals] 70 §70.9 дословно: «20 минут» — тоже литерал */
const LITERALS_ASTRO = [/\d\s?(?:₽|млн|тыс\.|%|км|м²|мин)/gu, /\d{2}\.\d{2}\.20\d{2}/gu];
const MONTHS = '(?:январ|феврал|март|апрел|ма[йя]|июн|июл|август|сентябр|октябр|ноябр|декабр)';
const LEGEND_WORDS = [re(`(?<!\\d)\\d{1,2}\\s${MONTHS}\\p{L}*`), re(`${B}${MONTHS}\\p{L}*\\s20\\d{2}`)];
const LEGEND_DATES = [/\d{2}\.\d{2}\.20\d{2}/gu, /20\d{2}-Q\d/gu];
/** [legend-dates]: где даты легенды литералами можно (SPEC §6.5) */
const DATES_FREE = picomatch(
  [
    'src/data/{market.json,mortgage-programs.json,projects.yaml}',
    'src/data/catalog/**',
    'src/.generated/**',
    'src/content/legal/**',
    'src/dev/**',
    '**/*.test.*',
    '**/*.fixture.json',
  ],
  { dot: true },
);
const TOKENS = /\{\{[^}]*\}\}/g;

/**
 * Проверка исходников (шаг 2 verify): литералы в шаблонах и контенте, даты легенды
 * @param {{ files: { rel: string, src: string }[], reference?: number[] }} o
 * @param {Report} r
 */
export function checkSrc(o, r) {
  const okRub = new Set([2e6, 3e6, 10e6, 30e6, ...(o.reference ?? [])]);
  for (const { rel, src } of o.files) {
    const code = /\.(?:astro|ts|mjs|js)$/.test(rel) ? stripComments(src) : src;
    if (/^src\/(?:components|pages|layouts)\/.+\.astro$/.test(rel))
      for (const lr of LITERALS_ASTRO)
        for (const h of hits(code, lr)) r.add('literals', `${rel}:${lineOf(code, h.at)}`, `литерал «${h.m}» в шаблоне — только из данных`);
    if (rel.startsWith('src/content/')) {
      for (const h of hits(
        src.replace(TOKENS, (m) => ' '.repeat(m.length)),
        PRICE_RE,
      )) {
        const v = normalize(h.m).replace(/\s/g, '');
        const n = Number(v.replace(/[^\d,.]/g, '').replace(',', '.')) * (/млн/.test(v) ? 1e6 : /тыс/.test(v) ? 1e3 : 1);
        if (![...okRub].some((x) => Math.abs(x - n) < 1))
          r.add('literals', `${rel}:${lineOf(src, h.at)}`, `сумма «${h.m.trim()}» в контенте — только константы закона и market.reference`);
      }
      if (!isMarketGuide(rel, src)) {
        const plain = src.replace(TOKENS, (m) => ' '.repeat(m.length));
        for (const lw of LEGEND_WORDS)
          for (const h of hits(plain, lw))
            r.add('legend-words', `${rel}:${lineOf(src, h.at)}`, `дата легенды «${h.m}» литералом — токен {{d …}}/{{m …}} (D7)`);
      }
    }
    if (!DATES_FREE(rel) && !isMarketGuide(rel, src))
      for (const ld of LEGEND_DATES)
        for (const h of hits(
          code.replace(TOKENS, (m) => ' '.repeat(m.length)),
          ld,
        ))
          r.add('legend-dates', `${rel}:${lineOf(code, h.at)}`, `«${h.m}» — дата легенды вне данных (D7)`);
  }
}

const DAY = 864e5;
/**
 * Акции (70 §70.6.1, §70.6.4): title/seoTitle без цифр, seoTitle ≤ 40, conditions ≤ 600 без дат и организатора; у
 * активной акции до конца ≥ 7 дней от эпохи
 * @param {{ id: string, title?: string, seoTitle?: string, conditions?: string, organizer?: string, end: string }[]} offers
 * @param {Report} r
 * @param {{ epoch: string, devName?: Map<string, string> }} o
 */
export function checkOffers(offers, r, { epoch, devName = new Map() }) {
  for (const o of offers) {
    const at = `offers.yaml ${o.id}`;
    for (const k of ['title', 'seoTitle'])
      if (/[\d%]/u.test(o[k] ?? '')) r.add('offers', at, `${k} «${o[k]}» с цифрой или «%» (70 §70.6.1)`);
    if ((o.seoTitle ?? '').length > 40) r.add('offers', at, `seoTitle ${o.seoTitle.length} > 40`);
    const c = o.conditions ?? '';
    if (/\d{1,2}\s(?:январ|феврал|март|апрел|ма[йя]|июн|июл|август|сентябр|октябр|ноябр|декабр)/iu.test(c))
      r.add('offers', at, 'conditions с датой — срок только из start/end');
    if (c.length > 600) r.add('offers', at, `conditions ${c.length} > 600 знаков (70 §70.6.1)`);
    const org = devName.get(o.organizer ?? '') ?? o.organizer;
    if (/Организатор/u.test(c) || (org && c.includes(org)))
      r.add('offers', at, 'conditions с организатором — он из organizer (70 §70.6.1)');
    const end = String(o.end).slice(0, 10);
    const left = Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${epoch}T00:00:00Z`)) / DAY); // end − LEGEND_EPOCH, дни
    if (end >= epoch && left < 7) r.add('offers', at, `end − эпоха = ${left} дн. < 7 (${end}, эпоха ${epoch}, 70 §70.6.4)`);
  }
}
/** D11: одна цена — allowPaymentMethodDiscount === false (src/lib/pricing.ts); нет поля — тоже ошибка */
export function checkPricing(mod, r) {
  if (mod?.allowPaymentMethodDiscount !== false)
    r.add('one-price', 'src/lib/pricing.ts', `allowPaymentMethodDiscount = ${String(mod?.allowPaymentMethodDiscount)} ≠ false (D11)`);
}
/** Гарантии ≥ закона (70 §70.13): warranty.lawMin — контракт data, без него правило не молчит */
export function checkWarranty(w, r) {
  if (!Array.isArray(w?.lawMin) || w.lawMin.length !== 3)
    return r.add('warranty', 'company.ts', 'нет warranty.lawMin [конструктив, инженерия, отделка] — контракт data');
  const [s, e, f] = w.lawMin;
  if (!(w.structureYears >= s && w.equipmentYears >= e && w.finishYears >= f))
    r.add('warranty', 'company.ts', `гарантии ${w.structureYears}/${w.equipmentYears}/${w.finishYears} < закона ${s}/${e}/${f}`);
}
/** «Одна правда» легенды — legendSync() data; нет функции — ошибка */
export function checkLegendSync(idx, cat, r) {
  if (typeof idx?.legendSync !== 'function')
    return r.add('legend-sync', 'data', 'нет legendSync() в lib/catalog/indexes.ts — контракт data');
  for (const m of idx.legendSync(cat)) r.add('legend-sync', 'data', m);
}

/** Данные data для src-правил (рабочая копия root): акции, одна цена, гарантии, legendSync() */
export async function checkData(r, root = SITE_DIR, epoch = epochOf(root)) {
  const idx = await importFrom(root, 'src/lib/catalog/indexes.ts');
  const { getCatalog } = await importFrom(root, 'src/lib/catalog/load.ts');
  const cat = getCatalog();
  checkOffers(cat.offers, r, { epoch, devName: new Map(cat.developers.map((d) => [d.id, d.legalName])) });
  checkPricing(await importFrom(root, 'src/lib/pricing.ts'), r);
  checkWarranty(cat.company.warranty, r);
  checkLegendSync(idx, cat, r);
  return cat.market.reference;
}

/** Исходники для --src: шаблоны, контент, данные, библиотеки */
export function srcFiles(dir = SITE_DIR) {
  const root = join(dir, 'src');
  return walk(root)
    .filter((f) => /\.(?:astro|ts|mjs|js|md|mdx|yaml|yml|json)$/.test(f))
    .map((f) => ({ rel: relative(dir, f).split('\\').join('/'), src: readFileSync(f, 'utf8') }));
}

/** CLI: без top-level await — иначе динамический import() модулей гейтов (pdf-check, lint-content) ждёт сам себя */
async function main() {
  const args = cliArgs(process.argv.slice(2));
  const only = args.only
    ? String(args.only)
        .split(',')
        .map((x) => x.trim())
    : [];
  onlyGuard('lint-content', only, CODES);
  if (args.src) {
    const root = args.root ? resolve(String(args.root)) : SITE_DIR; // --root — site/ другой рабочей копии
    const r = new Report(only);
    const reference = await checkData(r, root);
    const nums = [];
    JSON.stringify(reference ?? {}, (_, v) => (typeof v === 'number' && nums.push(v), v));
    const files = srcFiles(root);
    checkSrc({ files, reference: nums }, r);
    return finish('lint-content --src', { errors: r.errors, warnings: r.warnings }, args, `${files.length} файлов`);
  }
  const o = gateOptions(args);
  if (distMissing('lint-content', o.dist)) return 1;
  // legal-review.md — своей сборки (dist-report/) или по явному --review; рядом с чужой сборкой гейт ничего не пишет
  // (проверяющий гейт без побочных файлов, ревью r1·10.11)
  const own = o.dist === resolve(SITE_DIR, 'dist-audit') || o.dist === resolve(SITE_DIR, process.env.OUT_DIR ?? 'dist-audit');
  const reviewFile = args.review ? resolve(String(args.review)) : own ? join(SITE_DIR, 'dist-report/legal-review.md') : null;
  const ctx = { ...(await loadContext({ ...o, data: false })), root: o.root, reviewFile };
  const res = await run(ctx, o.only);
  return finish('lint-content', res, args, `${res.pages} страниц, ${res.files} файлов`);
}

if (import.meta.main) main().then((code) => process.exit(code));
