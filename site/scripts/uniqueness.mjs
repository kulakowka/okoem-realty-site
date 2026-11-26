#!/usr/bin/env node
// Тексты по dist (SPEC §6.4, 50 §50.13, D94; порт uniqueness «Сажени»). usage:
//   node scripts/uniqueness.mjs [--dist dist-audit] [--zone <z>] [--only код] [--json файл]
// Правила:
//  [text]       шинглы по 5 слов, уникальность A против B = 1 − |A ∩ B| / |A|: ЖК (T03) ≥ 0,8; ЖК × тип и T05t ≥ 0,6
//               (группа ЖК и родитель T04); подборки T16 ≥ 0,6 (группа и T15); планировки T07 ≥ 0,4; статьи T23a ≥ 0,8.
//               Шингл с > половины страниц сайта или с ≥ 75 % группы (блоки шаблона) в сравнение не идёт; у T07 шаблон
//               подгруппы ЖК — только шингл, который есть и у T07 другого ЖК. Копия: сырые шинглы (до фильтра) совпали
//               на ≥ 90 % — ✗ при любом числе копий (фильтр шаблона съел бы массовый дубль). Своих шинглов после фильтра
//               < 30 % — △ (текст почти весь из блоков шаблона). Общие блоки компонентов — шаблон при любом размере
//               группы: ответы faq.yaml `details[data-faq-ref]`, `.escrow`, `.way-cards` buy (integration r1). Лоты не проверяются
//  [words]      слова <main> без nav, form, dialog, template, крошек, сетки шахматки и карточек (и `section.offer`) — по
//               таблице 50 §50.13; T07 — ещё без расчёта buy (`.calc-box`, `#raschet`) и `.faq-block` (integration r1);
//               D94 п. 5 (шаблоны из данных) — предупреждение, остальное — ошибка; выше максимума — предупреждение.
//               Рукописные (тело Markdown content, по исходнику: токен данных — одно слово): T03 ≥ 500 —
//               src/content/zhk/{slug}.md, T15 ≥ 150 — src/content/pages/kvartiry/index.md — по файлу для каждой
//               страницы published() (и без страницы в сборке). Текст content страницы — textSource() (T03, T05, T05t, T15, T16):
//               [words] и [text] — △, пока его файла нет или в нём меньше слов, чем нужно, и файл чужой зоны до интеграции
//               (D112, D125); текст есть и полон — ✗. Копия — △ только у несданного шаблона
//  [kw-stuff]   полный H1 — ≤ 2 раз в тексте выдачи (B19: T04, T05, T05t, T15, T16) и ≤ 1 в H2 (D94 п. 6)
//  [facet-text] у каждой строки landings.json (pages ∪ near) есть текст textSource(): landings.{tip} в
//               src/content/zhk/{slug}.md (≥ 80 слов) или src/content/pages/kvartiry/{facet}.md (≥ 150; sdacha-{yyyy} —
//               sdacha.md); файл чужой зоны до интеграции — △, своя зона (content) и интеграция — ✗
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import {
  Report,
  baseContext,
  cliArgs,
  closest,
  distMissing,
  finish,
  gateOptions,
  hasClass,
  loadContext,
  loadSite,
  onlyGuard,
  pendingOf,
  textOf,
  visibleSkip,
  words,
} from './seo-assert.mjs';

export const SHINGLE = 5;
/** Копия: сырая уникальность пары ниже — дубль, а не шаблон (реальные пары сайта — от 0,20) */
export const COPY_MAX = 0.1;
/** Доля своих шинглов после фильтра шаблона: ниже — △ «текст из блоков шаблона» */
export const OWN_MIN = 0.3;
/**
 * Текст content страницы или строки landings (50 §50.13, D94 п. 3) — одна функция для [words], [text] и [facet-text]:
 * T03 — тело zhk/{slug}.md (≥ 500 рукописных), T15 — тело pages/kvartiry/index.md (≥ 150), T05 и T05t — landings.{тип}
 * во frontmatter zhk/{slug}.md (≥ 80; T05t — taunhausy), T16 — тело pages/kvartiry/{фасет}.md (≥ 150; sdacha-YYYY —
 * sdacha.md, /taunhausy/ — taunhausy.md). Фасет — row.facet строки landings, иначе последний сегмент пути
 * @param {{ t: string | null, path: string, facet?: string, zhk?: string }} x
 * @param {(id: string) => string | undefined} [slugOf] — слаг ЖК по id строки landings
 * @returns {{ file: string, key?: string, need: number } | null}
 */
export function textSource(x, slugOf) {
  const seg = x.path.split('/').filter(Boolean);
  const facet = x.facet ?? seg.at(-1) ?? '';
  switch (x.t) {
    case 'T03':
      return { file: `zhk/${seg[1]}.md`, need: 500 };
    case 'T15':
      return { file: 'pages/kvartiry/index.md', need: 150 };
    case 'T16':
      return { file: `pages/kvartiry/${/^sdacha-\d{4}$/.test(facet) ? 'sdacha' : facet}.md`, need: 150 };
    case 'T05':
    case 'T05t':
      return { file: `zhk/${(x.zhk && slugOf?.(x.zhk)) || seg[1]}.md`, key: x.t === 'T05t' ? 'taunhausy' : facet, need: 80 };
    default:
      return null;
  }
}
/** Файл текста content страницы (textSource) или null */
export const textFileOf = (/** @type {{ t: string | null, path: string }} */ p) => textSource(p)?.file ?? null;
/** «zhk/tz.md landings.studii» — где текст, для сообщений */
export const whereOf = (/** @type {{ file: string, key?: string }} */ src) => `${src.file}${src.key ? ` landings.${src.key}` : ''}`;

/**
 * Слова Markdown по исходнику (рукописные 50 §50.13): без комментариев, разметки и ссылок; токен данных — одно слово:
 * `{{d …}}` и `{lots.plans|планировка,планировки,планировок}` с любыми аргументами, кириллица тоже (ревью r3·10.11:
 * без флага u `\w` не брал кириллицу — токен с формами считался 3–5 словами). Буква счёта — вопрос D ядру (inbox core)
 */
export const mdWords = (/** @type {string} */ md) =>
  words(
    md
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/\{\{[^{}\n]*\}\}/gu, ' токен ')
      .replace(/\{[a-z][^{}\n]*\}/giu, ' токен ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\]\([^)]*\)/g, ' '),
  ).length;
/** Frontmatter и тело Markdown: null — файла нет */
function readMd(file) {
  if (!existsSync(file)) return null;
  const src = readFileSync(file, 'utf8');
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(src);
  return { data: m ? (parseYaml(m[1]) ?? {}) : {}, body: m ? m[2] : src };
}
/**
 * Слов в тексте content (textSource) в каталоге dir; null — файла или ключа landings нет
 * @param {{ file: string, key?: string }} src
 * @param {string} dir — src/content рабочей копии
 */
export function textWords(src, dir) {
  const md = readMd(join(dir, src.file));
  if (!md) return null;
  if (!src.key) return mdWords(md.body);
  const txt = md.data?.landings?.[src.key];
  return typeof txt === 'string' ? mdWords(txt) : null;
}
/** Пороги уникальности (06 §3.4) */
export const GROUPS = [
  { name: 'ЖК', ts: ['T03'], min: 0.8 },
  { name: 'ЖК × тип', ts: ['T05', 'T05t'], min: 0.6, by: 'zhk', parent: 'T04' },
  { name: 'подборки', ts: ['T16'], min: 0.6, parent: 'T15' },
  { name: 'планировки', ts: ['T07'], min: 0.4, sub: 'zhk' }, // блоки уровня ЖК (presale, шоурум, FAQ ЖК) — шаблон подгруппы
  { name: 'статьи', ts: ['T23a'], min: 0.8 },
];
/** [words]: [min, max?, предупреждение?] (50 §50.13, D94 п. 5) */
export const WORDS = {
  T03: [900, 1500],
  T04: [150],
  T15: [300],
  T05: [250, 500],
  T05t: [250, 500],
  T16: [400, 700],
  T07: [120, 250],
  T22: [250, 600],
  T23a: [1200, 2500],
  T06: [120, undefined, true],
  T09: [80, undefined, true],
  T10: [120, undefined, true],
  T11: [200, undefined, true],
  T12: [200, undefined, true],
  T13: [80, undefined, true],
  T14: [120, undefined, true],
  T19: [100, undefined, true],
  T24: [100, undefined, true],
};
const WORDS_PATH = { '/kak-kupit/eskrou/': [600, 900] };
/** Карточки: `offer` — корень `OfferCard` buy (`section.offer`, ревью complex 25.11: `offer-card` в разметке нет) */
const CARD = /^(?:(?:lot|zhk|plan|offer|news)-card|offer)$/;
/**
 * Общие блоки компонентов — в [text] шаблон при любом размере группы (в [words] остаются): общие ответы `faq.yaml`
 * `details[data-faq-ref]` (B13, D89 п. 5; ревью catalog final 25.11 — в группе из 3 страниц шаблон от копии не отличить,
 * а 3–4 ответа ≈ 170 слов при минимуме 250 делают 0,6 недостижимым), шаги эскроу и способы покупки buy (B07 на T03,
 * ревью complex 25.11) — одинаковы на любой странице, где стоят
 */
const SHARED = new Set(['escrow', 'way-cards']);
export const isShared = (n) =>
  (n.tag === 'details' && n.attrs['data-faq-ref'] !== undefined) || (n.attrs.class ?? '').split(/\s+/).some((c) => SHARED.has(c));
/** [words] T07 (50 §50.13: экспликация, ≥ 3 `Layout.features`) — без блоков соседей: расчёт buy (`#raschet` — вкладка
 * ипотеки, корень `<Raschet>` — `.calc-box` с обеими вкладками в SSR) и FAQ content `.faq-block` (ревью lot r3 spec P2-7,
 * integration r1) */
export const notWordsT07 = (n) => n.attrs.id === 'raschet' || hasClass(n, 'calc-box') || hasClass(n, 'faq-block');
/** Шахматка по контракту lot: сетка `<chess-grid>`, таблица `chess-t`, строка лота списка `chess-list__i` (как карточка);
 * «О корпусе» (chess-about) и hero шахматки — текст (ревью lot r1: префикс `chess*` съедал их, T09 = 0 слов) */
const CHESS = new Set(['chess-t', 'chess-list__i']);
/** Не текст страницы: навигация, формы, диалоги; header и footer статьи (H1, концовка D105) — текст, каркас — вне main */
const NOT_TEXT = new Set(['nav', 'form', 'dialog', 'template', 'aside']);

/**
 * Текст <main> для объёма и уникальности: без навигации, форм, диалогов, крошек, шахматки, карточек; legal — с оговорками
 * (`[data-disclaimer]`): в объём они входят, в уникальность — нет (одинаковы у всех страниц очереди, 70 §70.3.3);
 * shared — с общими блоками компонентов (isShared); skip — ещё узлы вне текста (T07 в [words] — notWordsT07)
 * @param {{ main: any }} p
 * @param {{ details?: boolean, legal?: boolean, shared?: boolean, skip?: (n: any) => boolean }} [o]
 */
export function mainText(p, { details = true, legal = true, shared = true, skip: more } = {}) {
  const skip = (n) =>
    visibleSkip(n) ||
    (!!more && more(n)) ||
    (!shared && isShared(n)) ||
    NOT_TEXT.has(n.tag) ||
    (!details && n.tag === 'details') ||
    (!legal && n.attrs['data-disclaimer'] !== undefined) ||
    n.tag === 'chess-grid' ||
    (n.attrs.class ?? '').split(/\s+/).some((c) => CARD.test(c) || c === 'crumbs' || CHESS.has(c)) ||
    n.attrs['data-lot'] !== undefined;
  return textOf(p.main, skip);
}
export const shingles = (text) => {
  const w = words(text);
  const out = new Set();
  for (let i = 0; i + SHINGLE <= w.length; i++) out.add(w.slice(i, i + SHINGLE).join(' '));
  return out;
};
const uniq = (a, b) => (a.size ? 1 - [...a].filter((x) => b.has(x)).length / a.size : 1);

/** Сколько раз фраза встречается в тексте (по словам, без пересечений) */
export function phraseCount(text, phrase) {
  const t = words(text);
  const ph = words(phrase);
  if (!ph.length) return 0;
  let n = 0;
  for (let i = 0; i + ph.length <= t.length; i++)
    if (ph.every((w, k) => t[i + k] === w)) {
      n++;
      i += ph.length - 1;
    }
  return n;
}

/** Тело Markdown без frontmatter (handwritten 50 §50.13): число слов или null — файла нет */
export function handwrittenWords(file) {
  const md = readMd(file);
  return md ? mdWords(md.body) : null;
}

export function run(ctx, only = [], o = {}) {
  const r = new Report(only);
  const { pages } = loadSite(ctx.dist);
  const idx = pages.filter((p) => p.ix === 'i' && p.t !== 'T29e');
  const pend = (p) => pendingOf(ctx, p.t, p.path);
  /** src/content рабочей копии (CLI: --root); без него (тесты правил dist) тексты content не сверяются */
  const dir = o.contentDir ?? null;
  const slugOf = (id) => ctx.data?.zhks.find((z) => z.id === id)?.slug ?? o.slugOf?.(id);
  const rows = [...ctx.landings, ...(o.near ?? ctx.near ?? [])];
  const rowBy = new Map(rows.map((x) => [x.path, x]));
  /** Текст content страницы: источник и слова (одна функция textSource для [words], [text] и [facet-text]) */
  const textOfPage = (p) => {
    const src = dir ? textSource(rowBy.get(p.path) ?? p, slugOf) : null;
    return src ? { src, n: textWords(src, dir) } : null;
  };
  /**
   * Ждём текст content (D112, D125): файла нет или в нём меньше слов, чем нужно (src.need), а он чужой зоны до интеграции —
   * причина по факту; своя зона (content) и интеграция — null (✗)
   */
  const ownerWait = (src, n) => {
    const owner = ctx.ownerOfFile?.(`src/content/${src.file}`) ?? 'content';
    if (ctx.integrated || owner === ctx.zone) return null;
    return n === null ? `нет текста ${whereOf(src)} — ждёт ${owner}` : `в ${whereOf(src)} ${n} слов < ${src.need} — ждёт ${owner}`;
  };
  /**
   * pending [words] и [text] страницы: шаблон не сдан; или её текст content (textSource) ещё не готов — △ до интеграции.
   * Текст есть и полон — нарушение страницы её зоны: ✗ (ревью r2·10.11 P1-8)
   */
  const textWait = (p) => {
    const t = pend(p) ? null : textOfPage(p);
    return pend(p) ?? (t && (t.n === null || t.n < t.src.need) ? ownerWait(t.src, t.n) : null);
  };

  // [words] [kw-stuff]
  for (const p of idx) {
    const lim = WORDS_PATH[p.path] ?? WORDS[p.t ?? ''];
    if (lim) {
      const n = words(mainText(p, { details: p.t !== 'T03', skip: p.t === 'T07' ? notWordsT07 : undefined })).length;
      const [min, max, soft] = lim;
      if (n < min && soft) r.warn('words', p.path, `слов ${n} < ${min} (D94 п. 5)`);
      else if (n < min) r.add('words', p.path, `слов ${n} < ${min}`, textWait(p));
      if (max && n > max) r.warn('words', p.path, `слов ${n} > ${max}`);
    }
    if (['T04', 'T05', 'T05t', 'T15', 'T16'].includes(p.t ?? '') && p.h1) {
      const body = textOf(
        p.main,
        (n) => visibleSkip(n) || n.tag === 'h1' || n.tag === 'h2' || !!closest(n, (x) => hasClass(x, 'lot-card')),
      );
      const inText = phraseCount(body, p.h1);
      const inH2 = p.h2s.filter((h) => phraseCount(h, p.h1) > 0).length;
      if (inText > 2) r.add('kw-stuff', p.path, `фраза H1 «${p.h1}» в тексте ${inText} раза (≤ 2)`, pend(p));
      if (inH2 > 1) r.add('kw-stuff', p.path, `фраза H1 в H2 ${inH2} раза (≤ 1)`, pend(p));
    }
  }

  // [text]
  const sets = new Map(idx.map((p) => [p.path, shingles(mainText(p, { legal: false }))]));
  // свой текст для сравнения — без общих блоков компонентов (isShared); сырые шинглы (копия, доля своих) — с ними
  const owns = new Map(idx.map((p) => [p.path, shingles(mainText(p, { legal: false, shared: false }))]));
  const freq = new Map();
  for (const s of sets.values()) for (const x of s) freq.set(x, (freq.get(x) ?? 0) + 1);
  const limit = idx.length / 2;
  const report = [];
  for (const g of GROUPS) {
    const members = idx.filter((p) => g.ts.includes(p.t ?? ''));
    const buckets = g.by ? Map.groupBy(members, (p) => p.params.zhk) : new Map([['', members]]);
    for (const [key, list] of buckets) {
      const parent = g.parent ? idx.find((p) => p.t === g.parent && (!g.by || p.params.zhk === key)) : undefined;
      const all = [...list, ...(parent ? [parent] : [])];
      if (all.length < 2) continue;
      const gfreq = new Map();
      for (const p of all) for (const x of sets.get(p.path) ?? []) gfreq.set(x, (gfreq.get(x) ?? 0) + 1);
      // блоки шаблона: шингл на ≥ 75 % группы (и подгруппы ЖК у T07); в группах меньше 4 страниц шаблон от копии не отличить
      const share = (n) => (n >= 4 ? Math.ceil(n * 0.75) : Infinity);
      const gl = share(all.length);
      const subOf = (p) => (g.sub ? p.params[g.sub] : '');
      const sub = new Map();
      for (const p of all) {
        const k = subOf(p);
        const e = sub.get(k) ?? { n: 0, freq: new Map() };
        e.n++;
        for (const x of sets.get(p.path) ?? []) e.freq.set(x, (e.freq.get(x) ?? 0) + 1);
        sub.set(k, e);
      }
      // подгруппы (ЖК у T07), где встречается шингл: шаблон подгруппы — только общий с T07 другого ЖК
      const subsOf = new Map();
      if (g.sub) for (const p of all) for (const x of sets.get(p.path) ?? []) subsOf.set(x, (subsOf.get(x) ?? new Set()).add(subOf(p)));
      const tpl = (p, x) => {
        const e = g.sub ? sub.get(subOf(p)) : null;
        return (
          (freq.get(x) ?? 0) > limit ||
          (gfreq.get(x) ?? 0) >= gl ||
          (!!e && (e.freq.get(x) ?? 0) >= share(e.n) && (subsOf.get(x)?.size ?? 0) > 1)
        );
      };
      const clean = new Map(all.map((p) => [p.path, new Set([...(owns.get(p.path) ?? [])].filter((x) => !tpl(p, x)))]));
      for (const a of list) {
        const raw = sets.get(a.path) ?? new Set();
        const own = raw.size ? (clean.get(a.path)?.size ?? 0) / raw.size : 1;
        if (own < OWN_MIN)
          r.warn(
            'text',
            a.path,
            `${g.name}: своих шинглов ${Math.round(own * 100)} % < ${OWN_MIN * 100} % — текст почти весь из блоков шаблона`,
          );
        for (const b of all) {
          if (a === b) continue;
          // копия: сырые шинглы до фильтра шаблона — ловит и 10 из 13 одинаковых страниц
          const rawU = uniq(raw, sets.get(b.path) ?? new Set());
          // копия — дефект вёрстки самой зоны, текст content тут ни при чём: pending только по шаблону (ревью r2·10.11)
          if (raw.size && rawU < COPY_MAX) {
            report.push({ a: a.path, b: b.path, u: rawU });
            r.add(
              'text',
              a.path,
              `${g.name}: копия ${b.path} — сырой текст совпал на ${Math.round((1 - rawU) * 100)} % (уникальность ${rawU.toFixed(2)})`,
              pend(a),
            );
            continue;
          }
          const ca = clean.get(a.path) ?? new Set();
          if (!ca.size) continue; // своих шинглов нет: копия — выше, иначе текст — сплошь шаблон (△ выше, [words])
          const u = uniq(ca, clean.get(b.path) ?? new Set());
          report.push({ a: a.path, b: b.path, u });
          if (u < g.min) r.add('text', a.path, `${g.name}: уникальность против ${b.path} ${u.toFixed(2)} < ${g.min}`, textWait(a));
        }
      }
    }
  }

  // рукописные T03, T15 (50 §50.13) — по файлу content, как [facet-text] (ревью r3·10.11): страницы ЖК может не быть в
  // сборке зоны content, а ✗ должен быть виден в её accept, а не только на интеграции; шаблон страницы тексту не помеха
  const hwPages = new Map(idx.filter((p) => p.t === 'T03' || p.t === 'T15').map((p) => [p.path, p]));
  for (const x of ctx.pubs?.values() ?? [])
    if ((x.t === 'T03' || x.t === 'T15') && x.ix === 'i' && !hwPages.has(x.path)) hwPages.set(x.path, x);
  for (const p of dir ? hwPages.values() : []) {
    const hw = textOfPage(p);
    if (!hw) continue;
    const rel = `src/content/${hw.src.file}`;
    const wait = ownerWait(hw.src, hw.n);
    if (hw.n === null) r.add('words', p.path, `нет рукописного текста ${rel} (≥ ${hw.src.need} слов, 50 §50.13)`, wait);
    else if (hw.n < hw.src.need) r.add('words', p.path, `рукописных ${hw.n} < ${hw.src.need} (${rel}, 50 §50.13)`, wait);
  }

  // [facet-text]: тот же textSource и та же причина ожидания, что у [words] и [text]
  for (const row of dir ? rows : []) {
    const src = textSource(row, slugOf);
    if (!src) continue;
    const n = textWords(src, dir);
    if (n === null) r.add('facet-text', row.path, `нет текста (${whereOf(src)})`, ownerWait(src, n));
    else if (n < src.need) r.add('facet-text', row.path, `текст ${n} слов < ${src.need}`, ownerWait(src, n));
  }
  const min = report.reduce((m, x) => (x.u < m.u ? x : m), { u: 1, a: '', b: '' });
  return { pages: idx.length, errors: r.errors, warnings: r.warnings, pairs: report.length, min };
}

/** Коды uniqueness (--only сверяется с ними) */
export const CODES = ['text', 'words', 'kw-stuff', 'facet-text'];

export { baseContext };

/** CLI: без top-level await — иначе динамический import() модулей гейтов (pdf-check, lint-content) ждёт сам себя */
async function main() {
  const args = cliArgs(process.argv.slice(2));
  const o = gateOptions(args);
  onlyGuard('uniqueness', o.only, CODES);
  if (distMissing('uniqueness', o.dist)) return 1;
  const ctx = await loadContext(o);
  const near = JSON.parse(readFileSync(join(o.root, 'seo/landings.json'), 'utf8')).near ?? [];
  const res = run(ctx, o.only, { near, contentDir: join(o.root, 'src/content') });
  const info = `${res.pages} i-страниц, пар ${res.pairs}${res.pairs ? `, минимум ${res.min.u.toFixed(2)} (${res.min.a} × ${res.min.b})` : ''}`;
  return finish('uniqueness', res, args, info);
}

if (import.meta.main) main().then((code) => process.exit(code));
