#!/usr/bin/env node
// SEO-гейт по dist (SPEC §6.4, 50 §50.6–§50.14; порт seo-assert «Сажени» с правилами «Окоёма») и общая библиотека разбора
// dist для link-graph, uniqueness и feeds-assert. usage:
//   node scripts/seo-assert.mjs [--dist dist-audit] [--mode open|closed|prod] [--site https://localhost] [--zone <z>]
//                                [--only код,код] [--json <файл>] [--quiet]
// Вывод: «✗ [код] /путь/: суть» — ошибка, «△ [код] …» — предупреждение: шаблон (templates.json pending, D112) или файл
// чужой зоны ещё не сдан; exit 1 — есть ошибки. Сайт — --site, PUBLIC_SITE_URL или https://localhost (профиль audit).
// Правила: [h1] [morph] [len] [desc-all] [intent-kw] [h1-title] [nbsp] [repeat] [canonical] [canonical-target] [404]
//   [og] [mode] [robots] [clean-param-sync] [llms] [asset-noindex] [favicon] [route-contract] [redirect-chain]
//   [sitemap] [lastmod] [imgloc] [jsonld] [jsonld-id] [schema-req] [schema-ban] [jsonld-visible] [dup] [question]
//   [ad-meta] [price-sync] [count-sync] [facet-min]. Граф ссылок — link-graph.mjs, тексты — uniqueness.mjs, фиды — feeds-assert.mjs.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import picomatch from 'picomatch';
import { hosting } from '../hosting.config.mjs';
import { FILES, match } from '../src/lib/routes.ts';
import { AD_KEYS, QUERY_KEYS, cleanParam } from '../src/lib/query.ts';
import { loadTemplates } from './qa/templates.mjs';
import { loadZones } from './zone-guard.mjs';

export const SITE_DIR = fileURLToPath(new URL('..', import.meta.url));
export const BRAND = 'Окоём';
export const B = ` | ${BRAND}`;
export const DEMO_SUFFIX = ' · демо';
export const DEMO_PREFIX = 'Демо-проект. ';
export const TITLE_MAX = 60;
export const DESC = { min: 120, max: 160 };
export const EPOCH_DEFAULT = '2026-11-01'; // verify, зоны, тесты (D7)
/** numberOfRooms студии: roomsLegal = null (10 §10.6), schema.org и core — 1 (решение гейта до D ядра) */
export const STUDIO_ROOMS = 1;
export const BOTS = ['yandex', 'googlebot', 'bingbot'];
/** ИИ-боты robots.txt в closed (50 §50.11) */
export const AI_BOTS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-SearchBot',
  'Claude-User',
  'PerplexityBot',
  'Perplexity-User',
  'CCBot',
  'Google-Extended',
  'Applebot-Extended',
  'YandexAdditional',
  'YandexAdditionalBot',
];
/** Шаблоны с title из frontmatter: « · демо» — только если итог ≤ 60 (50 §50.8) */
const FRONTMATTER = new Set(['T22', 'T23a', 'T27', 'T28', 'T28d']);
const OG_RAZDEL = ['razdel-kvartiry', 'razdel-kak-kupit', 'razdel-novosti', 'razdel-o-kompanii', 'default'];
export const OG_MAX = 120 * 1024;
/** Фавиконы и манифест (30 §30.16.2) */
export const FAVICONS = [
  'favicon.svg',
  'favicon.ico',
  'favicon-120.png',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'site.webmanifest',
];

// ═════════ текст ═════════

const ENT = {
  nbsp: '\u00a0',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  laquo: '«',
  raquo: '»',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  shy: '\u00ad',
  thinsp: '\u2009',
  times: '×',
  minus: '−',
  deg: '°',
  sup2: '²',
  middot: '·',
  rsquo: '’',
  lsquo: '‘',
  ldquo: '“',
  rdquo: '”',
  bdquo: '„',
  numero: '№',
};
/** HTML-сущности → символы */
export const decode = (s) =>
  String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (m, e) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENT[e] ?? m),
  );
/** Для сравнения: пробелы типографа — обычные, неразрывный дефис — обычный, мягкий перенос и word joiner — прочь */
export const norm = (s) =>
  String(s ?? '')
    .replace(/[\u00a0\u202f\u2009\u2007\u2002\u2003]/g, ' ')
    .replace(/[\u2010\u2011]/g, '-')
    .replace(/[\u00ad\u200b\u2060\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
/**
 * asOf словами для сверки «на {d}» (`[price-sync]`): без хвоста « года» — `dateText()` с D135 даст «1 ноября 2026 года»,
 * а мета и `AT_DATE`/`DATE_AT` берут дату без него (50 §50.7; письмо core, интеграция r1)
 */
export const asOfWords = (s) => norm(s).replace(/ года$/u, '');
export const low = (s) => norm(s).toLocaleLowerCase('ru').replace(/ё/g, 'е');
const seg = new Intl.Segmenter('ru', { granularity: 'grapheme' });
export const graphemes = (s) => [...seg.segment(String(s ?? ''))].length;
export const words = (s) =>
  low(s)
    .split(/[^\p{L}\d]+/u)
    .filter(Boolean);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Title без « · демо» и « | Окоём» — так его сравнивают с H1 и og:title */
export const baseTitle = (t) =>
  norm(t)
    .replace(/ · демо$/, '')
    .replace(/ \| Окоём$/, '');

// ═════════ лексика рекламы 70 §70.8 (lint-ads, seo-assert [ad-meta], pdf-check): нормализация и регулярки ═════════

/**
 * 70 §70.8: NFC; U+2060, U+00AD — прочь; U+00A0, U+202F (и прочие пробелы типографа) — пробел; U+2011 — дефис. Плюс
 * совместимые формы, которыми обходят AD_RE: полная ширина (６％, U+FF01–FF5E) → ASCII, ﹪ и ٪ → %, U+3000 — пробел.
 * Не NFKC целиком: он превратил бы «м²» в «м2» и «№» в «No».
 */
export const normalize = (s) =>
  String(s ?? '')
    .normalize('NFC')
    .replace(/[\uff01-\uff5e]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[\ufe6a\u066a]/g, '%')
    .replace(/[\u2060\u00ad\u200b\ufeff]/g, '')
    .replace(/[\u00a0\u202f\u2009\u2007\u2002\u2003\u2008\u3000]/g, ' ')
    .replace(/[\u2010\u2011]/g, '-')
    .replace(/[ \t\r\n]+/g, ' ')
    .trim();
/** Латинские двойники кириллицы (гомоглифы): «oт» с латинской o */
const HOMO = { a: 'а', c: 'с', e: 'е', o: 'о', p: 'р', x: 'х', y: 'у', k: 'к', m: 'м', t: 'т', h: 'н', b: 'в', A: 'А', B: 'В', C: 'С', E: 'Е', H: 'Н', K: 'К', M: 'М', O: 'О', P: 'Р', T: 'Т', X: 'Х', Y: 'У' }; // prettier-ignore
/** Слово из двух алфавитов (кириллица + латиница) — гомоглиф или опечатка раскладки */
export const MIXED_WORD = /(?<!\p{L})(?=\p{L}*\p{Script=Cyrillic})(?=\p{L}*\p{Script=Latin})\p{L}+/gu;
/** Латиница в словах из двух алфавитов → кириллица: AD_RE видит «oт 6 %» как «от 6 %» */
export const foldHomoglyphs = (s) => String(s).replace(MIXED_WORD, (w) => w.replace(/[A-Za-z]/g, (c) => HOMO[c] ?? c));

// \w и \b не используем — в JS они ASCII (08 §2.11); LB (в 70 — B) — левая граница (D105 п. 4), RB — правая
export const LB = String.raw`(?<![\p{L}\d])`;
export const RB = String.raw`(?![\p{L}\d])`;
const N = String.raw`\d+(?:[.,]\d+)?(?:\s?[–—-]\s?\d+(?:[.,]\d+)?)?`;
export const AD_RE = new RegExp(
  [
    String.raw`₽\s?\/\s?мес`,
    String.raw`(?:тыс\.?|млн)\s?₽?\s?(?:\/|в)\s?мес`,
    String.raw`в\s+месяц`,
    String.raw`ежемесячн\p{L}*\s+плат`,
    String.raw`плат[её]ж\p{L}*\s+(?:от|—|–|-|:)?\s*\d`,
    LB + String.raw`(?:ипотек\p{L}*|под|от|ставк\p{L}*)\s*[—–:-]?\s*` + N + String.raw`\s?%`,
    String.raw`%\s*годовых`,
    String.raw`взнос\p{L}*\s*[—–:-]?\s*(?:от\s+)?\d`,
    LB + String.raw`ПВ(?![\p{L}\d])`,
    String.raw`без\s+(?:первоначальн\p{L}*\s+)?взнос\p{L}*`,
    String.raw`полн\p{L}*\s+стоимост\p{L}*\s+кредит\p{L}*(?:\s*\(займа\))?\s*[—–:-]?\s*(?:от\s+)?\d`,
    LB + String.raw`ПСК(?![\p{L}\d])\s*[—–:-]?\s*(?:от\s+)?\d`,
    String.raw`(?:срок|сумм)\p{L}*\s+кредит\p{L}*\s*[—–:-]?\s*(?:до\s+|от\s+)?\d`,
    String.raw`лимит\p{L}*(?:\s+семейн\p{L}*)?(?:\s+ипотек\p{L}*)?\s*[—–:-]?\s*(?:до\s+)?\d`,
  ].join('|'),
  'giu',
);
/** Совпадение затирается пробелами до AD_RE (70 §70.8) */
export const AD_WHITELIST = [
  /ключев\p{L}*\s+ставк\p{L}*(?:\s+ЦБ)?\s*[—–:-]?\s*\d+(?:[.,]\d+)?\s?%/giu,
  /1\/300\s+(?:ключев\p{L}*\s+)?ставк\p{L}*/giu,
  /₽\/м²\s+в\s+месяц/giu,
  /раз\s+в\s+месяц/giu,
  /НДФЛ[^.]{0,40}\d+[–-]\d+\s?%/giu,
];
/** [one-price] (D11, 70 §70.8): вторая цена и скидка за способ оплаты; область — как у AD_RE */
export const ONE_PRICE_RE = [
  /при\s+100\s?%\s+оплат\p{L}*\s*[—–:-]?\s*\d/giu,
  /(?:скидк\p{L}*|дешевле|выгод\p{L}*)[^.]{0,40}100\s?%\s+оплат/giu,
  /без\s+переплат/giu,
  /без\s+удорожани/giu,
  /процентов\s+и\s+наценки\s+нет/giu,
];
/** [price-attr] (D105 п. 3): «… ₽» в видимом тексте — только в [data-price] или [data-ad] */
export const PRICE_RE = /\d[\d\u202f ]*(?:[.,]\d+)?\s?(?:млн|тыс\.)?\s?₽(?!\s?\/\s?м²\s+в\s+мес)/gu;

const blank = (s, re) => s.replace(re, (m) => ' '.repeat(m.length));
/** Совпадения регулярки: [{m, at}] (глобальная копия — lastIndex исходной не трогаем) */
export function hits(s, re) {
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  return [...s.matchAll(g)].map((x) => ({ m: x[0], at: x.index }));
}
/** AD_RE после белого списка */
export const adHits = (s) => hits(AD_WHITELIST.reduce(blank, foldHomoglyphs(normalize(s))), AD_RE);
export const oneHits = (s) => ONE_PRICE_RE.flatMap((re) => hits(foldHomoglyphs(normalize(s)), re));
/** Строка вокруг совпадения — для сообщения */
export const around = (s, at, len, pad = 28) =>
  `«${at > pad ? '…' : ''}${s.slice(Math.max(0, at - pad), at + len + pad).trim()}${at + len + pad < s.length ? '…' : ''}»`;

// ═════════ HTML: дерево с текстом (вход — вывод Astro: теги закрыты, атрибуты в кавычках) ═════════

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style', 'textarea', 'title']);
const ATTR = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

/** @typedef {{ tag: string, attrs: Record<string, string>, children: (HNode | string)[], parent: HNode | null, raw?: string }} HNode */

/** Конец открывающего тега с учётом `>` в кавычках */
function tagEnd(src, from) {
  let q = '';
  for (let j = from + 1; j < src.length; j++) {
    const c = src[j];
    if (q) {
      if (c === q) q = '';
    } else if (c === '"' || c === "'") q = c;
    else if (c === '>') return j;
  }
  return src.length - 1;
}

/** @returns {HNode} */
export function parseHtml(html) {
  /** @type {HNode} */
  const root = { tag: '#root', attrs: {}, children: [], parent: null };
  const lower = html.toLowerCase();
  let cur = root;
  let i = 0;
  const text = (a, b) => b > a && cur.children.push(decode(html.slice(a, b)));
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt < 0) {
      text(i, html.length);
      break;
    }
    text(i, lt);
    if (html.startsWith('<!--', lt)) {
      const e = html.indexOf('-->', lt + 4);
      i = e < 0 ? html.length : e + 3;
      continue;
    }
    const c = html[lt + 1];
    if (c === '!' || c === '?') {
      const e = html.indexOf('>', lt);
      i = e < 0 ? html.length : e + 1;
      continue;
    }
    if (c === '/') {
      const gt = html.indexOf('>', lt);
      const end = gt < 0 ? html.length : gt;
      const name = lower.slice(lt + 2, end).trim();
      for (let n = cur; n && n !== root; n = n.parent)
        if (n.tag === name) {
          cur = n.parent ?? root;
          break;
        }
      i = end + 1;
      continue;
    }
    const m = /^<([a-z][a-z0-9-]*)/i.exec(html.slice(lt, lt + 64));
    if (!m) {
      cur.children.push('<');
      i = lt + 1;
      continue;
    }
    const gt = tagEnd(html, lt);
    let head = html.slice(lt + m[0].length, gt);
    const self = /\/\s*$/.test(head);
    if (self) head = head.replace(/\/\s*$/, '');
    const tag = m[1].toLowerCase();
    /** @type {Record<string, string>} */
    const attrs = {};
    for (const a of head.matchAll(ATTR)) attrs[a[1].toLowerCase()] = decode(a[2] ?? a[3] ?? a[4] ?? '');
    /** @type {HNode} */
    const node = { tag, attrs, children: [], parent: cur };
    cur.children.push(node);
    i = gt + 1;
    if (RAW.has(tag) && !self) {
      const close = lower.indexOf(`</${tag}`, i);
      const end = close < 0 ? html.length : close;
      node.raw = html.slice(i, end);
      node.children.push(tag === 'title' || tag === 'textarea' ? decode(node.raw) : node.raw);
      i = close < 0 ? html.length : html.indexOf('>', close) + 1;
    } else if (!VOID.has(tag) && !self) cur = node;
  }
  return root;
}

/** @param {HNode} n @returns {Generator<HNode>} */
export function* descendants(n) {
  for (const c of n.children)
    if (typeof c !== 'string') {
      yield c;
      yield* descendants(c);
    }
}
export const findAll = (n, pred) => (n ? [...descendants(n)].filter(pred) : []);
export function find(n, pred) {
  if (n) for (const d of descendants(n)) if (pred(d)) return d;
  return null;
}
export function closest(n, pred) {
  for (let p = n; p; p = p.parent) if (pred(p)) return p;
  return null;
}
export const hasClass = (n, c) => (n.attrs.class ?? '').split(/\s+/).includes(c);
export const inTemplate = (n) => !!closest(n.parent, (x) => x.tag === 'template');
const INLINE = new Set([
  'a', 'abbr', 'b', 'bdi', 'bdo', 'cite', 'code', 'data', 'dfn', 'em', 'i', 'kbd', 'mark', 'q', 's', 'samp', 'small', 'span',
  'strong', 'sub', 'sup', 'time', 'u', 'var', 'wbr', 'label', 'output', 'nobr',
]); // prettier-ignore
const SKIP = new Set(['script', 'style', 'template', 'noscript', 'svg', 'head']);
/** Видимый текст: без script/style/template/noscript/svg и [hidden] (кроме until-found); блоки разделены пробелом */
export const visibleSkip = (n) => SKIP.has(n.tag) || (n.attrs.hidden !== undefined && n.attrs.hidden !== 'until-found');
export function textOf(n, skip = visibleSkip) {
  if (!n) return '';
  let out = '';
  const rec = (x) => {
    for (const c of x.children) {
      if (typeof c === 'string') out += x.tag === 'script' || x.tag === 'style' ? '' : c;
      else if (!skip(c)) {
        const block = !INLINE.has(c.tag);
        if (block) out += ' ';
        rec(c);
        if (block) out += ' ';
      }
    }
  };
  if (n.tag === 'title') return norm(n.children.join(''));
  rec(n);
  return norm(out);
}

// ═════════ XML: строгий разбор (well-formed) без зависимостей ═════════

/** @typedef {{ name: string, attrs: Record<string, string>, children: (XNode | string)[], parent: XNode | null, line: number }} XNode */

/** @returns {{ root: XNode | null, errors: string[] }} */
export function parseXml(src) {
  const errors = [];
  const starts = [0];
  for (let k = 0; k < src.length; k++) if (src[k] === '\n') starts.push(k + 1);
  const lineOf = (p) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= p) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
  const err = (p, msg) => errors.push(`строка ${lineOf(p)}: ${msg}`);
  // XML 1.0 Char: без управляющих (кроме \t \n \r), U+FFFE/U+FFFF и одиночных суррогатов — такой фид Вебмастер отвергнет
  for (const m of src.matchAll(
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g,
  ))
    err(m.index ?? 0, `запрещённый в XML 1.0 символ U+${(m[0].codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`);
  const XENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const ent = (s, p) =>
    s.replace(/&([^;\s<&]*)(;?)/g, (m, e, semi) => {
      if (!semi) return (err(p, `«&» без «;»: «${m.slice(0, 12)}»`), m);
      if (e in XENT) return XENT[e];
      const cp = /^#x[0-9a-f]+$/i.test(e) ? parseInt(e.slice(2), 16) : /^#\d+$/.test(e) ? Number(e.slice(1)) : null;
      if (cp !== null) {
        if ((cp < 0x20 && ![9, 10, 13].includes(cp)) || cp === 0xfffe || cp === 0xffff || (cp >= 0xd800 && cp <= 0xdfff) || cp > 0x10ffff)
          return (err(p, `ссылка &${e}; на запрещённый в XML 1.0 символ`), '');
        return String.fromCodePoint(cp);
      }
      return (err(p, `неизвестная сущность &${e};`), m);
    });
  /** @type {XNode} */
  const doc = { name: '#doc', attrs: {}, children: [], parent: null, line: 1 };
  let cur = doc;
  let i = src.charCodeAt(0) === 0xfeff ? 1 : 0;
  let roots = 0;
  while (i < src.length) {
    const lt = src.indexOf('<', i);
    const textEnd = lt < 0 ? src.length : lt;
    if (textEnd > i) {
      const t = src.slice(i, textEnd);
      if (cur === doc) {
        if (t.trim()) err(i, 'текст вне корневого элемента');
      } else cur.children.push(ent(t, i));
    }
    if (lt < 0) break;
    if (src.startsWith('<?', lt)) {
      const e = src.indexOf('?>', lt);
      if (e < 0) {
        err(lt, 'незакрытая инструкция <?');
        break;
      }
      if (/^<\?xml\s/i.test(src.slice(lt, lt + 6)) && src.slice(0, lt).replace(/^\ufeff/, '') !== '') err(lt, 'объявление XML не в начале');
      i = e + 2;
      continue;
    }
    if (src.startsWith('<!--', lt)) {
      const e = src.indexOf('-->', lt + 4);
      if (e < 0) {
        err(lt, 'незакрытый комментарий');
        break;
      }
      i = e + 3;
      continue;
    }
    if (src.startsWith('<![CDATA[', lt)) {
      const e = src.indexOf(']]>', lt);
      if (e < 0) {
        err(lt, 'незакрытый CDATA');
        break;
      }
      if (cur === doc) err(lt, 'CDATA вне корня');
      else cur.children.push(src.slice(lt + 9, e));
      i = e + 3;
      continue;
    }
    if (src.startsWith('<!', lt)) {
      const e = src.indexOf('>', lt);
      i = e < 0 ? src.length : e + 1;
      continue;
    }
    if (src[lt + 1] === '/') {
      const gt = src.indexOf('>', lt);
      const name = src.slice(lt + 2, gt < 0 ? src.length : gt).trim();
      if (cur === doc) err(lt, `лишний </${name}>`);
      else if (cur.name !== name) {
        err(lt, `</${name}> закрывает <${cur.name}> (строка ${cur.line})`);
        for (let n = cur; n && n !== doc; n = n.parent)
          if (n.name === name) {
            cur = n.parent ?? doc;
            break;
          }
      } else cur = cur.parent ?? doc;
      i = gt < 0 ? src.length : gt + 1;
      continue;
    }
    const m = /^<([A-Za-z_][\w.:-]*)/.exec(src.slice(lt, lt + 200));
    if (!m) {
      err(lt, '«<» вне тега');
      i = lt + 1;
      continue;
    }
    const gt = tagEnd(src, lt);
    let head = src.slice(lt + m[0].length, gt);
    const self = head.endsWith('/');
    if (self) head = head.slice(0, -1);
    /** @type {XNode} */
    const node = { name: m[1], attrs: {}, children: [], parent: cur, line: lineOf(lt) };
    const AT = /^\s+([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/;
    let rest = head;
    for (let mm = AT.exec(rest); mm; mm = AT.exec(rest)) {
      if (mm[1] in node.attrs) err(lt, `<${m[1]}>: повтор атрибута ${mm[1]}`);
      node.attrs[mm[1]] = ent(mm[2] ?? mm[3] ?? '', lt);
      rest = rest.slice(mm[0].length);
    }
    if (rest.trim()) err(lt, `<${m[1]}>: не разобран атрибут «${rest.trim().slice(0, 30)}»`);
    if (cur === doc && ++roots > 1) err(lt, `второй корневой элемент <${m[1]}>`);
    cur.children.push(node);
    if (!self) cur = node;
    i = gt + 1;
  }
  if (cur !== doc) err(src.length, `не закрыт <${cur.name}> (строка ${cur.line})`);
  const root = /** @type {XNode | undefined} */ (doc.children.find((c) => typeof c !== 'string'));
  if (!root) errors.push('нет корневого элемента');
  return { root: root ?? null, errors };
}
/** @param {XNode | null} n */
export const xkids = (n, name) => (n ? n.children.filter((c) => typeof c !== 'string' && (!name || c.name === name)) : []);
export const xkid = (n, name) => xkids(n, name)[0] ?? null;
export const xtext = (n) =>
  n
    ? n.children
        .map((c) => (typeof c === 'string' ? c : xtext(c)))
        .join('')
        .trim()
    : '';

// ═════════ dist ═════════

/** Все файлы dist: пути от корня через «/», по алфавиту */
export function walkDist(dist) {
  return readdirSync(dist, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile())
    .map((e) => relative(dist, join(e.parentPath, e.name)).split(sep).join('/'))
    .sort();
}
/** a/b/index.html → /a/b/; 404.html → /404.html */
export const pathOf = (rel) => `/${rel.replace(/(^|\/)index\.html$/, '$1')}`;
/** Путь URL → файл dist относительно корня */
export const relOf = (path) => (path.endsWith('/') ? `${path.slice(1)}index.html` : path.slice(1));

/** Внутренний путь ссылки (без query и hash) или null: внешняя, mailto:, tel:, якорь */
export function internalPath(href, from, site) {
  if (!href || /^(?:mailto|tel|sms|javascript|data):/i.test(href) || href.startsWith('#')) return null;
  try {
    const u = new URL(href, site + from);
    if (u.origin !== new URL(site).origin) return null;
    return decodeURIComponent(u.pathname);
  } catch {
    return null;
  }
}

// ═════════ каркас страницы: шапка, футер, nav, бар — по разметке core, не по тегу ═════════

const inMain = (n) => !!closest(n, (x) => x.tag === 'main');
/** Шапка сайта: header.site-header (или header — ребёнок body); header статьи в main — не каркас */
export const isSiteHeader = (n) => n.tag === 'header' && (hasClass(n, 'site-header') || n.parent?.tag === 'body');
/** Футер сайта: footer.ftr (или footer — ребёнок body); footer статьи (концовка новости D105) — не каркас */
export const isSiteFooter = (n) => n.tag === 'footer' && (hasClass(n, 'ftr') || n.parent?.tag === 'body');
/** Мобильный бар действий core (`nav.mobile-bar`): CTA и цена лота по D53 и D98 п. 4 — не навигация сайта */
export const isBar = (n) => n.tag === 'nav' && hasClass(n, 'mobile-bar');
/** Навигация каркаса: nav вне main, кроме бара */
export const isSiteNav = (n) => n.tag === 'nav' && !isBar(n) && !inMain(n);
const isMenu = (n) => n.attrs.id === 'menu' || n.attrs.id === 'tpl-menu';
/** Футер сайта страницы: footer.ftr, иначе последний footer — ребёнок body */
export function siteFooter(body) {
  return find(body, (n) => n.tag === 'footer' && hasClass(n, 'ftr')) ?? findAll(body, (n) => isSiteFooter(n)).at(-1) ?? null;
}

/** Область узла: menu (#menu / tpl-menu) · header · footer · nav · bar · main · other */
export function areaOf(n) {
  for (let p = n.parent; p; p = p.parent) {
    if (isMenu(p)) return 'menu';
    if (isSiteFooter(p)) return 'footer';
    if (isSiteHeader(p)) return 'header';
    if (isBar(p)) return 'bar';
    if (isSiteNav(p)) return 'nav';
    if (p.tag === 'main') return 'main';
  }
  return 'other';
}

/** JSON-LD: узлы @graph страницы */
function ldOf(doc) {
  const nodes = [];
  const raw = [];
  const errors = [];
  for (const s of findAll(doc, (n) => n.tag === 'script' && n.attrs.type === 'application/ld+json')) {
    raw.push(s.raw ?? '');
    try {
      const j = JSON.parse(s.raw ?? '');
      nodes.push(...(Array.isArray(j) ? j : Array.isArray(j['@graph']) ? j['@graph'] : [j]));
    } catch (e) {
      errors.push(String(e.message));
    }
  }
  return { nodes, raw, errors };
}
export function walkJson(v, fn, key = '') {
  if (Array.isArray(v)) v.forEach((x) => walkJson(x, fn, key));
  else if (v && typeof v === 'object') {
    fn(v, key);
    for (const [k, x] of Object.entries(v)) walkJson(x, fn, k);
  }
}
export const typesOf = (n) => [].concat(n?.['@type'] ?? []);

/** Страница dist: всё, что нужно гейтам */
export function parsePage(html, path) {
  const doc = parseHtml(html);
  const head = find(doc, (n) => n.tag === 'head') ?? doc;
  const body = find(doc, (n) => n.tag === 'body') ?? doc;
  const main = find(body, (n) => n.tag === 'main');
  const metas = findAll(head, (n) => n.tag === 'meta');
  const metaAll = (k) => metas.filter((n) => n.attrs.name === k || n.attrs.property === k).map((n) => n.attrs.content ?? '');
  const links = (rel) => findAll(head, (n) => n.tag === 'link' && (n.attrs.rel ?? '').split(/\s+/).includes(rel));
  const titleEl = find(head, (n) => n.tag === 'title');
  const m = path === '/404.html' ? null : match(path);
  const t = path === '/404.html' ? 'T29e' : (m?.route.t ?? null);
  const h1s = findAll(body, (n) => n.tag === 'h1' && !inTemplate(n)).map((n) => ({
    node: n,
    text: textOf(n),
    main: textOf(find(n, (x) => hasClass(x, 'main'))),
    rest: textOf(find(n, (x) => hasClass(x, 'rest'))),
  }));
  const ld = ldOf(doc);
  return {
    path,
    t,
    ix: m?.route.ix ?? (t === 'T29e' ? 'n' : null),
    params: m?.params ?? {},
    html,
    doc,
    head,
    body,
    main,
    titleRaw: titleEl?.raw,
    title: titleEl ? textOf(titleEl) : '',
    description: metaAll('description')[0],
    canonical: links('canonical')[0]?.attrs.href,
    meta: (k) => metaAll(k)[0],
    metaAll,
    links,
    h1s,
    h1: h1s[0]?.text ?? '',
    h2s: findAll(main ?? body, (n) => n.tag === 'h2' && !inTemplate(n)).map((n) => textOf(n)),
    ld: ld.nodes,
    ldRaw: ld.raw,
    ldErrors: ld.errors,
    anchors: findAll(body, (n) => n.tag === 'a' && n.attrs.href !== undefined).map((n) => ({
      node: n,
      href: n.attrs.href,
      rel: n.attrs.rel ?? '',
      text: textOf(n),
      label: n.attrs['aria-label'],
      area: areaOf(n),
      template: inTemplate(n),
    })),
  };
}

/** Сайт: страницы и файлы dist */
export function loadSite(dist) {
  const files = walkDist(dist);
  const pages = files.filter((f) => f.endsWith('.html')).map((f) => parsePage(readFileSync(join(dist, f), 'utf8'), pathOf(f)));
  return { files, pages, byPath: new Map(pages.map((p) => [p.path, p])) };
}

// ═════════ отчёт и контекст ═════════

/** Нарушения гейта: pending → предупреждение с причиной */
export class Report {
  constructor(only = []) {
    this.only = new Set(only);
    /** @type {string[]} */
    this.errors = [];
    /** @type {string[]} */
    this.warnings = [];
  }
  on(rule) {
    return !this.only.size || this.only.has(rule);
  }
  add(rule, path, msg, pending) {
    if (!this.on(rule)) return;
    const line = `[${rule}] ${path}: ${msg}`;
    if (pending) this.warnings.push(`${line} (${pending})`);
    else this.errors.push(line);
  }
  warn(rule, path, msg) {
    if (this.on(rule)) this.warnings.push(`[${rule}] ${path}: ${msg}`);
  }
}

/**
 * Выход гейта после слива stdout/stderr. `process.exit()` сразу после тысяч строк в трубу обрезал вывод (на macOS запись
 * в трубу асинхронная): verify считает ✗ по строкам — `lint-ads` дал 1 802 из 2 642, `lint-content` без итоговой строки
 * (accept qa-gates, интеграция r1)
 * @param {number} code
 */
export function exitFlushed(code) {
  process.exitCode = code;
  process.stdout.write('', () => process.stderr.write('', () => process.exit(code)));
}

/** --only с кодом вне списка гейта: опечатка дала бы 0 проверок и ✓ — печать и exit 2 */
export function onlyGuard(name, only, codes) {
  const bad = only.filter((c) => !codes.includes(c));
  if (!bad.length) return;
  console.log(`✗ [${name}] --only: неизвестные коды ${bad.join(', ')} (есть: ${codes.join(' ')})`);
  process.exit(2);
}

/** Коды seo-assert (--only сверяется с ними) */
export const CODES = ['h1', 'morph', 'len', 'desc-all', 'mode', 'intent-kw', 'h1-title', 'nbsp', 'repeat', 'canonical', '404', 'og', 'ad-meta', 'jsonld', 'schema-ban', 'schema-req', 'jsonld-visible', 'price-sync', 'count-sync', 'route-contract', 'redirect-chain', 'canonical-target', 'favicon', 'asset-noindex', 'robots', 'clean-param-sync', 'llms', 'sitemap', 'lastmod', 'imgloc', 'jsonld-id', 'dup', 'question', 'facet-min']; // prettier-ignore

// ═════════ сдача шаблонов (D112): запись templates.json страницы, иначе — зона-владелец её файла ═════════

/** Шаблон пути: /404.html — T29e, прочее — routes.ts */
export const templateOfPath = (path) => (path === '/404.html' ? 'T29e' : (match(path)?.route.t ?? null));

/**
 * Файлы src/pages/**, которые могут отрисовать путь (Astro): параметр списка (`:s(COMPANY)`, `:doc`) — значением, прочие —
 * `[имя]`; `x.astro` и `x/index.astro`. Файла может ещё не быть — владельца ищем по глобам zones.json
 */
export function pageFiles(path) {
  if (path === '/404.html') return ['src/pages/404.astro'];
  const m = match(path);
  if (!m) return [];
  const segs = m.route.p
    .split('/')
    .filter(Boolean)
    .map((seg) =>
      seg.replace(/^.*?:([a-z][a-z0-9]*)(\([A-Z0-9_]+\))?.*$/, (all, name, list) =>
        list || name === 'doc' ? (m.params[name] ?? all) : `[${name}]`,
      ),
    );
  if (!segs.length) return ['src/pages/index.astro'];
  const base = `src/pages/${segs.join('/')}`;
  return [`${base}.astro`, `${base}/index.astro`];
}

/** Зона-владелец страницы по глобам src/pages/** (zones.json); null — глоба нет */
export function pageOwnerFn(zones) {
  const names = Object.keys(zones);
  return (path) => {
    for (const f of pageFiles(path)) {
      const z = names.find((n) => zones[n].test(f));
      if (z) return z;
    }
    return null;
  };
}

/** Записи templates.json зоны: ключ `T27:kontakty`, шаблон `T08` или `T08:free` */
const ofZone = (e, keys) => keys.includes(e.key) || keys.includes(e.t) || keys.includes(`${e.t}:${e.variant}`);

/**
 * Сдана ли страница (D112). Путь известен: запись templates.json с этим url → её pending (запись своей зоны --zone —
 * сдана); записи нет — зона-владелец файла страницы: своя — сдана, чужая — сдана, если сдана её запись этого шаблона.
 * Без пути (и без владельца) — шаблон сдан, когда сданы все его записи; шаблон без записей — после всех (интеграция).
 * @param {{ key: string, t: string, url: string, variant: string, pending?: boolean }[]} templates
 * @param {{ zone?: string, zones?: Record<string, { templates: string[] }>, ownerOf?: (path: string) => string | null }} [o]
 * @returns {(t: string | null, path?: string) => boolean}
 */
export function deliveredFn(templates, o = {}) {
  const own = o.zone ? (o.zones?.[o.zone]?.templates ?? []) : [];
  const done = (e) => !e.pending || ofZone(e, own);
  const all = templates.every(done);
  const base = (t) => t.replace(/q$/, '');
  const byUrl = new Map();
  for (const e of templates) {
    const u = e.url.split('?')[0];
    if (e.url === u || !byUrl.has(u)) byUrl.set(u, e); // T15q (с «?») не перекрывает T15
  }
  return (t, path) => {
    if (!t) return true;
    if (path) {
      const e = byUrl.get(path);
      if (e && base(e.t) === t) return done(e);
      const owner = o.ownerOf?.(path) ?? null;
      if (owner) {
        if (owner === o.zone) return true;
        const keys = o.zones?.[owner]?.templates ?? [];
        const list = templates.filter((x) => base(x.t) === t && ofZone(x, keys));
        return list.length ? list.some(done) : all;
      }
    }
    const list = templates.filter((e) => base(e.t) === t);
    return list.length ? list.every(done) : all;
  };
}

/** @typedef {ReturnType<typeof baseContext>} Ctx */
/** Контекст гейтов: без данных — только правила по dist (тесты передают свои части) */
export function baseContext(o = {}) {
  return {
    dist: o.dist ?? '',
    /** site/ рабочей копии, чья сборка проверяется (--root): данные, контент, файлы зон */
    root: o.root ?? SITE_DIR,
    site: (o.site ?? 'https://localhost').replace(/\/$/, ''),
    mode: o.mode ?? 'open',
    demo: o.demo ?? true,
    epoch: o.epoch ?? EPOCH_DEFAULT,
    /** @type {Map<string, any> | null} опубликованное (published()) по пути */
    pubs: o.pubs ?? null,
    lifecycle: o.lifecycle ?? { v: 1, below: [], redirects: [] },
    /** @type {{path: string, t: string, zhk?: string, facet: string, count: number, share: number, parentShare?: number, zhkShare?: number}[]} */
    landings: o.landings ?? [],
    /** @type {(t: string | null, path?: string) => boolean} сдана ли страница (D112): deliveredFn() */
    delivered: o.delivered ?? (() => true),
    /** Интеграция: все шаблоны сданы — [orphan], [depth] становятся ошибками */
    integrated: o.integrated ?? true,
    /** Зона, чья сборка проверяется (--zone), и владелец файла по zones.json: файл чужой зоны до интеграции — △ */
    zone: o.zone ?? null,
    /** @type {((rel: string) => string | null) | null} */
    ownerOfFile: o.ownerOfFile ?? null,
    /** Заглушки чужих зон (D125, loadStubs): нарушение внутри — △ до интеграции */
    stubs: o.stubs ?? [],
    /** Сданы ли файлы чужих зон: robots, sitemap, llms (core), feeds (data), og, favicon (media), content */
    ready: { robots: true, sitemap: true, llms: true, feeds: true, og: true, favicon: true, content: true, ...o.ready },
    /** Ожидания из данных (data): null — без сверки «одной правды» */
    data: o.data ?? null,
    zhkSlugs: o.zhkSlugs ?? [],
    /** hosting() для [asset-noindex]; null — из hosting.config.mjs по режиму (тесты подменяют) */
    hosting: o.hosting ?? null,
  };
}
const OWNER = { robots: 'core', sitemap: 'core', llms: 'core', feeds: 'data', og: 'media', favicon: 'media', content: 'content' };
export const notReady = (ctx, what) => (ctx.ready[what] ? null : `${OWNER[what]} ещё не сдала ${what}`);
/** pending (D112): причина-предупреждение или null; путь — по странице, без пути — по шаблону */
export const pendingOf = (ctx, t, path) => (ctx.delivered(t, path) ? null : `шаблон ${t} не сдан`);
/** pending по пути: шаблон — из routes.ts */
export const pendingAt = (ctx, path) => pendingOf(ctx, templateOfPath(path), path);

/** Модуль рабочей копии root (--root): published(), каталог — код той копии, чью сборку проверяем */
export const importFrom = (root, rel) => import(pathToFileURL(join(root, rel)).href);

/** site.demo: --demo, SITE_DEMO или константа каркаса (core, chrome-data.ts); без них — демо (D33) */
export function siteDemo(arg, root = SITE_DIR) {
  const no = (v) => /^(?:false|0|no)$/i.test(String(v).trim());
  if (arg !== undefined) return arg === true || !no(arg);
  if (process.env.SITE_DEMO?.trim()) return !no(process.env.SITE_DEMO);
  const f = join(root, 'src/components/layout/chrome-data.ts');
  const m = existsSync(f) ? /export const SITE_DEMO\s*=\s*(true|false)/.exec(readFileSync(f, 'utf8')) : null;
  return m ? m[1] === 'true' : true;
}

/**
 * Интеграция (все шаблоны сданы, кроме своих зоны zone) по templates.json и zones.json рабочей копии root
 * @param {string} [root]
 * @param {string} [zone]
 */
export function isIntegrated(root = SITE_DIR, zone = undefined) {
  const json = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
  const own = zone ? (loadZones(json('scripts/zones.json'))[zone]?.templates ?? []) : [];
  return loadTemplates(json('src/data/templates.json')).every((e) => !e.pending || own.includes(e.key) || own.includes(e.t));
}

/** Эпоха сборки (D7) одна для всех гейтов: LEGEND_EPOCH → seo/epoch.lock рабочей копии root → 2026-11-01 */
export function epochOf(root = SITE_DIR) {
  const env = process.env.LEGEND_EPOCH?.trim();
  if (env) return env;
  const f = join(root, 'seo/epoch.lock');
  return (existsSync(f) && /\d{4}-\d{2}-\d{2}/.exec(readFileSync(f, 'utf8'))?.[0]) || EPOCH_DEFAULT;
}

/**
 * Корни компонентов §7.3 Г, которые рисуют чужие зоны (D125): нарушение внутри заглушки (файл с меткой §7.4 «TODO» + «(z)» в --root)
 * зона-сдатчик своим кодом не исправит — △ «заглушка z», на интеграции — ✗. Источник — по шаблону страницы (ревью r3·10.11:
 * не по DOM): `ts` — шаблоны, где блок рисует этот файл (<Raschet> — лот и планировка; Г1 T23a — свой блок content);
 * `for` — файл другой зоны стоит заглушкой компонента зоны `for` (content/GuideRaschet.astro с меткой §7.4 зоны buy вместо
 * buy/MortgageSection.astro): заглушка `for` при любой зоне прогона, пока в файле метка
 */
export const STUB_ROOTS = [
  { file: 'src/components/zhk/ZhkCard.astro', is: (x) => hasClass(x, 'zhk-card') },
  { file: 'src/components/lot/PlanCard.astro', is: (x) => hasClass(x, 'plan-card') },
  { file: 'src/components/catalog/LotCard.astro', is: (x) => hasClass(x, 'lot-card') },
  {
    file: 'src/components/buy/Raschet.astro',
    ts: ['T07', 'T08', 'T08t'],
    is: (x) => x.tag === 'section' && /^(?:raschet|rassrochka)$/.test(x.attrs.id ?? ''),
  },
  {
    file: 'src/components/content/GuideRaschet.astro',
    for: 'buy',
    instead: 'buy/MortgageSection.astro',
    ts: ['T23a'],
    is: (x) => x.tag === 'section' && x.attrs.id === 'raschet',
  },
  // корень заглушки LeadForm — то, что она рисует (section.form); своя <form> зоны (фильтр, поиск, dock) — не заглушка
  { file: 'src/components/forms/LeadForm.astro', is: (x) => x.tag === 'section' && hasClass(x, 'form') },
];
/**
 * Заглушки чужих зон в рабочей копии root: файл из STUB_ROOTS, чей владелец по zones.json (z ≠ zone) ещё стоит в нём
 * меткой §7.4 («TODO» + «(z)»). Метка третьей зоны в настоящем компоненте (media у ZhkCard) заглушкой его не делает.
 * Запись с `for` — заглушка зоны `for` в файле другой зоны: по метке §7.4 этой зоны, при любой зоне прогона
 * @param {string} [root]
 * @param {string} [zone]
 * @returns {{ file: string, owner: string, is: (x: any) => boolean, ts?: string[], instead?: string }[]}
 */
export function loadStubs(root = SITE_DIR, zone = undefined) {
  const zf = [join(root, 'scripts/zones.json'), join(SITE_DIR, 'scripts/zones.json')].find((f) => existsSync(f));
  const zones = zf ? loadZones(JSON.parse(readFileSync(zf, 'utf8'))) : {};
  const out = [];
  for (const s of STUB_ROOTS) {
    const f = join(root, s.file);
    if (!existsSync(f)) continue;
    const owner = s.for ?? Object.keys(zones).find((z) => zones[z].test(s.file));
    if (!owner || (!s.for && owner === zone)) continue;
    const marks = new Set([...readFileSync(f, 'utf8').matchAll(/TODO\(([a-z][a-z-]*)\)/g)].map((m) => m[1]));
    if (marks.has(owner)) out.push({ ...s, owner });
  }
  return out;
}
/**
 * Причина △ для узла внутри заглушки или null; t — шаблон страницы: запись с `ts` — только на своих шаблонах
 * @param {any} node
 * @param {{ file: string, owner: string, is: (x: any) => boolean, ts?: string[], instead?: string }[]} stubs
 * @param {string | null} [t]
 */
export function stubOf(node, stubs, t = null) {
  if (!node || !stubs?.length) return null;
  for (const s of stubs) {
    if (s.ts && t && !s.ts.includes(t)) continue;
    if (closest(node, s.is))
      return `заглушка ${s.owner} (D125, ${s.file.replace('src/components/', '')}${s.instead ? ` вместо ${s.instead}` : ''})`;
  }
  return null;
}

/**
 * Зона прогона e2e (verify --zone передаёт только QA_DELIVERED = эталоны зоны): QA_ZONE или зона, чьи эталоны zones.json —
 * ровно QA_DELIVERED; без сдачи или у зоны без эталонов — null (main, интеграция: заглушки — любой чужой метки)
 * @param {Record<string, string | undefined>} [env]
 * @param {string} [root]
 */
export function zoneOfEnv(env = process.env, root = SITE_DIR) {
  if (env.QA_ZONE?.trim()) return env.QA_ZONE.trim();
  const keys = (env.QA_DELIVERED ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!keys.length) return null;
  const zones = JSON.parse(readFileSync(join(root, 'scripts/zones.json'), 'utf8'));
  const same = (list) => Array.isArray(list) && list.length === keys.length && list.every((k) => keys.includes(k));
  return Object.keys(zones).find((z) => !z.startsWith('$') && same(zones[z]?.templates)) ?? null;
}
/**
 * Заглушка чужой зоны (D125) у узлов pred статического HTML сборки — для e2e: причина △, если каждый живой узел pred (вне
 * <template>) лежит в заглушке; узлов нет, хоть один вне заглушки или интеграция — null (проверка идёт)
 * @param {string} html
 * @param {(n: HNode) => boolean} pred
 * @param {{ file: string, owner: string, is: (x: any) => boolean }[]} stubs — loadStubs()
 * @param {boolean} [integrated]
 * @param {string | null} [t] — шаблон страницы (templateOfPath)
 */
export function stubOfHtml(html, pred, stubs, integrated = false, t = null) {
  if (integrated || !stubs.length) return null;
  const why = findAll(parseHtml(html), (n) => pred(n) && !inTemplate(n)).map((n) => stubOf(n, stubs, t));
  return why.length && why.every(Boolean) ? why[0] : null;
}

/** Реальный контекст: published(), lifecycle, landings, templates.json, данные data — из рабочей копии o.root */
export async function loadContext(o = {}) {
  const root = o.root ?? SITE_DIR;
  const has = (rel) => existsSync(join(root, rel));
  const dirHas = (rel, re) => has(rel) && readdirSync(join(root, rel)).some((f) => re.test(f));
  const json = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
  const { published } = await importFrom(root, 'src/lib/published.ts');
  const pubs = new Map(published().map((p) => [p.path, p]));
  const zones = loadZones(json('scripts/zones.json'));
  const data = o.data === false ? null : await loadData(root);
  const templates = loadTemplates(json('src/data/templates.json'));
  const delivered = deliveredFn(templates, { zone: o.zone, zones, ownerOf: pageOwnerFn(zones) });
  const zoneNames = Object.keys(zones);
  return baseContext({
    ...o,
    demo: o.demo ?? siteDemo(undefined, root),
    epoch: epochOf(root),
    pubs,
    lifecycle: json('seo/lifecycle.json'),
    landings: json('seo/landings.json').pages,
    delivered,
    integrated: isIntegrated(root, o.zone),
    ownerOfFile: (rel) => zoneNames.find((n) => zones[n].test(rel)) ?? null,
    stubs: loadStubs(root, o.zone),
    ready: {
      robots: has('src/pages/robots.txt.ts'),
      sitemap: has('src/pages/sitemap.xml.ts'),
      llms: has('src/pages/llms.txt.ts'),
      feeds: dirHas('src/pages/feeds', /\.xml\.ts$/),
      og: dirHas('public/og', /\.jpg$/),
      favicon: dirHas('public', /^favicon/),
      content: has('src/content'),
    },
    data,
    zhkSlugs: [...pubs.values()].filter((p) => p.t === 'T03').map((p) => p.path.split('/')[2]),
  });
}

/** Дата frontmatter Markdown content (date, updatedDate) со сдвигом легенды на эпоху (D7: даты хранятся от ANCHOR) */
function mdDates(file, shift) {
  if (!existsSync(file)) return {};
  const m = /^---\n([\s\S]*?)\n---/.exec(readFileSync(file, 'utf8'));
  const get = (k) => {
    const v = m ? new RegExp(`^${k}:\\s*['"]?(\\d{4}-\\d{2}-\\d{2})`, 'm').exec(m[1])?.[1] : undefined;
    return v ? shift(v) : undefined;
  };
  return { date: get('date'), updatedDate: get('updatedDate') };
}
/**
 * lastmod по 50 §50.11 (D93) — своя копия правила по данным data и текстам content: максимум дат источников, будущие —
 * до эпохи; без даты сборки и asOf. ЖК (T03) — updatedAt лотов со страницами, ConstructionUpdate, документы, updatedDate
 * текста; T04, T05, T05t, T07, T15, T16 — updatedAt лотов выдачи + updatedDate текста; T11, T24 — стройка; T18 — asOf
 * программ; T19, T20 — start акций; T22, T23a — updatedDate ?? date; прочие — updatedDate текста; нет — null
 */
export function lastmodRule({ idx, cat, root, epoch }) {
  const ANCHOR = '2026-11-01';
  const delta = Math.round((Date.parse(`${epoch}T00:00:00Z`) - Date.parse(`${ANCHOR}T00:00:00Z`)) / 864e5);
  const shift = (iso) => new Date(Date.parse(`${iso}T00:00:00Z`) + delta * 864e5).toISOString().slice(0, 10);
  const content = (rel) => mdDates(join(root, 'src/content', rel), shift);
  const max = (list, src) => {
    const xs = list
      .filter(Boolean)
      .map((d) => String(d).slice(0, 10))
      .map((d) => (d > epoch ? epoch : d));
    return xs.length ? { date: xs.reduce((a, b) => (b > a ? b : a)), src } : null;
  };
  const upd = (set) => set.map((u) => u.updatedAt);
  const zhkOf = (slug) => cat.projects.find((p) => p.slug === slug);
  const build = (id) => cat.projects.filter((p) => !id || p.id === id).flatMap((p) => (p.construction ?? []).map((c) => c.date));
  const mortgage = join(root, 'src/data/mortgage-programs.json');
  const offers = idx.publishedOffers?.(cat) ?? [];
  return (pub) => {
    if (!pub) return null;
    const seg = pub.path.split('/').filter(Boolean);
    const z = seg[0] === 'zhk' && seg[1] ? zhkOf(seg[1]) : null;
    const zt = z ? content(`zhk/${z.slug}.md`).updatedDate : undefined;
    switch (pub.t) {
      case 'T03':
        return z
          ? max(
              [
                ...upd(idx.lotsOf({ projectId: z.id, scope: 'pages' }, cat)),
                ...build(z.id),
                ...cat.documents.filter((d) => d.projectId === z.id).map((d) => d.date),
                zt,
              ],
              'лоты, стройка, документы, текст ЖК',
            )
          : null;
      case 'T04':
        return z ? max([...upd(idx.lotsOf({ projectId: z.id }, cat)), zt], 'лоты выдачи ЖК') : null;
      case 'T05':
        return z ? max([...upd(idx.lotsOf({ projectId: z.id, facet: pub.ctx?.facet ?? seg[3] }, cat)), zt], 'лоты выдачи типа') : null;
      case 'T05t':
        return z ? max([...upd(idx.lotsOf({ projectId: z.id, kind: 'townhouse' }, cat)), zt], 'таунхаусы ЖК') : null;
      case 'T07': {
        const id = pub.ctx?.plan;
        return id
          ? max(upd(idx.lotsOf({ floorPlanId: id, scope: 'all' }, cat).filter((u) => u.saleState !== 'concept')), 'лоты планировки')
          : null;
      }
      case 'T15':
        return max([...upd(idx.lotsOf({}, cat)), content('pages/kvartiry/index.md').updatedDate], 'лоты в продаже');
      case 'T16': {
        const f = pub.ctx?.facet ?? seg[1];
        const file = /^sdacha-\d{4}$/.test(f) ? 'sdacha' : f;
        return max([...upd(idx.lotsOf({ facet: f }, cat)), content(`pages/kvartiry/${file}.md`).updatedDate], 'лоты подборки');
      }
      case 'T11':
        return z ? max(build(z.id), 'стройка ЖК') : null;
      case 'T24':
        return max(build(), 'стройка');
      case 'T18':
        return existsSync(mortgage) ? max([JSON.parse(readFileSync(mortgage, 'utf8')).asOf], 'asOf программ') : null;
      case 'T19':
        return max(
          offers.map((o) => o.start),
          'start акций',
        );
      case 'T20':
        return max([offers.find((o) => o.id === (pub.ctx?.offer ?? seg[1]))?.start], 'start акции');
      case 'T22': {
        const d = content(`news/${seg[1]}.md`);
        return max([d.updatedDate ?? d.date], 'updatedDate ?? date');
      }
      case 'T23a': {
        const d = content(`guides/${seg[1]}.md`);
        return max([d.updatedDate ?? d.date], 'updatedDate ?? date');
      }
      default: {
        const d = content(`pages/${seg.join('/') || 'index'}.md`);
        return max([d.updatedDate], 'updatedDate текста');
      }
    }
  };
}

/**
 * @typedef {{ price: number, old: number | null, ppm: number, upgrades: number[], number?: number | string, area?: number,
 *   floor?: number, floors?: number, korpus?: number, plot?: number | null }} LotFacts
 */
/** Ожидания из данных data (§7.3 А2): сводки выдачи, состояние ЖК, комнаты, концовки фидов */
export async function loadData(root = SITE_DIR) {
  const idx = await importFrom(root, 'src/lib/catalog/indexes.ts');
  const { getCatalog } = await importFrom(root, 'src/lib/catalog/load.ts');
  const { dateText } = await importFrom(root, 'src/lib/format.ts');
  const status = await importFrom(root, 'src/lib/catalog/status.ts');
  const { finishLabel } = await importFrom(root, 'src/lib/catalog/load.ts');
  const cat = getCatalog();
  const zhks = cat.projects.map((p) => idx.zhkView(p.id, cat)).filter((z) => z.saleState !== 'concept');
  const bySlug = new Map(zhks.map((z) => [z.slug, z]));
  const stats = (q) => {
    const set = idx.lotsOf(q, cat);
    const s = idx.lotStats(set, cat);
    const th = set.filter((u) => u.kind === 'townhouse').length;
    return { count: s.count, min: s.min, zhks: new Set(set.map((u) => u.projectId)).size, flats: set.length - th, th };
  };
  /** URL лота — один lotView на лот за прогон */
  const urls = new Map();
  const lotUrl = (u) => urls.get(u.id) ?? urls.set(u.id, idx.lotView(u, cat).url).get(u.id);
  /** @type {Map<string, LotFacts | null>} */
  const prices = new Map();
  return {
    asOf: cat.asOf,
    /** asOf текстом (dateText data, пробелы — обычные): «Цены на …», «… на {asOf}» в мете и llms.txt */
    asOfText: asOfWords(dateText(cat.asOf)),
    zhks: zhks.map((z) => ({ id: z.id, slug: z.slug, name: z.name, saleState: z.saleState })),
    zhk: (slug) => bySlug.get(slug) ?? null,
    /** «от X» и «N в продаже» выдачи страницы; null — у шаблона нет сводки */
    statsFor(t, params) {
      const z = params.zhk ? bySlug.get(params.zhk) : null;
      if (t === 'T03' || t === 'T04') return z && (z.saleState === 'sale' || z.saleState === 'built') ? stats({ projectId: z.id }) : null;
      if (t === 'T05' && z) return stats({ projectId: z.id, facet: params.tip });
      if (t === 'T05t' && z) return stats({ projectId: z.id, facet: 'taunhausy' });
      if (t === 'T15') return stats({});
      if (t === 'T16') return stats({ facet: params.facet ?? 'taunhausy' });
      return null;
    },
    /** Планировка (planView): состояние, «от X» — минимум свободных, freeCount */
    planStats(id) {
      const v = idx.planView(id, cat);
      return { state: v.state, min: v.priceFrom, count: v.freeCount };
    },
    /**
     * Лот (lotView): цена, старая, ₽/м², суммы опций отделки (20 §20.4) и факты описания T08 (№, площадь, этаж из, корпус
     * или блок, участок); лота нет — null
     */
    lotPrice(id) {
      if (!prices.has(id)) {
        let v = null;
        try {
          v = idx.lotView(id, cat);
        } catch {
          /* лота нет в данных — не сверяем */
        }
        prices.set(
          id,
          v && {
            price: v.price,
            old: v.priceOld,
            ppm: v.ppm,
            upgrades: (v.upgrades ?? []).map((x) => x.total),
            number: v.number,
            area: v.area,
            floor: v.floor,
            floors: v.floors,
            korpus: v.building?.n,
            plot: v.plotArea ?? null,
          },
        );
      }
      return prices.get(id);
    },
    /** ZhkCard presale: счёт лотов очередей (квартиры + ТХ сайта) и цена со старта — zhkView; не presale — null */
    presaleOf(slug) {
      const z = bySlug.get(slug);
      if (!z || z.saleState !== 'presale') return null;
      return { count: z.counts.units + z.counts.townhouses, flats: z.counts.units, th: z.counts.townhouses, min: z.priceFrom };
    },
    /** Очереди ЖК в продаже (sale, built): сводка портфеля — [data-count] со всеми ими */
    saleQueues: cat.phases.filter((ph) => ph.saleState === 'sale' || ph.saleState === 'built').map((ph) => ph.id),
    /** Сводка ЖК × фасет («Сравнение ЖК» T02, T15, T16); facet null — весь ЖК */
    zhkFacetStats(slug, facet) {
      const z = bySlug.get(slug);
      if (!z || (z.saleState !== 'sale' && z.saleState !== 'built')) return null;
      return stats({ projectId: z.id, ...(facet ? { facet } : {}) });
    },
    /** Посадочная заново по данным: сколько лотов, доли, ЖК и корпуса (50 §50.4) */
    facetStats(row) {
      const all = idx.lotsOf({}, cat);
      if (row.t === 'T16') {
        const set = idx.lotsOf({ facet: row.facet }, cat);
        const per = new Map();
        for (const u of set) per.set(u.projectId, (per.get(u.projectId) ?? 0) + 1);
        return {
          count: set.length,
          share: set.length / all.length,
          zhkShare: set.length ? Math.max(...per.values()) / set.length : 0,
          zhks: per.size,
          buildings: new Set(set.map((u) => u.buildingId)).size,
        };
      }
      const z = idx.zhkView(/** @type {any} */ (row.zhk), cat);
      const parent = idx.lotsOf({ projectId: z.id }, cat);
      const set = idx.lotsOf({ projectId: z.id, facet: row.t === 'T05t' ? 'taunhausy' : row.facet }, cat);
      return { count: set.length, parentShare: parent.length ? set.length / parent.length : 0, zhks: 1, buildings: 0 };
    },
    /** lastmod страницы своей копией правила 50 §50.11 (D93) — не published() core: {date, src} или null */
    lastmodOf: lastmodRule({ idx, cat, root, epoch: epochOf(root) }),
    /** numberOfRooms лота или планировки по пути страницы (published().ctx): roomsLegal, студия — STUDIO_ROOMS (D21) */
    roomsOf(pub) {
      const v = pub?.ctx?.lot ? idx.lotView(String(pub.ctx.lot), cat) : pub?.ctx?.plan ? idx.planView(String(pub.ctx.plan), cat) : null;
      return v ? (v.studio ? STUDIO_ROOMS : v.roomsLegal) : undefined;
    },
    /** Пути страниц лотов в продаже по запросу lotsOf (link-graph: «24 лота», «4 похожих»); facet вне данных — null */
    lotPaths(q = {}) {
      try {
        return idx.lotsOf(q, cat).map((u) => lotUrl(u));
      } catch {
        return null;
      }
    },
    /** Тип T05 планировки: studii, 1–4-komnatnye (4+ — 4-komnatnye); не квартира (ТХ, пентхаус) — null */
    planTip(id) {
      const v = idx.planView(id, cat);
      if (v.format && v.format !== 'flat') return null;
      return v.studio || v.roomsLegal === null ? 'studii' : `${Math.min(4, v.roomsLegal)}-komnatnye`;
    },
    /** Класс ЖК (Project.class) по слагу: «того же класса» в B12 (50 §50.12) */
    zhkClass: (slug) => cat.projects.find((p) => p.slug === slug)?.class ?? null,
    /** Строка вида (D66) и подпись отделки data — факты описания оффера YRL (feeds-assert); ветка строки — sun, km, природа */
    viewLine: status.viewLine,
    viewLineKind: status.viewLineKind,
    finishLabel,
    /** Даты оффера YRL (D136: одна функция data — её же берёт гейт) */
    yrlDates: status.yrlDates,
    idx,
    cat,
  };
}

// ═════════ правила страницы ═════════

/** Ключи интента (50 §50.8 п. 2): регулярки — по тексту low() */
const INTENT = {
  T01: /новостройк/u,
  T02: /новостройк/u,
  T03: /жк «/u,
  T04: /квартиры( и таунхаусы)? в жк/u,
  T06: /планировк/u,
  T07: /планировк/u,
  T08: /№ \d+/u,
  T08t: /№ \d+/u,
  T12: /на карте/u,
  T15: /квартиры в новостройках/u,
  T26: /машино-места/u,
};
const WAY_KW = {
  ipoteka: /ипотек/u,
  'semeynaya-ipoteka': /семейная ипотека/u,
  rassrochka: /рассрочка/u,
  'trade-in': /обмен квартиры/u,
  eskrou: /эскроу/u,
  bronirovanie: /бронь/u,
  distancionno: /дистанционно/u,
};
/** FACET.kw — основа отличительного слова */
export function facetKw(facet) {
  const n = /^(\d)-komnatnye$/.exec(facet)?.[1];
  if (n) return new RegExp(`${n}-комнатн`, 'u');
  if (/^sdacha-20\d{2}$/.test(facet)) return /сдач\p{L}* в 20\d{2}/u;
  const kw = {
    studii: 'студи',
    penthausy: 'пентхаус',
    dvuhurovnevye: 'двухуровнев',
    's-terrasoy': 'террас',
    's-otdelkoy': 'отделк',
    's-patio': 'патио',
    's-vysokimi-potolkami': 'потолк',
    gotovye: 'готов',
    'pod-semeynuyu-ipoteku': 'семейн\\p{L}* ипотек',
    taunhausy: 'таунхаус',
  }[facet];
  return kw ? new RegExp(kw, 'u') : null;
}
const H1_KEY = new Set(['T01', 'T02', 'T04', 'T05', 'T05t', 'T06', 'T07', 'T08', 'T08t', 'T09', 'T15', 'T16']);
const FIRST_WORD = new Set(['T09', 'T10', 'T11', 'T13', 'T14', 'T17', 'T19', 'T21', 'T21p', 'T23', 'T24', 'T25']);
const stem = (w) => w.slice(0, Math.max(3, Math.ceil(w.length * 0.6)));
/** Ключ интента страницы: {re, h1} — нужен ли и в H1; null — шаблон без ключа (T20, T22, T23a, T27–T29) */
export function intentOf(t, params, h1) {
  let re = INTENT[t];
  if (t === 'T18') re = WAY_KW[params.way];
  if (t === 'T05' || t === 'T05t' || t === 'T16') re = facetKw(params.tip ?? params.facet ?? 'taunhausy') ?? undefined;
  if (!re && FIRST_WORD.has(t) && h1) {
    const w = words(h1)[0];
    if (w) re = new RegExp(escapeRe(stem(w)), 'u');
  }
  return re ? { re, h1: H1_KEY.has(t) } : null;
}

/** [morph]: шаблон не разрешился или латиница (50 §50.8 п. 5) */
export function morphIssue(s) {
  if (!s) return null;
  if (/[{}]/.test(s)) return 'фигурная скобка';
  if (/(?<![\p{L}])(?:undefined|NaN|null)(?![\p{L}])/u.test(s)) return 'undefined/NaN/null';
  if (/г\.\s?о\./u.test(s)) return '«г. о.»';
  // латиница — кроме римских кварталов («IV кв. 2027», «II и IV кв. 2027» — токен {ready}) и слова «cookie» (T28d)
  if (/[A-Za-z]/.test(s.replace(/(?<![A-Za-z])[IVX]{1,4}(?=(?:\s?(?:,|и|–|—)\s?[IVX]{1,4})*\s?кв\.)/g, '').replace(/(?<![A-Za-z])cookie(?![A-Za-z])/gi, '')))
    return 'латиница';
  return null;
}

/** Подряд повторённая n-грамма слов (1–4), «Сажень»: одиночные числа и однобуквенные слова не считаются */
export function repeatedNgram(text, maxN = 4) {
  const w = words(text);
  for (let n = 1; n <= maxN; n++)
    for (let i = 0; i + 2 * n <= w.length; i++) {
      const a = w.slice(i, i + n).join(' ');
      if (n === 1 && (/^\d+$/.test(a) || a.length < 2)) continue;
      if (a === w.slice(i + n, i + 2 * n).join(' ')) return a;
    }
  return undefined;
}

/** Привязка OG (D62) — своя копия правила, не ogFile() ядра: гейт не доверяет проверяемому коду */
export function expectedOg(t, params) {
  if (params.zhk && /^T(0[3-9]|1[0-4])/.test(t)) return `zhk-${params.zhk}`;
  if (['T15', 'T16', 'T25', 'T26'].includes(t)) return 'razdel-kvartiry';
  if (/^T(17|18|19|20)$/.test(t)) return 'razdel-kak-kupit';
  if (/^T2[123]/.test(t)) return 'razdel-novosti';
  if (t === 'T27') return 'razdel-o-kompanii';
  return 'default';
}
export const ogNames = (slugs) => [...slugs.map((s) => `zhk-${s}`), ...OG_RAZDEL];

/** Реклама кредита в мете ([ad-meta], 08 §2.11 упрощённо; полный lint-ads — свой гейт) */
const AD_META = [
  /\d\s?%/u,
  /₽\s*\/\s*мес/u,
  /годовых/u,
  /(?<![\p{L}\d])ставк\p{L}*\s+(?:от\s+)?\d/iu,
  /(?<![\p{L}\d])пск\s*(?:от\s*)?\d/iu,
  /(?<![\p{L}\d])взнос\p{L}*\s+(?:от\s+)?\d/iu,
  /(?<![\p{L}\d])платеж\p{L}*\s+(?:от\s+)?\d/iu,
];
export const adMetaHit = (s) => AD_META.find((re) => re.test(low(s)))?.source ?? null;
/** Номер ИНН/ОГРН(ИП) в тексте (D32): 10–15 цифр, в т. ч. нули демо; слово без номера — не нарушение */
export const INN_RE = /(?<![\p{L}\d])(ИНН|ОГРНИП|ОГРН)(?![\p{L}\d])\D{0,12}?(\d[\d ]{8,18}\d)/u;
const LD_SKIP = new Set(['@id', '@context', 'url', 'item', 'image', 'logo', 'contentUrl', 'layoutImage', 'sameAs', 'email', 'telephone']);
/** Строковые значения JSON-LD (кроме ссылок и контактов): [key, value] */
function ldStrings(nodes) {
  const out = [];
  walkJson(nodes, (o) => {
    for (const [k, v] of Object.entries(o)) if (typeof v === 'string' && !LD_SKIP.has(k)) out.push([k, v]);
  });
  return out;
}

/** Нормативные bot-meta и robots по режиму (50 §50.6) */
export function botMetaWant(ix, mode) {
  if (mode === 'closed') return { bots: 'noindex, nofollow', robots: undefined };
  return { bots: ix === 'n' ? 'noindex, follow' : undefined, robots: ix === 'i' ? 'max-image-preview:large' : undefined };
}

/** «от 11,8 млн ₽», «от 11,8 до 12,2 млн ₽», «11,8–12,2 млн ₽» (нижняя граница) / «19 452 300 ₽» → {mln} | {rub} */
export function priceOfText(s) {
  const t = norm(s);
  const mln = /(\d+(?:,\d+)?)(?:\s*(?:–|—|-|до)\s*\d+(?:,\d+)?)?\s*млн/u.exec(t);
  if (mln) return { mln: Number(mln[1].replace(',', '.')) };
  const rub = /(\d[\d ]*\d|\d)\s*₽/u.exec(t);
  return rub ? { rub: Number(rub[1].replace(/ /g, '')) } : null;
}
/** Совпадает ли цена из текста с числом: млн — по fromLabel() = ceil(min/1e5)/10 (10 §10.26) */
export const priceMatches = (txt, value) =>
  !!txt && ('rub' in txt ? txt.rub === value : Math.abs(txt.mln - Math.ceil(value / 1e5) / 10) < 1e-9);

const BAN = ['Product', 'Review', 'AggregateRating', 'Person', 'SearchAction', 'Event', 'FinancialProduct', 'LoanOrCredit'];
const PAGE_TYPES = ['WebPage', 'CollectionPage', 'AboutPage', 'ContactPage', 'ImageGallery', 'RealEstateListing', 'ItemPage', 'FAQPage'];
const COLLECTION_LIST = new Set(['T02', 'T06', 'T21', 'T21p', 'T23']);
const COLLECTION_NOLIST = new Set(['T04', 'T05', 'T05t', 'T15', 'T16']);
const empty = (v) =>
  v == null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length);

/** Схемы по шаблонам (50 §50.9): ошибки строками */
export function schemaIssues(p, ctx) {
  const out = [];
  const ld = p.ld;
  const own = ctx.site + p.path;
  const nodesOf = (type) => ld.filter((n) => typesOf(n).includes(type));
  const all = [];
  walkJson(ld, (o) => all.push(o));
  const anyOf = (type) => all.filter((o) => typesOf(o).includes(type));
  const req = (n, label, keys) => {
    for (const k of keys) if (empty(n?.[k])) out.push(`${label} без ${k}`);
  };
  const need = (type, label = type) => {
    const n = nodesOf(type)[0];
    if (!n) out.push(`нет ${label}`);
    return n;
  };
  const t = p.t;
  if (t === 'T29e') return out;
  // страница: у лота (T08, T08t) узла страницы нет — Apartment/SingleFamilyResidence#lot (50 §50.9)
  const lotPage = t === 'T08' || t === 'T08t';
  const page = ld.find((n) => n['@id'] === `${own}#webpage`) ?? ld.find((n) => typesOf(n).some((x) => PAGE_TYPES.includes(x)));
  const state = p.params.zhk ? ctx.data?.zhk(p.params.zhk)?.saleState : undefined;
  let pageType = COLLECTION_LIST.has(t) || COLLECTION_NOLIST.has(t) ? 'CollectionPage' : t === 'T13' ? 'ImageGallery' : 'WebPage';
  if (t === 'T03' && (state === 'sale' || state === 'built')) pageType = 'RealEstateListing';
  if (t === 'T27' && ['o-kompanii', 'o-proekte'].includes(p.params.s)) pageType = 'AboutPage';
  if (t === 'T27' && p.params.s === 'kontakty') pageType = 'ContactPage';
  if (!page) {
    if (!lotPage) out.push(`нет узла страницы (${pageType})`);
  } else {
    const ok = typesOf(page).includes(pageType) || (pageType === 'WebPage' && typesOf(page).some((x) => PAGE_TYPES.includes(x)));
    if (!ok && !(t === 'T07' && typesOf(page).includes('RealEstateListing')))
      out.push(`узел страницы ${typesOf(page).join(',')} ≠ ${pageType}`);
    req(page, typesOf(page)[0] ?? 'страница', t === 'T01' ? ['name', 'url'] : ['name', 'url', 'breadcrumb']);
    if (page.url && page.url !== own) out.push(`url страницы ${page.url} ≠ ${own}`);
  }
  // крошки: везде, кроме T01 и 404; последний элемент без item
  if (t !== 'T01') {
    const bc = need('BreadcrumbList');
    const items = [].concat(bc?.itemListElement ?? []);
    if (bc && !items.length) out.push('BreadcrumbList пуст');
    items.forEach((it, i) => {
      if (i < items.length - 1 && empty(it.item)) out.push(`крошка ${i + 1} без item`);
      if (i === items.length - 1 && !empty(it.item)) out.push('последняя крошка с item');
    });
  }
  const org = (label) => {
    const n = ld.find((x) => x['@id'] === `${ctx.site}/#org` && typesOf(x).includes('Organization'));
    if (!n) return out.push(`нет полного Organization ${ctx.site}/#org (${label})`);
    req(n, 'Organization', [
      'name',
      'alternateName',
      'legalName',
      'url',
      'logo',
      'foundingDate',
      'address',
      'telephone',
      'email',
      'description',
    ]);
    const alt = [].concat(n.alternateName ?? []);
    if (!alt.includes('Окоем') || !alt.includes('Okoem')) out.push('Organization.alternateName ≠ ["Окоем","Okoem"]');
    const logo = typeof n.logo === 'string' ? n.logo : n.logo?.url;
    if (logo && !String(logo).endsWith('/icon-512.png')) out.push(`Organization.logo ${logo} ≠ /icon-512.png`);
    if (ctx.demo && n.description && n.description !== 'Вымышленная компания, демонстрационный сайт')
      out.push('Organization.description в демо ≠ «Вымышленная компания, демонстрационный сайт»');
  };
  if (t === 'T01' || (t === 'T27' && ['o-kompanii', 'kontakty'].includes(p.params.s))) {
    org(t);
    need('WebSite');
  }
  if (COLLECTION_LIST.has(t)) {
    const list = ld.find((n) => typesOf(n).includes('ItemList'));
    if (!list) out.push('нет ItemList#list');
    else {
      if (!String(list['@id'] ?? '').endsWith('#list')) out.push('ItemList без @id …#list');
      [].concat(list.itemListElement ?? []).forEach((it, i) => req(it, `ListItem ${i + 1}`, ['position', 'url', 'name']));
      const kb = Buffer.byteLength(JSON.stringify(list)) / 1024;
      if (kb > 3) out.push(`ItemList ${kb.toFixed(1)} КБ > 3`);
    }
  }
  if (COLLECTION_NOLIST.has(t) && anyOf('ItemList').length) out.push('ItemList на выдаче (на странице — лоты)');
  if (t === 'T03') {
    const zhk = ld.find((n) => n['@id'] === `${ctx.site}/zhk/${p.params.zhk}/#zhk`);
    if (!zhk || !typesOf(zhk).includes('ApartmentComplex')) out.push(`нет ApartmentComplex ${ctx.site}/zhk/${p.params.zhk}/#zhk`);
    else {
      req(zhk, 'ApartmentComplex', [
        'name',
        'url',
        'address',
        'numberOfAccommodationUnits',
        'numberOfAvailableAccommodationUnits',
        'image',
      ]);
      const img = [].concat(zhk.image ?? []).map((x) => (typeof x === 'string' ? x : (x?.url ?? x?.contentUrl)));
      if (img.length < 1 || img.length > 3) out.push(`ApartmentComplex.image: ${img.length} (1–3)`);
      for (const u of img) if (!/\.jpe?g$/i.test(String(u))) out.push(`ApartmentComplex.image не JPEG: ${u}`);
    }
    const faq = need('FAQPage');
    const q = [].concat(faq?.mainEntity ?? []).length;
    if (faq && (q < 6 || q > 8)) out.push(`FAQPage: вопросов ${q} (6–8, D89)`);
    if (state === 'sale' || state === 'built') {
      if (page) req(page, 'RealEstateListing', ['datePosted', 'about']);
      const sz = ld.find((n) => n['@id'] === `${ctx.site}/#sz-${p.params.zhk}`);
      if (!sz) out.push(`нет Organization ${ctx.site}/#sz-${p.params.zhk}`);
      else req(sz, 'Organization СЗ', ['parentOrganization']);
      const ao = anyOf('AggregateOffer')[0];
      if (!ao) out.push('нет AggregateOffer');
      else {
        req(ao, 'AggregateOffer', ['priceCurrency', 'lowPrice', 'highPrice', 'offerCount', 'businessFunction', 'seller']);
        if (ao.seller && ao.seller['@id'] !== `${ctx.site}/#sz-${p.params.zhk}`) out.push('AggregateOffer.seller ≠ #sz-{slug} (D81)');
      }
    }
  }
  if (t === 'T07') {
    const fp = ld.find((n) => n['@id'] === `${own}#plan`);
    if (!fp || !typesOf(fp).includes('FloorPlan')) out.push(`нет FloorPlan ${own}#plan`);
    else {
      req(fp, 'FloorPlan', ['name', 'floorSize', 'numberOfRooms', 'numberOfBedrooms', 'numberOfBathroomsTotal', 'layoutImage']);
      if (fp.floorSize && fp.floorSize.unitCode !== 'MTK') out.push('FloorPlan.floorSize.unitCode ≠ MTK');
      if (fp.layoutImage && !/\/plans\/[^/]+\.png$/.test(String(fp.layoutImage?.url ?? fp.layoutImage)))
        out.push('FloorPlan.layoutImage не /plans/…png');
    }
  }
  if (t === 'T08' || t === 'T08t') {
    const type = t === 'T08' ? 'Apartment' : 'SingleFamilyResidence';
    const lot = ld.find((n) => n['@id'] === `${own}#lot`);
    if (!lot || !typesOf(lot).includes(type)) out.push(`нет ${type} ${own}#lot`);
    else {
      req(lot, type, ['floorLevel', 'floorSize', 'numberOfRooms', 'numberOfBedrooms', 'accommodationFloorPlan', 'containedInPlace']);
      if (t === 'T08t' && ![].concat(lot.additionalProperty ?? []).some((x) => x?.name === 'Участок, сот.'))
        out.push('SingleFamilyResidence без additionalProperty «Участок, сот.»');
    }
  }
  if (t === 'T22' || t === 'T23a') {
    const type = t === 'T22' ? 'NewsArticle' : 'Article';
    const a = need(type);
    if (a) {
      req(a, type, ['headline', 'datePublished', 'dateModified', 'author', 'publisher', 'image']);
      for (const k of ['author', 'publisher']) if (a[k] && a[k]['@id'] !== `${ctx.site}/#org`) out.push(`${type}.${k} ≠ #org`);
      const img = [].concat(a.image ?? []).map((x) => (typeof x === 'string' ? x : x?.url));
      if (a.image && (img.length !== 3 || img.some((u) => !/\.jpe?g$/i.test(String(u)))))
        out.push(`${type}.image: нужно 3 JPEG (обложка, ~4x3, ~1x1)`);
    }
  }
  if (t === 'T27' && p.params.s === 'kontakty') {
    const office = anyOf('RealEstateAgent')[0];
    if (!office) out.push('нет RealEstateAgent#office');
    else req(office, 'RealEstateAgent', ['address', 'telephone', 'email', 'openingHours', 'parentOrganization']);
  }
  if (t === 'T27' && p.params.s === 'faq') {
    const faq = need('FAQPage');
    if (faq && ![].concat(faq.mainEntity ?? []).length) out.push('FAQPage без вопросов');
  }
  return out;
}

/** Правила одной страницы */
export function checkPage(p, ctx, r) {
  const u = p.path;
  const pend = pendingOf(ctx, p.t, u);
  const E = (rule, msg) => r.add(rule, u, msg, pend);
  const is404 = p.t === 'T29e';
  const own = ctx.site + u;
  // [h1] [morph]
  if (p.h1s.length !== 1) E('h1', `<h1> на странице: ${p.h1s.length}`);
  else if (!p.h1) E('h1', 'пустой <h1>');
  for (const [where, s] of [
    ['title', p.title],
    ['description', p.description ?? ''],
    ['H1', p.h1],
  ]) {
    const bad = morphIssue(norm(s));
    if (bad) E('morph', `${where}: ${bad} — «${norm(s)}»`);
  }
  // [len] [desc-all]
  if (!p.title) E('len', 'нет <title>');
  const tl = graphemes(p.title);
  if (tl > TITLE_MAX) E('len', `title ${tl} > ${TITLE_MAX}: «${p.title}»`);
  if (p.description === undefined) {
    if (!is404) E('desc-all', 'нет description');
  } else {
    const dl = graphemes(p.description);
    if (dl < DESC.min || dl > DESC.max) E('len', `description ${dl} знаков (${DESC.min}–${DESC.max}): «${p.description}»`);
    const n = (p.description.match(/Демо-проект/g) ?? []).length;
    if (ctx.demo && (!p.description.startsWith(DEMO_PREFIX) || n !== 1))
      E('desc-all', `в демо description начинается «${DEMO_PREFIX.trim()}» ровно один раз: «${p.description.slice(0, 40)}…»`);
    if (!ctx.demo && n) E('desc-all', '«Демо-проект» в description без site.demo');
    const ogd = p.meta('og:description');
    if (ogd !== p.description) E('desc-all', `og:description ≠ description`);
  }
  // [mode] « · демо»: только в open; у frontmatter-шаблонов — если влезает
  const suffix = p.title.endsWith(DEMO_SUFFIX);
  if (ctx.mode === 'open' && !suffix && !(FRONTMATTER.has(p.t) && tl + graphemes(DEMO_SUFFIX) > TITLE_MAX))
    E('mode', `в open title без « · демо»: «${p.title}»`);
  if (ctx.mode !== 'open' && suffix) E('mode', `« · демо» в title вне open: «${p.title}»`);
  // [h1-title] [intent-kw]
  const base = baseTitle(p.title);
  if ((p.ix === 'i' || p.ix === 'c') && p.h1 && low(base) === low(p.h1)) E('h1-title', `title без бренда = H1: «${p.h1}»`);
  if (p.ix === 'i' || p.ix === 'c') {
    const kw = intentOf(p.t, p.params, p.h1);
    if (kw) {
      if (!kw.re.test(low(p.title))) E('intent-kw', `title без ключа /${kw.re.source}/: «${p.title}»`);
      if (kw.h1 && p.h1 && !kw.re.test(low(p.h1))) E('intent-kw', `H1 без ключа /${kw.re.source}/: «${p.h1}»`);
    }
  }
  // [nbsp]: обычные пробелы и дефисы в мете и JSON-LD (tpMeta, 50 §50.7)
  const rawHead = p.html.slice(0, Math.max(0, p.html.indexOf('</head>'))).replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, '');
  if (/&(?:amp;)?(?:nbsp|#160|#xa0|shy|#8209|#x2011);/i.test(rawHead)) E('nbsp', 'мнемоника &nbsp; / &shy; / &#8209; в <head>');
  const NB = /[\u00a0\u202f\u2009\u2011\u00ad\u2060]/;
  const metaFields = [
    ['title', p.titleRaw ?? ''],
    ...findAll(p.head, (n) => n.tag === 'meta' && n.attrs.content !== undefined).map((n) => [
      n.attrs.name ?? n.attrs.property ?? 'meta',
      n.attrs.content,
    ]),
  ];
  const nb = metaFields.filter(([, v]) => NB.test(v)).map(([k]) => k);
  if (nb.length) E('nbsp', `U+00A0/U+202F/U+2011/U+00AD в ${[...new Set(nb)].join(', ')} (tpMeta)`);
  if (p.ldRaw.some((s) => NB.test(s) || /\\u(?:00a0|202f|2011|00ad)/i.test(s))) E('nbsp', 'U+00A0/U+2011 в JSON-LD (tpMeta)');
  // [repeat]
  const heads = [];
  walkJson(p.ld, (o) => typeof o.headline === 'string' && heads.push(o.headline));
  for (const [where, s] of [['title', base], ['H1', p.h1], ['og:title', p.meta('og:title') ?? ''], ...heads.map((h) => ['headline', h])]) {
    const rep = s && repeatedNgram(s);
    if (rep) E('repeat', `в ${where} подряд «${rep}»: «${norm(s)}»`);
  }
  // [canonical] [404] og:url
  if (is404) {
    if (p.canonical) E('404', 'canonical на 404');
    if (p.meta('og:url')) E('404', 'og:url на 404');
  } else {
    const c = p.canonical;
    if (!c) E('canonical', 'нет canonical');
    else {
      if (!c.startsWith(`${ctx.site}/`) || !/^https:\/\//.test(c) || /[?#]/.test(c) || !(c.endsWith('/') || /\.[a-z0-9]+$/i.test(c)))
        E('canonical', `не абсолютный https на ${ctx.site} со слэшем без query: ${c}`);
      if (p.ix === 'c') {
        // одна поломка — одна ошибка: есть цель в published() — сверка с ней, нет — хотя бы не на себя
        const want = ctx.pubs?.get(u)?.canonical;
        if (want) {
          if (c !== ctx.site + want) E('canonical', `canonical ${c} ≠ published().canonical ${want}`);
        } else if (c === own) E('canonical', 'у c canonical на себя');
      } else if (c !== own) E('canonical', `не self: ${c}`);
    }
    if (p.meta('og:url') !== own) E('og', `og:url ${p.meta('og:url') ?? '—'} ≠ ${own}`);
  }
  // [og]
  const img = p.meta('og:image');
  if (!img) E('og', 'нет og:image');
  else {
    const name = new RegExp(`^${escapeRe(ctx.site)}/og/([a-z0-9-]+)\\.jpg$`).exec(img)?.[1];
    if (!name) E('og', `og:image не /og/*.jpg на ${ctx.site}: ${img}`);
    else {
      const want = expectedOg(p.t ?? '', p.params);
      if (name !== want) E('og', `og:image ${name}.jpg ≠ ${want}.jpg (D62)`);
    }
    if (p.meta('og:image:width') !== '1200' || p.meta('og:image:height') !== '630') E('og', 'og:image:width/height ≠ 1200×630');
    if (!p.meta('og:image:alt')) E('og', 'нет og:image:alt');
  }
  const ogt = p.meta('og:title');
  if (p.t === 'T20' ? !(ogt && norm(p.title).startsWith(norm(ogt))) : norm(ogt) !== base) E('og', `og:title «${ogt ?? '—'}» ≠ «${base}»`);
  // og:type, og:locale, og:site_name, twitter:card, article:*_time (50 §50.7)
  const article = p.t === 'T22' || p.t === 'T23a';
  for (const [k, want] of [
    ['og:type', article ? 'article' : 'website'],
    ['og:locale', 'ru_RU'],
    ['og:site_name', BRAND],
    ['twitter:card', 'summary_large_image'],
  ])
    if (p.meta(k) !== want) E('og', `${k} «${p.meta(k) ?? '—'}» ≠ «${want}»`);
  const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
  const pt = p.meta('article:published_time');
  const mt = p.meta('article:modified_time');
  if (article) {
    if (!pt) E('og', 'статья без article:published_time');
    for (const [k, v] of [
      ['article:published_time', pt],
      ['article:modified_time', mt],
    ])
      if (v && !ISO_TIME.test(v)) E('og', `${k} «${v}» не ISO 8601 со смещением`);
    if (pt && mt && mt < pt) E('og', `article:modified_time ${mt} раньше published_time ${pt}`);
    if (pt && mt && ISO_TIME.test(pt) && ISO_TIME.test(mt) && mt.slice(0, 10) > ctx.epoch)
      E('og', `article:modified_time ${mt} позже эпохи ${ctx.epoch}`);
  } else {
    const extra = findAll(p.head, (n) => n.tag === 'meta' && /^article:/.test(n.attrs.property ?? '')).map((n) => n.attrs.property);
    if (extra.length) E('og', `${[...new Set(extra)].join(', ')} вне статьи (T22, T23a)`);
  }
  // [mode] bot-meta, robots, verification, ИНН, prod-поля
  const want = botMetaWant(p.ix, ctx.mode);
  for (const b of BOTS) if (p.meta(b) !== want.bots) E('mode', `<meta name="${b}"> «${p.meta(b) ?? '—'}» ≠ «${want.bots ?? '—'}»`);
  const robots = p.metaAll('robots');
  if (robots.some((v) => /noindex|nofollow|none/i.test(v)))
    E('mode', `общий <meta name="robots"> «${robots.join(', ')}» (только bot-meta, 50 §50.6)`);
  else if ((robots[0] ?? undefined) !== want.robots) E('mode', `<meta name="robots"> «${robots[0] ?? '—'}» ≠ «${want.robots ?? '—'}»`);
  if (ctx.mode === 'closed' && (p.meta('yandex-verification') || p.meta('google-site-verification'))) E('mode', 'verification в closed');
  const keys = new Set();
  walkJson(p.ld, (o) => Object.keys(o).forEach((k) => keys.add(k)));
  if (keys.has('taxID') && !(ctx.mode === 'prod' && !ctx.demo)) E('mode', 'taxID в JSON-LD (только prod без site.demo, D32)');
  for (const k of ['geo', 'sameAs', 'contactPoint']) if (keys.has(k) && ctx.mode !== 'prod') E('mode', `${k} в JSON-LD вне prod`);
  if (!['T28', 'T28d'].includes(p.t ?? '')) {
    // D32: видимые номера реквизитов (и нули «демо»); слово «ИНН» в подписи поля, ошибке формы, тексте — можно
    const txt = textOf(p.body, (n) => visibleSkip(n) || n.attrs.id === 'rekvizity' || n.tag === 'form' || n.tag === 'label');
    const hit = INN_RE.exec(txt);
    if (hit) E('mode', `номер ${hit[1]} в тексте вне #rekvizity и юр. документов (D32): «${hit[0]}»`);
  }
  // [ad-meta]: title, og:title, og:image:alt, H1 — без %, ₽/мес, ставки, взноса, срока (50 §50.8 п. 3); description и
  // JSON-LD (FAQPage = видимому тексту) — AD_RE с белым списком 70 §70.8, как lint-ads
  const strict = [
    ['title', p.title],
    ['og:title', ogt ?? ''],
    ['og:image:alt', p.meta('og:image:alt') ?? ''],
    ['H1', p.h1],
  ];
  const wide = [
    ['description', p.description ?? ''],
    ['og:description', p.meta('og:description') ?? ''],
    ...ldStrings(p.ld).map(([k, v]) => [`JSON-LD ${k}`, v]),
  ];
  for (const [where, s] of strict) {
    const hit = adMetaHit(s);
    if (hit) E('ad-meta', `${where}: «%», ₽/мес, ставка, взнос или срок в мете (50 §50.8 п. 3) /${hit}/ — «${norm(s).slice(0, 80)}»`);
  }
  for (const [where, s] of wide) {
    const [hit] = adHits(s);
    if (hit) E('ad-meta', `${where}: «${hit.m}» — AD_RE в мете (70 §70.8, 50 §50.14) — «${norm(s).slice(0, 80)}»`);
  }
  if (p.t === 'T19' || p.t === 'T20')
    for (const [where, s] of [...strict.filter(([w]) => w !== 'og:image:alt'), ...wide.filter(([w]) => !w.startsWith('JSON'))])
      if (/\d/.test(s)) E('ad-meta', `${where}: цифры в мете акций (§6.5) — «${norm(s).slice(0, 80)}»`);
  // JSON-LD
  for (const e of p.ldErrors) E('jsonld', `не разбирается: ${e}`);
  const types = new Set();
  walkJson(p.ld, (o) => typesOf(o).forEach((x) => types.add(x)));
  for (const b of BAN) if (types.has(b)) E('schema-ban', `@type ${b}`);
  const hasOffers = keys.has('offers') || types.has('Offer') || types.has('AggregateOffer');
  if ((p.t === 'T08' || p.t === 'T08t') && hasOffers) E('schema-ban', 'offers на лоте');
  const state = p.params.zhk ? ctx.data?.zhk(p.params.zhk)?.saleState : undefined;
  if (state === 'presale' && hasOffers) E('schema-ban', 'offers у presale');
  if (types.has('FAQPage') && !(p.t === 'T03' || u === '/faq/')) E('schema-ban', 'FAQPage вне /faq/ и T03 (D89)');
  for (const msg of schemaIssues(p, ctx)) E('schema-req', msg);
  // [jsonld-visible]
  const page = p.ld.find((n) => n['@id'] === `${own}#webpage`);
  const art = p.ld.find((n) => typesOf(n).some((x) => x === 'NewsArticle' || x === 'Article'));
  if (page?.name && p.h1 && norm(page.name) !== p.h1) E('jsonld-visible', `name «${page.name}» ≠ H1 «${p.h1}»`);
  if (art?.headline && p.h1 && norm(art.headline) !== p.h1) E('jsonld-visible', `headline «${art.headline}» ≠ H1 «${p.h1}»`);
  if (art?.datePublished) {
    const time = find(p.main ?? p.body, (n) => n.tag === 'time' && !!n.attrs.datetime);
    if (!time || time.attrs.datetime.slice(0, 10) !== String(art.datePublished).slice(0, 10))
      E('jsonld-visible', `datePublished ${art.datePublished} ≠ <time datetime> ${time?.attrs.datetime ?? '—'}`);
  }
  const ao = [];
  walkJson(p.ld, (o) => typesOf(o).includes('AggregateOffer') && ao.push(o));
  const priceEl = find(p.main, (n) => n.attrs['data-price'] !== undefined && !inTemplate(n));
  const countEl = find(p.main, (n) => n.attrs['data-count'] !== undefined && !inTemplate(n));
  const count = countEl ? (countOf(textOf(countEl)) ?? NaN) : undefined;
  for (const o of ao) {
    if (!priceEl) E('jsonld-visible', 'AggregateOffer есть, [data-price] в <main> нет');
    else if (!priceMatches(priceOfText(textOf(priceEl)), Number(o.lowPrice)))
      E('jsonld-visible', `lowPrice ${o.lowPrice} ≠ первому [data-price] «${textOf(priceEl)}»`);
    if (count !== undefined && Number(o.offerCount) !== count) E('jsonld-visible', `offerCount ${o.offerCount} ≠ [data-count] ${count}`);
  }
  // [price-sync] [count-sync] «одна правда» по данным
  const st = ctx.data?.statsFor(p.t, p.params);
  if (st && st.count) {
    for (const o of ao) {
      if (Number(o.lowPrice) !== st.min) E('price-sync', `lowPrice ${o.lowPrice} ≠ минимум свободных ${st.min}`);
      if (Number(o.offerCount) !== st.count) E('count-sync', `offerCount ${o.offerCount} ≠ в продаже ${st.count}`);
    }
    if (priceEl && !priceMatches(priceOfText(textOf(priceEl)), st.min))
      E('price-sync', `первый [data-price] «${textOf(priceEl)}» ≠ минимум свободных ${st.min}`);
    if (count !== undefined && count !== st.count) E('count-sync', `[data-count] ${count} ≠ в продаже ${st.count}`);
  }
  // узел нарушения внутри заглушки чужой зоны (PlanCard lot, ZhkCard complex) — △ до интеграции (D125)
  const S = (rule, msg, node) => r.add(rule, u, msg, pend ?? (ctx.integrated ? null : stubOf(node, ctx.stubs, p.t)));
  if (ctx.data) oneTruth(p, ctx, E, st, S, (rule, msg) => r.warn(rule, u, msg));
  const rooms = ctx.data?.roomsOf(ctx.pubs?.get(u));
  if (rooms !== undefined)
    walkJson(p.ld, (o) => {
      if (o.numberOfRooms !== undefined && Number(o.numberOfRooms) !== rooms && (o['@id'] === `${own}#lot` || o['@id'] === `${own}#plan`))
        E('price-sync', `numberOfRooms ${o.numberOfRooms} ≠ roomsLegal ${rooms} (D21)`);
    });
}

const MONTHS_GEN = 'января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря';
/** «… на 1 ноября 2026» — дата цен (asOf) в тексте */
const AT_DATE = new RegExp(`(?<![\\p{L}])на (\\d{1,2} (?:${MONTHS_GEN}) \\d{4})`, 'gu');
/** Число с разрядами через пробел («1 236»), не хвост другого числа («1 236» ≠ 236) и не дробная часть («9,8») */
const NUM = String.raw`(?<!\d |[\d,])(\d{1,3}(?: \d{3})+|\d+)(?![\d,])`;
const UNIT = String.raw`(?:квартир\p{L}*|таунхаус\p{L}*)`;
const num = (s) => Number(s.replace(/ /g, ''));
/** «N квартир и M таунхаусов» в любом порядке: сумма; одно слово дважды («N квартир и M квартир») — не пара */
const PAIR = new RegExp(`${NUM} (квартир|таунхаус)\\p{L}* и ${NUM} (квартир|таунхаус)\\p{L}*`, 'u');
/** Счётное выражение: число при существительном счёта — «N квартир», «N таунхаусов», «N в продаже», «N свободно», «N лотов» */
const COUNTED = new RegExp(`${NUM} (?:${UNIT}|в продаже|свободн\\p{L}*|лот\\p{L}*|предложени\\p{L}*)`, 'gu');
/**
 * Пара «N квартир и M таунхаусов» строки (любой порядок, слова разные): {flats, th} или null
 * @param {string} s
 */
export function pairOf(s) {
  const m = PAIR.exec(norm(s));
  if (!m || m[2] === m[4]) return null;
  const [a, b] = [num(m[1]), num(m[3])];
  return m[2] === 'квартир' ? { flats: a, th: b, at: m.index, text: m[0] } : { flats: b, th: a, at: m.index, text: m[0] };
}
/**
 * Счётчик строки: первое счётное выражение — пара «N квартир и M таунхаусов» (сумма) или «N квартир», «N в продаже»,
 * «N свободно» (число при существительном, ревью r3·10.11: «Корпус 2 · 45 в продаже» → 45, «в 3 ЖК 261 квартира» → 261);
 * без существительного — единственное число строки («627»); иначе (чисел нет или несколько без существительного) —
 * undefined: «не разобрано»
 * @param {string} s
 */
export function countOf(s) {
  const t = norm(s);
  const pair = pairOf(t);
  const first = new RegExp(COUNTED.source, 'u').exec(t);
  if (pair && (!first || pair.at <= first.index)) return pair.flats + pair.th;
  if (first) return num(first[1]);
  const nums = [...t.matchAll(new RegExp(NUM, 'gu'))];
  return nums.length === 1 ? num(nums[0][1]) : undefined;
}
/**
 * «236 квартир», «625 квартир и 2 таунхауса», «2 таунхауса и 11 квартир», «52 квартиры в 2 ЖК», «4 в продаже» + «от 11,8
 * млн ₽» или «до 18,75 млн ₽» (лимит программы: сверяется счётчик, не цена); между ними — «,», «:», тире, «по цене»; рубли —
 * «₽», «руб.», «рублей» (ревью r3·10.11)
 */
const COUNT_FROM = new RegExp(
  `${NUM} (?:${UNIT}(?: и ${NUM} ${UNIT})?(?: в (\\d+) ЖК)?(?: в продаже)?|в продаже)[,:]?(?: [—–-])?(?: по цен\\p{L}*)? (от|до) (\\d+(?:,\\d+)?) млн (?:₽|руб\\.|рубл\\p{L}*)`,
  'u',
);
/**
 * «{count} от|до {X} млн ₽» в строке: {count, zhks?, dir, price, mln} или null; price — только у «от» (минимум выдачи)
 * @param {string} s
 */
export function countFrom(s) {
  const m = COUNT_FROM.exec(norm(s));
  if (!m) return null;
  const [, a, b, zhks, dir, mln] = /** @type {string[]} */ (m);
  return {
    count: num(a) + (b ? num(b) : 0),
    zhks: zhks ? Number(zhks) : undefined,
    dir,
    price: dir === 'от' ? { mln: Number(mln.replace(',', '.')) } : null,
    mln,
  };
}
/** В строке есть счёт и цена в млн, но countFrom её не разобрал — △ «не разобрано» (ревью r3·10.11) */
export const countFromMissed = (s) => countFrom(s) === null && new RegExp(COUNTED.source, 'u').test(norm(s)) && /\d млн/u.test(norm(s));
/** «Цена», «Цены», «цену» — словом, не «Ценность» */
const PRICE_WORD = /(?<![\p{L}])[Цц]ен[аыуе]?(?![\p{L}])/gu;
/** Дата «{число} {месяц} {год}» с границами числа: «11 ноября 2026» ≠ «1 ноября 2026» */
const DATE_AT = new RegExp(`^(?<![\\d])(\\d{1,2} (?:${MONTHS_GEN}) \\d{4})(?![\\d])`, 'u');
/**
 * Даты цен Dz price: дата сразу после «Цены [слово] [на]» (ревью r3·10.11 — не подстрокой: дата вида «оценка … на 1
 * ноября 2026» в той же Dz и «11 ноября» ⊃ «1 ноября» положительную проверку не проходят). «Цены на X» и «Цены 11 …» с
 * датой не по формату («на 01.11.2025», «на ноябрь 2025») — запись с date: null; «цена может измениться» — не дата
 * @param {string} t — norm-текст
 * @returns {{ date: string | null, text: string }[]}
 */
export function priceDates(t) {
  const out = [];
  for (const m of t.matchAll(PRICE_WORD)) {
    const rest = t.slice(m.index + m[0].length);
    const head = /^(?: (?!на )(\p{L}+))?( на)? /u.exec(rest);
    if (!head) continue;
    const tail = rest.slice(head[0].length);
    const date = DATE_AT.exec(tail);
    if (!head[2] && !/^\d/.test(tail)) continue; // «цена может измениться», «Цены актуальны.» — не дата цен
    const text = `${m[0]}${head[0]}${date ? date[1] : (tail.split(/[,;]|\.(?:\s|$)/)[0] ?? '').slice(0, 20)}`.trim();
    out.push({ date: date ? date[1] : null, text });
  }
  return out;
}
/** Даты «на {дата}» в строке, которые ≠ asOf */
const otherDates = (s, asOf) => [...norm(s).matchAll(AT_DATE)].map((m) => m[1]).filter((d) => d !== asOf);
const inCard = (n) => !!closest(n, (x) => /(?:^|\s)(?:plan|lot|zhk)-card(?:\s|$)/.test(x.attrs.class ?? ''));
const listAttr = (n, a) => (n?.attrs[a] ?? '').split(/\s+/).filter(Boolean);
/** «323 тыс. ₽/м²» → 323 000 с точностью тысячи; «323 456 ₽/м²» → точно; иначе null */
export function ppmOfText(s) {
  const t = norm(s);
  const k = /(\d[\d ]*\d|\d)\s*тыс\.?\s*₽\s?\/\s?м²/u.exec(t);
  if (k) return { k: num(k[1]) };
  const rub = /(\d[\d ]*\d|\d)\s*₽\s?\/\s?м²/u.exec(t);
  return rub ? { rub: num(rub[1]) } : null;
}
/** Цена метра из текста = ppm лота: «тыс.» — Math.round(ppm / 1000) (ppmText data), рубли — точно */
const ppmMatches = (txt, ppm) => !!txt && ('k' in txt ? txt.k === Math.round(ppm / 1000) : txt.rub === Math.round(ppm));
const isPpm = (s) => /₽\s?\/\s?м²/u.test(norm(s));
/** Суммы «… ₽» строки (разряды — одно число; «млн» — не сюда) */
const rubsOf = (s) => [...norm(s).matchAll(new RegExp(`${NUM} ₽`, 'gu'))].map((m) => num(m[1]));

/**
 * «Одна правда» SPEC §6.4 сверх сводки выдачи ([price-sync], [count-sync], ревью r1·10.11, r2·10.11):
 * - asOf: каждая Dz price несёт asOf (положительная проверка: «Цены на 01.11.2025», «на ноябрь», без года — ✗), «Цены …
 *   на X» ≠ asOf; «на {дата}» в description с ценой, у счётчиков [data-count] (их абзац: «· цены на {asOf}», 70 §70.3.3) и
 *   «По данным на {дата}» (статус лота, 70 §70.14.6);
 * - description «{count} от|до {min} млн ₽» (+ «в N ЖК») — по выдаче страницы или планировки (T07); T08 — суммы ₽ = цене;
 * - цена hero T07 — минимум свободных планировки; лот: каждая [data-price] с data-lot, строкой таблицы со ссылкой на лот
 *   или в hero и баре T08 — по lotView (цена, старая, опции отделки; ₽/м² — ppm);
 * - ZhkCard на любой странице — «от X», data-price, «N в продаже», data-count по сводке ЖК; сводка портфеля T01/T02
 *   (data-queue всех очередей в продаже) — по всем лотам; «Сравнение ЖК» (cat-table--zhk) — строка ЖК × фасет страницы;
 * - PlanCard где угодно — «от X» и «{freeCount} свободно»
 */
function oneTruth(p, ctx, E, st, S = (rule, msg) => E(rule, msg), W = (rule, msg) => E(rule, msg)) {
  const d = ctx.data;
  const pub = ctx.pubs?.get(p.path);
  const asOf = d.asOfText;
  const live = (n) => !inTemplate(n);
  if (asOf) {
    for (const dz of findAll(p.body, (n) => n.attrs['data-disclaimer'] === 'price' && live(n))) {
      const t = norm(textOf(dz));
      const dates = priceDates(t);
      const bad = dates.find((x) => x.date !== asOf);
      if (bad) S('price-sync', `Dz price «${bad.text}» ≠ asOf «${asOf}»`, dz);
      else if (!dates.length) S('price-sync', `Dz price без даты цен «${asOf}» (asOf): «${t.slice(0, 60)}»`, dz);
    }
    if (/₽/.test(p.description ?? ''))
      for (const x of otherDates(p.description, asOf)) E('price-sync', `description «на ${x}» ≠ asOf «${asOf}»`);
    // счётчик и его абзац: «236 в продаже · цены на {asOf}»
    for (const n of findAll(p.body, (x) => x.attrs['data-count'] !== undefined && live(x))) {
      const block = closest(n, (x) => x.tag === 'p' || x.tag === 'li' || x.tag === 'td') ?? n;
      for (const x of otherDates(textOf(block), asOf))
        S('price-sync', `счётчик «${norm(textOf(block)).slice(0, 50)}»: «на ${x}» ≠ asOf «${asOf}»`, n);
    }
    for (const m of norm(textOf(p.main)).matchAll(/[Пп]о данным на (\d{1,2} \p{L}+ \d{4})/gu))
      if (m[1] !== asOf) E('price-sync', `«${m[0]}» ≠ asOf «${asOf}» (70 §70.14.6)`);
  }
  const plan = p.t === 'T07' && pub?.ctx?.plan && d.planStats ? d.planStats(String(pub.ctx.plan)) : null;
  const scope = plan ? (plan.state === 'sale' ? plan : null) : st;
  const cf = countFrom(p.description ?? '');
  if (cf && scope?.count) {
    if (cf.price && !priceMatches(cf.price, scope.min))
      E('price-sync', `description «от ${cf.mln} млн ₽» ≠ минимум свободных ${scope.min}`);
    if (cf.count !== scope.count) E('count-sync', `description «${cf.count} …» ≠ в продаже ${scope.count}`);
    if (cf.zhks !== undefined && scope.zhks !== undefined && cf.zhks !== scope.zhks)
      E('count-sync', `description «в ${cf.zhks} ЖК» ≠ ЖК выдачи ${scope.zhks}`);
  } else if (scope?.count && countFromMissed(p.description ?? ''))
    W('count-sync', `description: счёт и цена не разобраны — «${norm(p.description ?? '').slice(0, 70)}»`);
  // цена hero: T07 — от минимума свободных планировки
  const hero = find(p.main, (n) => n.attrs['data-price'] !== undefined && live(n) && !inCard(n));
  if (hero && plan?.min != null && plan.state !== 'soldout' && !priceMatches(priceOfText(textOf(hero)), plan.min))
    S('price-sync', `цена планировки «${textOf(hero)}» ≠ минимум свободных ${plan.min}`, hero);
  /** Лот по пути страницы (published().ctx.lot) */
  const lotAt = (href) => ctx.pubs?.get(internalPath(href, p.path, ctx.site) ?? '')?.ctx?.lot;
  // лот: каждая цена со ссылкой на лот — по lotView; на T08 — и hero, и бар (nav.mobile-bar вне <main>)
  if (d.lotPrice) {
    const own = (p.t === 'T08' || p.t === 'T08t') && pub?.ctx?.lot ? String(pub.ctx.lot) : null;
    // шапка лота: секция hero (без секции — сам узел hero) и бар
    const heroBox = own && hero ? (closest(hero, (x) => x.tag === 'section') ?? hero) : null;
    const lotOf = (n) => {
      const dl = closest(n, (x) => x.attrs['data-lot'] !== undefined)?.attrs['data-lot'];
      if (dl) return { id: dl, head: false };
      const row = closest(n, (x) => x.tag === 'tr');
      for (const a of row ? findAll(row, (x) => x.tag === 'a' && !!x.attrs.href) : []) {
        const id = lotAt(a.attrs.href);
        if (id) return { id: String(id), head: false };
      }
      // карточка без data-lot (ревью r3·10.11): лот — по её единственной ссылке на страницу лота
      const card = closest(n, (x) => x.tag === 'article' || x.tag === 'li' || /(?:^|[\s_-])card(?:\s|$)/.test(x.attrs.class ?? ''));
      const ids = new Set(
        card
          ? findAll(card, (x) => x.tag === 'a' && !!x.attrs.href)
              .map((a) => lotAt(a.attrs.href))
              .filter(Boolean)
          : [],
      );
      if (ids.size === 1) return { id: String([...ids][0]), head: false };
      if (own && (closest(n, isBar) || (heroBox && closest(n, (x) => x === heroBox)))) return { id: own, head: true };
      return null;
    };
    const firsts = new Set();
    for (const n of findAll(p.body, (x) => x.attrs['data-price'] !== undefined && live(x) && !closest(x, (y) => hasClass(y, 'zhk-card')))) {
      const ref = lotOf(n);
      const v = ref ? d.lotPrice(ref.id) : null;
      if (!ref || !v) continue;
      const t = textOf(n);
      const where = ref.head ? (closest(n, isBar) ? 'бар' : 'hero') : `лот ${ref.id}`;
      if (isPpm(t)) {
        if (v.ppm != null && !ppmMatches(ppmOfText(t), v.ppm)) S('price-sync', `${where}: «${norm(t)}» ≠ ppm ${v.ppm}`, n);
        continue;
      }
      const old = !!closest(n, (x) => x.tag === 'del' || x.tag === 's') || /(?:^|[_-])old\b/.test(n.attrs.class ?? '');
      const got = priceOfText(t);
      // первая цена бара и hero — сама цена лота; прочие в шапке лота — цена, старая или опция отделки (20 §20.4)
      const allowed = old ? [v.old] : ref.head && firsts.has(where) ? [v.price, v.old, ...(v.upgrades ?? [])] : [v.price];
      if (!old) firsts.add(where);
      if (!allowed.some((x) => x != null && priceMatches(got, x)))
        S('price-sync', `${where}: «${norm(t)}» ≠ ${old ? `priceOld ${v.old}` : `price ${v.price}`} (lotView)`, n);
    }
    // факты лота в description и title T08 — по lotView (ревью r3·10.11): №, площадь, этаж из, корпус, участок, цена
    const v = own ? d.lotPrice(own) : null;
    if (v)
      for (const [where, text] of [
        ['description', p.description ?? ''],
        ['title', p.title ?? ''],
      ])
        for (const msg of lotFactIssues(text, v)) E('price-sync', `${where}: ${msg} (lotView)`);
  }
  // ZhkCard на любой странице: сводка ЖК (sale, built); presale — квартиры и ТХ очередей и цена со старта (zhkView)
  for (const card of findAll(p.main, (n) => hasClass(n, 'zhk-card') && live(n))) {
    const slug = findAll(card, (n) => n.tag === 'a')
      .map((a) => /^\/zhk\/([^/]+)\/$/.exec(internalPath(a.attrs.href ?? '', p.path, ctx.site) ?? '')?.[1])
      .find(Boolean);
    const zs = slug ? (d.statsFor('T03', { zhk: slug }) ?? d.presaleOf?.(slug) ?? null) : null;
    if (!zs?.count) continue;
    const what = `ZhkCard ${slug}`;
    const price = find(card, (n) => n.attrs['data-price'] !== undefined);
    if (price && zs.min != null) priceSync(price, zs.min, what, card);
    const cnt = find(card, (n) => n.attrs['data-count'] !== undefined);
    if (cnt) countSync(cnt, zs, what, card);
  }
  // сводка портфеля T01, T02: [data-count] hero (секция с H1) и [data-count] с очередями всех ЖК в продаже — все лоты
  // («627 в продаже: 625 квартир и 2 таунхауса»); на T02 она обязательна (20 §20.6); у фасета T16 те же очереди, но
  // счётчик — его выдача (сверяется выше по statsFor)
  const total = (p.t === 'T01' || p.t === 'T02') && d.saleQueues?.length ? d.statsFor('T15', {}) : null;
  if (total?.count) {
    const h1 = find(p.main, (x) => x.tag === 'h1' && live(x));
    const heroSec = h1 ? closest(h1, (x) => x.tag === 'section' || x.tag === 'header') : null;
    const counter = (x) => x.attrs['data-count'] !== undefined && live(x) && !inCard(x);
    const inHero = heroSec ? findAll(heroSec, counter) : [];
    const all = findAll(p.main, (x) => counter(x) && d.saleQueues.every((q) => listAttr(x, 'data-queue').includes(q)));
    if (p.t === 'T02' && !inHero.length) S('count-sync', 'сводка портфеля «{n} квартир в продаже» в hero не найдена (20 §20.6)', null);
    for (const n of new Set([...inHero, ...all])) countSync(n, total, 'сводка портфеля', n);
  }
  // «Сравнение ЖК» (T02 — cat-table--zhk; T15, T16 — и строка таблицы со ссылкой на ЖК и [data-price], без класса — ревью
  // r3·10.11): квартиры и «от X» выдачи страницы в этом ЖК; на T16 блок обязателен (20 §20.8.1 блок 6) — хоть одна строка
  const facet = p.t === 'T16' ? (pub?.ctx?.facet ?? p.params.facet ?? 'taunhausy') : null;
  if (d.zhkFacetStats && (p.t === 'T02' || p.t === 'T15' || p.t === 'T16')) {
    const zhkOf = (tr) =>
      findAll(tr, (x) => x.tag === 'a' && !!x.attrs.href)
        .map((a) => internalPath(a.attrs.href, p.path, ctx.site) ?? '')
        .map((ip) => (ZHK_LEVEL.has(ctx.pubs?.get(ip)?.t ?? templateOfPath(ip) ?? '') ? ip.split('/')[2] : null))
        .find(Boolean);
    // строка лота (ссылка на лот, data-lot) со ссылкой на ЖК — не «Сравнение ЖК»
    const lotRow = (tr) =>
      !!closest(tr, (x) => x.attrs['data-lot'] !== undefined) ||
      !!find(tr, (x) => x.attrs['data-lot'] !== undefined || (x.tag === 'a' && !!x.attrs.href && !!lotAt(x.attrs.href)));
    const isRow = (tr) =>
      !!closest(tr, (y) => hasClass(y, 'cat-table--zhk')) ||
      (p.t !== 'T02' && !lotRow(tr) && !!zhkOf(tr) && !!find(tr, (x) => x.attrs['data-price'] !== undefined));
    let seen = 0;
    for (const tr of findAll(p.main, (x) => x.tag === 'tr' && live(x) && isRow(x))) {
      const slug = zhkOf(tr);
      const zs = slug ? d.zhkFacetStats(slug, facet) : null;
      if (!zs?.count) continue;
      seen++;
      const what = `«Сравнение ЖК» ${slug}`;
      const cells = findAll(tr, (x) => x.tag === 'td');
      const cnt = cells.find((x) => hasClass(x, 'cat-zk__n')) ?? cells.find((x) => /^\d[\d ]*$/.test(norm(textOf(x))));
      if (cnt) countSync(cnt, zs, what, tr, 'квартир');
      else S('count-sync', `${what}: нет ячейки с числом квартир`, tr);
      const price = cells.find((x) => x.attrs['data-price'] !== undefined);
      if (price) priceSync(price, zs.min, what, tr);
      else S('price-sync', `${what}: нет ячейки [data-price] «от X»`, tr);
    }
    if (p.t === 'T16' && !seen)
      S('count-sync', '«Сравнение ЖК» не распознано: нет строки ЖК со ссылкой, числом квартир и [data-price] (20 §20.8.1 блок 6)', null);
  }
  // PlanCard где угодно: «от X» и «{freeCount} свободно» — planView (у sale)
  if (d.planStats)
    for (const card of findAll(p.main, (n) => hasClass(n, 'plan-card') && live(n))) {
      const href = find(card, (n) => n.tag === 'a')?.attrs.href ?? '';
      const id = ctx.pubs?.get(href)?.ctx?.plan;
      const ps = id ? d.planStats(String(id)) : null;
      if (!ps || ps.state !== 'sale') continue;
      const price = find(card, (n) => n.attrs['data-price'] !== undefined);
      if (price && !priceMatches(priceOfText(textOf(price)), ps.min))
        S('price-sync', `PlanCard ${id}: «${textOf(price)}» ≠ минимум свободных ${ps.min}`, card);
      const free = new RegExp(`${NUM} свободн\\p{L}*`, 'u').exec(norm(textOf(card)));
      if (!free || num(free[1]) !== ps.count) S('count-sync', `PlanCard ${id}: «${free?.[0] ?? '—'}» ≠ freeCount ${ps.count}`, card);
    }

  /** Цена блока: текст «от X» и числовой data-price — минимум */
  function priceSync(n, min, what, node) {
    if (!priceMatches(priceOfText(textOf(n)), min)) S('price-sync', `${what}: «${norm(textOf(n))}» ≠ минимум свободных ${min}`, node);
    if (/^\d+$/.test(n.attrs['data-price'] ?? '') && Number(n.attrs['data-price']) !== min)
      S('price-sync', `${what}: data-price=${n.attrs['data-price']} ≠ минимум свободных ${min}`, node);
  }
  /**
   * Счётчик блока: число строки (countOf; не разобрано — △), пара «N квартир и M таунхаусов» — по видам, числовой
   * data-count
   */
  function countSync(n, want, what, node, noun = 'счётчик') {
    const t = norm(textOf(n));
    const got = countOf(t);
    if (got === undefined) W('count-sync', `${what}: ${noun} «${t}» не разобран`);
    else if (got !== want.count) S('count-sync', `${what}: ${noun} «${t}» ≠ в продаже ${want.count}`, node);
    const pair = pairOf(t);
    if (pair && want.flats !== undefined && (pair.flats !== want.flats || pair.th !== want.th))
      S('count-sync', `${what}: «${pair.text}» ≠ ${want.flats} квартир и ${want.th} таунхаусов`, node);
    else if (pair && want.flats === undefined && pair.flats + pair.th !== want.count)
      S('count-sync', `${what}: «${pair.text}» ≠ в продаже ${want.count}`, node);
    if (/^\d+$/.test(n.attrs['data-count'] ?? '') && Number(n.attrs['data-count']) !== want.count)
      S('count-sync', `${what}: data-count=${n.attrs['data-count']} ≠ в продаже ${want.count}`, node);
  }
}

/** Шаблоны уровня ЖК: строка «Сравнения ЖК» ссылается на ЖК (T03), его выдачу (T04) или тип в нём (T05, T05t) */
const ZHK_LEVEL = new Set(['T03', 'T04', 'T05', 'T05t']);
/**
 * Факты лота в тексте меты T08 (seo.ts t08): «№ N», «S м²», «F-й этаж из M», «корпус K» / «корп. K» / «блок K», «участок X
 * сот.», «X млн ₽» — каждый найденный ≠ lotView — сообщение; суммы «… ₽» — цена или старая
 * @param {string} s
 * @param {LotFacts} v
 * @returns {string[]}
 */
export function lotFactIssues(s, v) {
  const t = norm(s);
  const out = [];
  const dec = (x) => Number(x.replace(',', '.'));
  const no = /№ (\d+)/u.exec(t);
  if (no && v.number != null && no[1] !== String(v.number)) out.push(`«№ ${no[1]}» ≠ № ${v.number}`);
  const area = /(?<![\d,])(\d+(?:,\d+)?) м²/u.exec(t);
  if (area && v.area != null && Math.abs(dec(area[1]) - v.area) > 0.051) out.push(`«${area[0]}» ≠ площадь ${v.area}`);
  const floor = /(?<!\d)(\d+)-й этаж(?: из (\d+))?/u.exec(t);
  if (floor && v.floor != null && Number(floor[1]) !== v.floor) out.push(`«${floor[1]}-й этаж» ≠ этаж ${v.floor}`);
  if (floor?.[2] && v.floors != null && Number(floor[2]) !== v.floors) out.push(`«этаж из ${floor[2]}» ≠ этажей ${v.floors}`);
  const k = /(?:корпус|корп\.|блок) (\d+)/u.exec(t);
  if (k && v.korpus != null && Number(k[1]) !== v.korpus) out.push(`«${k[0]}» ≠ корпус ${v.korpus}`);
  const plot = /участок (\d+(?:,\d+)?) сот/u.exec(t);
  if (plot && v.plot != null && Math.abs(dec(plot[1]) - Math.round(v.plot / 10) / 10) > 1e-9)
    out.push(`«участок ${plot[1]} сот.» ≠ ${Math.round(v.plot / 10) / 10}`);
  const ok = (x) => x === v.price || x === v.old;
  for (const m of t.matchAll(/(?<![\d,])(\d+(?:,\d+)?) млн ₽/gu)) {
    const mln = dec(m[1]);
    const near = (x) => x != null && (Math.abs(mln - Math.round(x / 1e5) / 10) < 1e-9 || Math.abs(mln - Math.ceil(x / 1e5) / 10) < 1e-9);
    if (!near(v.price) && !near(v.old)) out.push(`«${m[0]}» ≠ price ${v.price}`);
  }
  for (const x of rubsOf(t)) if (!ok(x)) out.push(`«${x} ₽» ≠ price ${v.price}`);
  return out;
}

// ═════════ правила сайта ═════════

/** Действующие заголовки hosting() для пути (Firebase: применяются все совпавшие правила по порядку) */
export function headersFor(conf, path) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const h of conf.headers) {
    const hit = h.source ? picomatch(h.source, { dot: true })(path) : new RegExp(h.regex).test(path);
    if (hit) for (const { key, value } of h.headers) out[key.toLowerCase()] = value;
  }
  return out;
}

/** robots.txt → группы {agents, lines} + Sitemap */
export function parseRobots(txt) {
  const groups = [];
  const sitemaps = [];
  let g = null;
  let lastAgent = false;
  for (const raw of txt.split('\n')) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!m) continue;
    const [, k, v] = m;
    if (/^user-agent$/i.test(k)) {
      if (!lastAgent || !g) groups.push((g = { agents: [], lines: [] }));
      g.agents.push(v);
      lastAgent = true;
      continue;
    }
    lastAgent = false;
    if (/^sitemap$/i.test(k)) sitemaps.push(v);
    else if (g) g.lines.push(`${k}: ${v}`.trim());
  }
  return { groups, sitemaps };
}

/** Размер JPEG/PNG по заголовку */
export function imageSize(buf) {
  if (buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), type: 'png' };
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) return null;
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
        return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7), type: 'jpeg' };
      i += 2 + len;
    }
  }
  return null;
}

/** <img src/srcset> и <source srcset> страницы — пути без хоста */
export function imgUrls(p, site) {
  const out = new Set();
  for (const n of findAll(p.body, (x) => x.tag === 'img' || x.tag === 'source')) {
    for (const v of [n.attrs.src, ...(n.attrs.srcset ?? '').split(',').map((c) => c.trim().split(/\s+/)[0])])
      if (v) out.add(internalPath(v, p.path, site) ?? v);
  }
  return out;
}

export function checkSite(site, ctx, r) {
  const { files, pages, byPath } = site;
  const fileSet = new Set(files);
  const conf = ctx.hosting ?? hosting({ mode: ctx.mode === 'prod' ? 'prod' : ctx.mode, local: true }); // ctx.hosting — тесты
  const redirFrom = new Map(ctx.lifecycle.redirects.map((x) => [x.from, x]));
  const below = new Set(ctx.lifecycle.below.map((x) => x.path));
  const pendPath = (path) => pendingAt(ctx, path);

  // [route-contract]: страницы и файлы dist ⊆ ROUTES/FILES, страницы ⊆ published(), published() ⊆ dist
  for (const p of pages) {
    if (!p.t) {
      const p1 = match(p.path, { withP1: true });
      r.add('route-contract', p.path, p1 ? 'P1-маршрут в MVP (§4.2)' : 'страница вне ROUTES');
    } else if (ctx.pubs && p.t !== 'T29e' && !ctx.pubs.has(p.path))
      r.add('route-contract', p.path, 'страница вне published()', pendPath(p.path));
  }
  const fileRules = FILES.map((f) => ({ f, is: picomatch(f.p, { dot: true }) }));
  for (const f of files) {
    if (f.endsWith('.html')) continue;
    const path = `/${f}`;
    const rule = fileRules.find((x) => x.is(path));
    if (!rule) r.add('route-contract', path, 'файл вне FILES (routes.ts, D92)');
    else if (rule.f.modes && !rule.f.modes.includes(ctx.mode)) r.add('mode', path, `файл только для ${rule.f.modes.join('/')}`);
  }
  if (ctx.pubs) {
    // pending — по странице (D112): сданные страницы без dist — ошибки, несданные — предупреждение на шаблон
    const missing = new Map();
    for (const [path, pub] of ctx.pubs) {
      if (byPath.has(path)) continue;
      const pend = pendingOf(ctx, pub.t, path);
      if (!pend) r.add('route-contract', path, 'в published(), нет в dist');
      else missing.set(pub.t, [...(missing.get(pub.t) ?? []), path]);
    }
    for (const [t, list] of missing)
      r.add(
        'route-contract',
        t,
        `${list.length} из published() нет в dist (${list.slice(0, 2).join(' ')}${list.length > 2 ? ' …' : ''})`,
        `шаблон ${t} не сдан`,
      );
    // меню, футер, #menu — только published()
    for (const p of pages)
      for (const a of p.anchors) {
        if (!['header', 'nav', 'footer', 'menu', 'bar'].includes(a.area)) continue;
        const ip = internalPath(a.href, p.path, ctx.site);
        if (!ip || /\.[a-z0-9]+$/i.test(ip) || ctx.pubs.has(ip)) continue;
        r.add('route-contract', p.path, `ссылка ${a.area} на неопубликованное ${ip}`, pendPath(p.path));
      }
  }

  // [redirect-chain]: 301 одним шагом на опубликованное; below — 200
  for (const x of ctx.lifecycle.redirects) {
    const mask = /[*@(]/.test(x.from);
    if (redirFrom.has(x.to)) r.add('redirect-chain', x.from, `цепочка: ${x.to} сам перенаправлен`);
    if (ctx.pubs && !ctx.pubs.has(x.to)) r.add('redirect-chain', x.from, `цель ${x.to} не опубликована`);
    if (!mask && (byPath.has(x.from) || ctx.pubs?.has(x.from))) r.add('redirect-chain', x.from, 'источник 301 всё ещё страница');
    if (mask) for (const p of pages) if (picomatch(x.from)(p.path)) r.add('redirect-chain', p.path, `страница под маской 301 ${x.from}`);
  }
  for (const b of below) if (ctx.pubs && !ctx.pubs.has(b)) r.add('redirect-chain', b, 'below не опубликована (до 301 — 200)');

  // [canonical-target]
  for (const p of pages) {
    if (!p.canonical || p.canonical === ctx.site + p.path || !p.canonical.startsWith(ctx.site)) continue;
    const target = new URL(p.canonical).pathname;
    const tp = byPath.get(target);
    const pend = pendPath(p.path) ?? pendPath(target);
    if (!tp) r.add('canonical-target', p.path, `цель ${target} нет в dist`, pend);
    else {
      if (tp.canonical !== ctx.site + target) r.add('canonical-target', p.path, `цель ${target} не self-canonical`, pend);
      if (tp.ix !== 'i') r.add('canonical-target', p.path, `цель ${target} не индексируемая (${tp.ix})`, pend);
    }
    if (redirFrom.has(target)) r.add('canonical-target', p.path, `цель ${target} — источник 301`, pend);
  }

  // [og]: файлы
  const used = new Set();
  for (const p of pages) {
    const name = /\/og\/([a-z0-9-]+)\.jpg$/.exec(p.meta('og:image') ?? '')?.[1];
    if (name) used.add(name);
  }
  const names = new Set(ogNames(ctx.zhkSlugs));
  for (const name of used) {
    if (ctx.zhkSlugs.length && !names.has(name)) r.add('og', `/og/${name}.jpg`, 'не из 10 файлов D62');
    const f = `og/${name}.jpg`;
    if (!fileSet.has(f)) {
      r.add('og', `/${f}`, 'нет в dist', notReady(ctx, 'og'));
      continue;
    }
    const buf = readFileSync(join(ctx.dist, f));
    const sz = imageSize(buf);
    if (sz?.type !== 'jpeg' || sz.w !== 1200 || sz.h !== 630)
      r.add('og', `/${f}`, `${sz ? `${sz.type} ${sz.w}×${sz.h}` : 'не JPEG'} ≠ JPEG 1200×630`);
    if (buf.length > OG_MAX) r.add('og', `/${f}`, `${(buf.length / 1024).toFixed(0)} КБ > 120`);
  }

  // [favicon]
  const icons = new Set();
  for (const p of pages)
    for (const rel of ['icon', 'apple-touch-icon', 'manifest'])
      for (const l of p.links(rel)) {
        const ip = internalPath(l.attrs.href, p.path, ctx.site);
        if (ip) icons.add(ip);
      }
  for (const ip of icons) if (!fileSet.has(ip.slice(1))) r.add('favicon', ip, 'иконка из <link> нет в dist');
  for (const f of FAVICONS) if (!fileSet.has(f)) r.add('favicon', `/${f}`, 'нет в dist (30 §30.16.2)', notReady(ctx, 'favicon'));

  // [asset-noindex]: X-Robots-Tag по FILES и режиму; на HTML — никогда
  for (const f of files) {
    const path = f.endsWith('.html') ? pathOf(f) : `/${f}`;
    const xrt = headersFor(conf, path)['x-robots-tag'];
    if (f.endsWith('.html')) {
      if (xrt) r.add('asset-noindex', path, `X-Robots-Tag «${xrt}» на HTML`);
      continue;
    }
    const rule = fileRules.find((x) => x.is(path));
    if (!rule) continue;
    const want = rule.f.ix === 'a' || (rule.f.ix === 'o' && ctx.mode === 'closed');
    if (want && !/noindex/.test(xrt ?? '')) r.add('asset-noindex', path, 'нет X-Robots-Tag: noindex');
    if (!want && xrt) r.add('asset-noindex', path, `лишний X-Robots-Tag «${xrt}»`);
  }

  // [robots] [clean-param-sync]
  if (!fileSet.has('robots.txt')) r.add('robots', '/robots.txt', 'нет в dist', notReady(ctx, 'robots'));
  else checkRobots(readFileSync(join(ctx.dist, 'robots.txt'), 'utf8'), ctx, r);
  // [llms]
  if (ctx.mode === 'closed') {
    if (fileSet.has('llms.txt')) r.add('mode', '/llms.txt', 'в closed не публикуется');
  } else if (!fileSet.has('llms.txt')) r.add('llms', '/llms.txt', 'нет в dist', notReady(ctx, 'llms'));
  else checkLlms(readFileSync(join(ctx.dist, 'llms.txt'), 'utf8'), site, ctx, r);
  // [sitemap] [lastmod] [imgloc]
  checkSitemap(site, ctx, r);

  // [jsonld-id]
  const defined = new Map(); // @id → путь страницы с полным узлом
  // заглушка чужого узла (06 §5): только @id, @type, url, name — и url ведёт на другую страницу
  const isStub = (n, path) =>
    Object.keys(n).every((k) => ['@id', '@type', 'url', 'name'].includes(k)) && internalPath(String(n.url ?? ''), path, ctx.site) !== path;
  for (const p of pages) for (const n of p.ld) if (n['@id'] && !isStub(n, p.path)) defined.set(n['@id'], p.path);
  for (const p of pages) {
    const top = new Set(p.ld.map((n) => n['@id']).filter(Boolean));
    const pend = pendPath(p.path);
    walkJson(p.ld, (o) => {
      const id = o['@id'];
      if (typeof id !== 'string') return;
      if (!id.startsWith(`${ctx.site}/`) || !id.includes('#')) r.add('jsonld-id', p.path, `@id не «${ctx.site}/…#…»: ${id}`, pend);
      if (Object.keys(o).length === 1 && !top.has(id)) r.add('jsonld-id', p.path, `ссылка ${id} без узла в @graph`, pend);
    });
    for (const n of p.ld) {
      if (!n['@id'] || !isStub(n, p.path) || defined.get(n['@id']) === p.path) continue;
      if (!n.url) r.add('jsonld-id', p.path, `заглушка ${n['@id']} без url`, pend);
      const target = n.url ? internalPath(n.url, p.path, ctx.site) : null;
      const tp = target ? byPath.get(target) : null;
      if (!tp)
        r.add(
          'jsonld-id',
          p.path,
          `заглушка ${n['@id']}: страницы ${target ?? n.url} нет в dist`,
          pend ?? (target ? pendPath(target) : null),
        );
      else if (!tp.ld.some((x) => x['@id'] === n['@id'] && !isStub(x, tp.path)))
        r.add('jsonld-id', p.path, `заглушка ${n['@id']}: на ${target} нет полного узла`, pend ?? pendPath(target));
    }
  }

  // [dup] среди i и c; [question] по сайту
  const ic = pages.filter((p) => p.ix === 'i' || p.ix === 'c');
  for (const [what, get] of [
    ['title', (p) => low(p.title)],
    ['description', (p) => low(p.description ?? '')],
    ['H1', (p) => low(p.h1)],
  ]) {
    const by = new Map();
    for (const p of ic) {
      const k = get(p);
      if (k) by.set(k, [...(by.get(k) ?? []), p]);
    }
    for (const [k, list] of by)
      if (list.length > 1) {
        const pend = list.map((p) => pendingOf(ctx, p.t, p.path)).find(Boolean) ?? null;
        r.add(
          'dup',
          list
            .slice(0, 3)
            .map((p) => p.path)
            .join(' ') + (list.length > 3 ? ` и ещё ${list.length - 3}` : ''),
          `одинаковый ${what}: «${k.slice(0, 80)}»`,
          pend,
        );
      }
  }
  const qs = new Map();
  for (const p of pages)
    walkJson(p.ld, (o) => {
      if (!typesOf(o).includes('FAQPage')) return;
      for (const q of [].concat(o.mainEntity ?? [])) {
        const k = low(q?.name ?? '');
        if (k) qs.set(k, [...(qs.get(k) ?? []), p.path]);
      }
    });
  for (const [k, list] of qs)
    if (list.length > 1) r.add('question', [...new Set(list)].join(' '), `Question.name ${list.length} раза: «${k}»`);

  // [facet-min]: посадочные dist = landings.json; пороги D94 — заново по данным
  const rows = new Map(ctx.landings.map((x) => [x.path, x]));
  for (const p of pages)
    if (['T05', 'T05t', 'T16'].includes(p.t ?? '') && !rows.has(p.path)) r.add('facet-min', p.path, 'посадочной нет в landings.json');
  for (const row of ctx.landings) {
    if (ctx.pubs && !ctx.pubs.has(row.path)) r.add('facet-min', row.path, 'строка landings.json не в published()');
    const s = ctx.data?.facetStats(row) ?? row;
    const bad = [];
    if (row.t === 'T16') {
      if (s.count < 5) bad.push(`лотов ${s.count} < 5`);
      if (s.share > 0.8) bad.push(`доля ${s.share.toFixed(3)} > 0,8`);
      if ((s.zhkShare ?? 0) > 0.8) bad.push(`доля одного ЖК ${s.zhkShare.toFixed(3)} > 0,8`);
      if (s.zhks !== undefined && s.zhks < 2) bad.push(`ЖК ${s.zhks} < 2`);
      if (/^(gotovye|sdacha-)/.test(row.facet) && (s.count < 10 || (s.buildings !== undefined && s.buildings < 2)))
        bad.push(`gotovye/sdacha: лотов ${s.count} (≥ 10), корпусов ${s.buildings ?? '?'} (≥ 2)`);
    } else {
      if (s.count < 3) bad.push(`лотов ${s.count} < 3`);
      if ((s.parentShare ?? 0) > 0.8) bad.push(`доля от T04 ${s.parentShare.toFixed(3)} > 0,8`);
    }
    if (ctx.data && s.count !== row.count) bad.push(`в landings.json ${row.count}, по данным ${s.count}`);
    for (const b of bad) r.add('facet-min', row.path, b);
  }
}

export function checkRobots(txt, ctx, r) {
  const { groups, sitemaps } = parseRobots(txt);
  const star = groups.find((g) => g.agents.includes('*'));
  const ai = groups.filter((g) => !g.agents.includes('*'));
  if (!star) r.add('robots', '/robots.txt', 'нет группы User-agent: *');
  else {
    const dis = star.lines.filter((l) => /^disallow:/i.test(l));
    if (dis.length !== 1 || dis[0].replace(/^disallow:\s*/i, '') !== '')
      r.add('robots', '/robots.txt', `у * должно быть одно пустое «Disallow:», есть: ${dis.join(' · ') || '—'}`);
    if (star.lines.some((l) => /^allow:/i.test(l) || /^crawl-delay/i.test(l))) r.add('robots', '/robots.txt', 'лишние правила у *');
  }
  if (ctx.mode === 'closed') {
    const agents = new Set(ai.flatMap((g) => g.agents));
    const miss = AI_BOTS.filter((b) => !agents.has(b));
    if (miss.length) r.add('robots', '/robots.txt', `closed: нет ИИ-ботов ${miss.join(', ')}`);
    for (const g of ai)
      if (!g.lines.includes('Disallow: /')) r.add('robots', '/robots.txt', `closed: ${g.agents.join(', ')} без «Disallow: /»`);
    if (sitemaps.length) r.add('mode', '/robots.txt', 'Sitemap в closed');
  } else {
    if (ai.length) r.add('mode', '/robots.txt', `ИИ-группа вне closed: ${ai.flatMap((g) => g.agents).join(', ')}`);
    const want = `${ctx.site}/sitemap.xml`;
    if (sitemaps.length !== 1 || sitemaps[0] !== want) r.add('robots', '/robots.txt', `Sitemap: ${sitemaps.join(', ') || '—'} ≠ ${want}`);
  }
  const cp = (star?.lines ?? []).filter((l) => /^clean-param:/i.test(l));
  const want = cleanParam();
  if (JSON.stringify(cp) !== JSON.stringify(want))
    r.add('clean-param-sync', '/robots.txt', `Clean-param ≠ cleanParam(): ${cp.length} строк`);
  const keys = new Set(
    cp.flatMap((l) =>
      l
        .replace(/^clean-param:\s*/i, '')
        .split(/\s+/)[0]
        .split('&'),
    ),
  );
  const all = [...QUERY_KEYS, ...AD_KEYS];
  const lost = all.filter((k) => !keys.has(k));
  const extra = [...keys].filter((k) => !all.includes(k));
  if (lost.length || extra.length)
    r.add(
      'clean-param-sync',
      '/robots.txt',
      `ключи ≠ QUERY_KEYS ∪ AD_KEYS: нет ${lost.join(',') || '—'}, лишние ${extra.join(',') || '—'}`,
    );
  for (const l of cp) if (l.length > 500) r.add('clean-param-sync', '/robots.txt', `строка ${l.length} > 500 знаков`);
}

export function checkLlms(txt, site, ctx, r) {
  const at = '/llms.txt';
  // D140: ≤ 8 КБ (байты UTF-8) — строки ЖК с feedDescription() и разделы T16, T18 обязательны (50 §50.11)
  if (Buffer.byteLength(txt) > 8192) r.add('llms', at, `${(Buffer.byteLength(txt) / 1024).toFixed(1)} КБ > 8`);
  if (!txt.startsWith('# Окоём\n')) r.add('llms', at, 'первая строка ≠ «# Окоём»');
  if (ctx.demo && !txt.includes('> Демо-проект: компания, ЖК и цены вымышлены.'))
    r.add('llms', at, 'нет «> Демо-проект: компания, ЖК и цены вымышлены.»');
  for (const h of ['## Жилые комплексы', '## Квартиры', '## Покупка', '## Компания'])
    if (!txt.split('\n').includes(h)) r.add('llms', at, `нет раздела «${h}»`);
  for (const m of txt.matchAll(/\]\(([^)\s]+)\)/g)) {
    const path = internalPath(m[1], '/', ctx.site);
    if (!m[1].startsWith(`${ctx.site}/`) || !path) r.add('llms', at, `ссылка не на ${ctx.site}: ${m[1]}`);
    else if (ctx.pubs && (!ctx.pubs.has(path) || ctx.pubs.get(path).ix !== 'i'))
      r.add('llms', at, `ссылка на неопубликованное или не i: ${path}`);
    else if (!site.byPath.has(path)) r.add('llms', at, `ссылка на ${path}: нет в dist`, pendingAt(ctx, path));
  }
  for (const line of txt.split('\n')) {
    const [hit] = adHits(line);
    if (hit) r.add('ad-meta', at, `условия кредита «${hit.m}» (AD_RE): «${line.slice(0, 80)}»`);
  }
  if (ctx.data) {
    const zhkLines = txt.split('\n').filter((l) => /^- \[ЖК «/.test(l));
    for (const z of ctx.data.zhks) {
      const line = zhkLines.find((l) => l.includes(`/zhk/${z.slug}/`));
      if (!line) r.add('llms', at, `нет строки ЖК ${z.slug}`);
      else {
        if (!line.endsWith(ctx.data.idx.feedDescription(z.id, { demo: ctx.demo }, ctx.data.cat)))
          r.add('llms', at, `строка ${z.slug} не кончается feedDescription() (D92)`);
        // «одна правда» (SPEC §6.4): «N в продаже от X» — сводка ЖК, «Цена на …» — asOf
        const zs = ctx.data.statsFor?.('T03', { zhk: z.slug });
        const cf = countFrom(line);
        if (zs?.count && !cf) r.add('count-sync', at, `строка ${z.slug}: нет «{count} … от {min} млн ₽» (50 §50.11)`);
        if (zs?.count && cf) {
          if (!priceMatches(cf.price, zs.min))
            r.add('price-sync', at, `строка ${z.slug}: «от ${cf.mln} млн ₽» ≠ минимум свободных ${zs.min}`);
          if (cf.count !== zs.count) r.add('count-sync', at, `строка ${z.slug}: ${cf.count} ≠ в продаже ${zs.count}`);
        }
        if (ctx.data.asOfText)
          for (const x of otherDates(line, ctx.data.asOfText))
            r.add('price-sync', at, `строка ${z.slug}: «на ${x}» ≠ asOf «${ctx.data.asOfText}»`);
      }
    }
  }
}

export function checkSitemap(site, ctx, r) {
  const { files, byPath } = site;
  const others = files.filter((f) => /^sitemap.*\.xml$/.test(f) && f !== 'sitemap.xml');
  if (others.length) r.add('sitemap', '/', `лишние sitemap (D60 — один): ${others.join(', ')}`);
  const has = files.includes('sitemap.xml');
  if (ctx.mode === 'closed') {
    if (has) r.add('mode', '/sitemap.xml', 'в closed не публикуется');
    return;
  }
  if (!has) return r.add('sitemap', '/sitemap.xml', 'нет в dist', notReady(ctx, 'sitemap'));
  const at = '/sitemap.xml';
  const { root, errors } = parseXml(readFileSync(join(ctx.dist, 'sitemap.xml'), 'utf8'));
  for (const e of errors) r.add('sitemap', at, `XML: ${e}`);
  if (!root) return;
  if (root.name !== 'urlset' || root.attrs.xmlns !== 'http://www.sitemaps.org/schemas/sitemap/0.9')
    r.add('sitemap', at, 'корень ≠ urlset sitemaps.org 0.9');
  const below = new Set(ctx.lifecycle.below.map((x) => x.path));
  const redir = new Set(ctx.lifecycle.redirects.map((x) => x.from));
  const want = ctx.pubs
    ? new Set(
        [...ctx.pubs.values()].filter((p) => p.ix === 'i' && p.t !== 'T21p' && !below.has(p.path) && !redir.has(p.path)).map((p) => p.path),
      )
    : null;
  const seen = new Set();
  for (const u of xkids(root, 'url')) {
    const loc = xtext(xkid(u, 'loc'));
    const path = internalPath(loc, '/', ctx.site);
    if (!loc.startsWith(`${ctx.site}/`) || !path) {
      r.add('sitemap', at, `loc не на ${ctx.site}: ${loc}`);
      continue;
    }
    if (seen.has(path)) r.add('sitemap', path, 'повтор в sitemap');
    seen.add(path);
    if (xkid(u, 'changefreq') || xkid(u, 'priority')) r.add('sitemap', path, 'changefreq/priority запрещены');
    const pend = pendingAt(ctx, path);
    if (want && !want.has(path)) r.add('sitemap', path, 'в sitemap, но не i из published() (лот, n, T21p, below или 301)');
    const p = byPath.get(path);
    if (!p) r.add('sitemap', path, 'в sitemap, нет в dist', pend);
    else {
      if (p.canonical !== ctx.site + path) r.add('sitemap', path, 'не self-canonical');
      if (BOTS.some((b) => /noindex/.test(p.meta(b) ?? ''))) r.add('sitemap', path, 'страница с noindex');
    }
    const lastmod = xtext(xkid(u, 'lastmod'));
    const pub = ctx.pubs?.get(path);
    if (lastmod) {
      if (!/^\d{4}-\d{2}-\d{2}/.test(lastmod)) r.add('lastmod', path, `lastmod «${lastmod}» не ISO`);
      if (lastmod.slice(0, 10) > ctx.epoch) r.add('lastmod', path, `lastmod ${lastmod} позже эпохи ${ctx.epoch}`);
    }
    // своя копия правила D93 по данным (не published() core); без данных (тесты) — published()
    const own = ctx.data?.lastmodOf ? ctx.data.lastmodOf(pub) : pub?.lastmod ? { date: pub.lastmod, src: 'published()' } : null;
    if (lastmod) {
      if (pub && !own) r.add('lastmod', path, `lastmod ${lastmod} без даты источника (D93)`);
      if (own && lastmod.slice(0, 10) !== own.date) r.add('lastmod', path, `lastmod ${lastmod} ≠ ${own.date} по D93 (${own.src})`);
    } else if (own) r.add('lastmod', path, `нет lastmod (по D93 ${own.date}, ${own.src})`);
    const imgs = xkids(u, 'image:image');
    if (imgs.length > 10) r.add('imgloc', path, `<image:image> ${imgs.length} > 10`);
    for (const im of imgs) {
      const loc2 = xtext(xkid(im, 'image:loc'));
      const ip = internalPath(loc2, '/', ctx.site);
      if (!ip) {
        r.add('imgloc', path, `image:loc не на сайте: ${loc2}`);
        continue;
      }
      if (!/\.(jpe?g|png)$/i.test(ip)) r.add('imgloc', path, `image:loc не JPEG/PNG: ${ip}`);
      if (/\.png$/i.test(ip) && !/^\/plans\//.test(ip)) r.add('imgloc', path, `PNG вне /plans/: ${ip}`);
      if (!files.includes(ip.slice(1))) r.add('imgloc', path, `${ip} нет в dist`, pend);
      else if (/\.jpe?g$/i.test(ip) && p && !imgUrls(p, ctx.site).has(ip))
        r.add('imgloc', path, `${ip.split('/').pop()} нет в <img>/<source> страницы`);
    }
  }
  if (want)
    for (const path of want)
      if (!seen.has(path)) r.add('sitemap', path, 'i из published() нет в sitemap', byPath.has(path) ? null : pendingAt(ctx, path));
}

/** Гейт целиком: ctx.dist — сборка */
export function run(ctx, only = []) {
  const r = new Report(only);
  const site = loadSite(ctx.dist);
  for (const p of site.pages) checkPage(p, ctx, r);
  checkSite(site, ctx, r);
  return { pages: site.pages.length, files: site.files.length, errors: r.errors, warnings: r.warnings };
}

// ═════════ CLI ═════════

/** Разбор флагов гейтов: --dist --mode --site --zone --only --json --quiet --profile --write --check */
export function cliArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) out._.push(a);
    else if (a.includes('=')) out[a.slice(2, a.indexOf('='))] = a.slice(a.indexOf('=') + 1);
    else if (argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) out[a.slice(2)] = argv[++i];
    else out[a.slice(2)] = true;
  }
  return out;
}
/**
 * Общие опции гейтов из флагов и env. --root — site/ рабочей копии, чья сборка проверяется: published(), каталог,
 * templates.json, zones.json, манифест берутся оттуда (иначе — своя копия); --demo true|false — site.demo (иначе SITE_DEMO
 * или константа каркаса core)
 */
export function gateOptions(args) {
  const dist = resolve(SITE_DIR, String(args.dist ?? process.env.OUT_DIR ?? 'dist-audit'));
  const mode = String(args.mode ?? process.env.INDEXING_MODE ?? 'open');
  if (!['open', 'closed', 'prod'].includes(mode)) throw new Error(`--mode ${mode}`);
  const root = args.root ? resolve(String(args.root)) : SITE_DIR;
  // --zone с опечаткой превратил бы ✗ в △ (чужая зона — pending): только зоны zones.json, иначе exit 2
  if (args.zone !== undefined) {
    const zones = loadZones(JSON.parse(readFileSync(join(root, 'scripts/zones.json'), 'utf8')));
    if (args.zone === true || !Object.hasOwn(zones, String(args.zone))) {
      console.log(`✗ --zone «${args.zone === true ? '' : args.zone}»: нет в scripts/zones.json (есть: ${Object.keys(zones).join(' ')})`);
      process.exit(2);
    }
  }
  return {
    dist,
    mode,
    root,
    demo: siteDemo(args.demo, root),
    site: String(args.site ?? process.env.PUBLIC_SITE_URL ?? 'https://localhost'),
    zone: args.zone ? String(args.zone) : undefined,
    only: args.only
      ? String(args.only)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [],
  };
}
/** Печать итога гейта: ✗ — ошибки (verify берёт их в отчёт), △ — предупреждения; exit-код */
export function finish(name, res, args, info = '') {
  if (args.json) writeFileSync(resolve(String(args.json)), JSON.stringify({ gate: name, ...res }, null, 2));
  if (!args.quiet) for (const w of res.warnings) console.log(`△ ${w}`);
  for (const e of res.errors) console.log(`✗ ${e}`);
  const tail = `${info}${info ? ' · ' : ''}ошибок ${res.errors.length}, предупреждений ${res.warnings.length}`;
  console.log(res.errors.length ? `${name}: ${tail}` : `✓ ${name}: ${tail}`);
  return res.errors.length ? 1 : 0;
}
export const distMissing = (name, dist) => {
  if (existsSync(join(dist, 'index.html')) || (existsSync(dist) && statSync(dist).isDirectory() && walkDist(dist).length)) return false;
  console.log(`✗ [${name}] нет сборки в ${relative(SITE_DIR, dist) || dist}`);
  return true;
};

/** CLI: без top-level await — иначе динамический import() модулей гейтов (pdf-check, lint-content) ждёт сам себя */
async function main() {
  const args = cliArgs(process.argv.slice(2));
  const o = gateOptions(args);
  onlyGuard('seo-assert', o.only, CODES);
  if (distMissing('seo-assert', o.dist)) return 1;
  const ctx = await loadContext(o);
  const res = run(ctx, o.only);
  return finish('seo-assert', res, args, `${res.pages} страниц, ${o.mode}`);
}

if (import.meta.main) main().then(exitFlushed);
