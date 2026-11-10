#!/usr/bin/env node
// Тексты по dist (SPEC §6.4, 50 §50.13, D94; порт uniqueness «Сажени»). usage:
//   node scripts/uniqueness.mjs [--dist dist-audit] [--zone <z>] [--only код] [--json файл]
// Правила:
//  [text]       шинглы по 5 слов, уникальность A против B = 1 − |A ∩ B| / |A|: ЖК (T03) ≥ 0,8; ЖК × тип и T05t ≥ 0,6
//               (группа ЖК и родитель T04); подборки T16 ≥ 0,6 (группа и T15); планировки T07 ≥ 0,4; статьи T23a ≥ 0,8.
//               Шингл с > половины страниц сайта или с ≥ 75 % группы (блоки шаблона) в сравнение не идёт; у T07 шаблон
//               подгруппы ЖК — только шингл, который есть и у T07 другого ЖК. Копия: сырые шинглы (до фильтра) совпали
//               на ≥ 90 % — ✗ при любом числе копий (фильтр шаблона съел бы массовый дубль). Своих шинглов после фильтра
//               < 30 % — △ (текст почти весь из блоков шаблона). Лоты не проверяются
//  [words]      слова <main> без nav, form, dialog, template, крошек, шахматки и карточек — по таблице 50 §50.13;
//               D94 п. 5 (шаблоны из данных) — предупреждение, остальное — ошибка; выше максимума — предупреждение.
//               Рукописные (тело Markdown content): T03 ≥ 500 — src/content/zhk/{slug}.md, T15 ≥ 150 —
//               src/content/pages/kvartiry/index.md; файл чужой зоны до интеграции — △. [words] и [text] страниц с текстом
//               content (T03, T05, T05t, T15, T16 — textFileOf) без src/content или с файлом чужой зоны до интеграции — △
//               (D112, D125)
//  [kw-stuff]   полный H1 — ≤ 2 раз в тексте выдачи (B19: T04, T05, T05t, T15, T16) и ≤ 1 в H2 (D94 п. 6)
//  [facet-text] у каждой строки landings.json (pages ∪ near) есть текст: landings.{tip} в src/content/zhk/{slug}.md (≥ 80 слов)
//               или src/content/pages/kvartiry/{facet}.md (≥ 150; sdacha-{yyyy} — sdacha.md)
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import {
  Report,
  SITE_DIR,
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
/** Рукописные слова 50 §50.13: шаблон → [мин, файл content по пути страницы] */
export const HANDWRITTEN = {
  T03: [500, (path) => `zhk/${path.split('/')[2]}.md`],
  T15: [150, () => 'pages/kvartiry/index.md'],
};
/**
 * Файл текста content, без которого страница не наберёт [words] и [text] (50 §50.13, D94 п. 3): T03 — zhk/{slug}.md,
 * T05 и T05t — тот же файл (landings.{tip}), T15 — pages/kvartiry/index.md, T16 — pages/kvartiry/{facet}.md
 * (sdacha-{yyyy} — sdacha.md); прочие — null
 * @param {{ t: string | null, path: string }} p
 */
export function textFileOf(p) {
  if (p.t === 'T03' || p.t === 'T15') return HANDWRITTEN[p.t][1](p.path);
  if (p.t === 'T05' || p.t === 'T05t') return HANDWRITTEN.T03[1](p.path);
  if (p.t !== 'T16') return null;
  const facet = p.path.split('/')[2] ?? '';
  return `pages/kvartiry/${/^sdacha-\d{4}$/.test(facet) ? 'sdacha' : facet}.md`;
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
const CARD = /^(?:lot|zhk|plan|offer|news)-card$/;
/** Не текст страницы: навигация, формы, диалоги; header и footer статьи (H1, концовка D105) — текст, каркас — вне main */
const NOT_TEXT = new Set(['nav', 'form', 'dialog', 'template', 'aside']);

/**
 * Текст <main> для объёма и уникальности: без навигации, форм, диалогов, крошек, шахматки, карточек; legal — с оговорками
 * (`[data-disclaimer]`): в объём они входят, в уникальность — нет (одинаковы у всех страниц очереди, 70 §70.3.3)
 */
export function mainText(p, { details = true, legal = true } = {}) {
  const skip = (n) =>
    visibleSkip(n) ||
    NOT_TEXT.has(n.tag) ||
    (!details && n.tag === 'details') ||
    (!legal && n.attrs['data-disclaimer'] !== undefined) ||
    (n.attrs.class ?? '').split(/\s+/).some((c) => CARD.test(c) || c === 'crumbs' || c.startsWith('chess')) ||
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

/** Тело Markdown без frontmatter, комментариев и разметки: число слов (токен {{…}} — одно слово); null — файла нет */
export function handwrittenWords(file) {
  if (!existsSync(file)) return null;
  const src = readFileSync(file, 'utf8');
  const body = (/^---\n[\s\S]*?\n---\n?([\s\S]*)$/.exec(src)?.[1] ?? src)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/\{\{[^}]*\}\}/g, ' токен ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\]\([^)]*\)/g, ' ');
  return words(body).length;
}

/** Текст посадочной из content (D94 п. 3): число слов или null — файла/ключа нет */
export function facetTextWords(row, slugOf, dir = join(SITE_DIR, 'src/content')) {
  const fm = (file) => {
    if (!existsSync(file)) return null;
    const src = readFileSync(file, 'utf8');
    const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(src);
    return { data: m ? (parseYaml(m[1]) ?? {}) : {}, body: m ? m[2] : src };
  };
  if (row.t === 'T16') {
    const name = /^sdacha-\d{4}$/.test(row.facet) ? 'sdacha' : row.facet;
    const f = fm(join(dir, 'pages/kvartiry', `${name}.md`));
    return f ? words(f.body).length : null;
  }
  const slug = slugOf(row.zhk);
  const f = slug ? fm(join(dir, 'zhk', `${slug}.md`)) : null;
  const key = row.t === 'T05t' ? 'taunhausy' : row.facet;
  const txt = f?.data?.landings?.[key];
  return typeof txt === 'string' ? words(txt).length : null;
}

export function run(ctx, only = [], o = {}) {
  const r = new Report(only);
  const { pages } = loadSite(ctx.dist);
  const idx = pages.filter((p) => p.ix === 'i' && p.t !== 'T29e');
  const pend = (p) => pendingOf(ctx, p.t, p.path);
  /**
   * pending текста (D112, D125): страница не сдана; или её текст — файл content (textFileOf), а content тексты не сдала
   * (нет src/content) или файл чужой зоны до интеграции — [words] и [text] такой страницы △, после интеграции ✗
   */
  const textWait = (p) => {
    const file = textFileOf(p);
    if (!file) return pend(p);
    const rel = `src/content/${file}`;
    const owner = ctx.ownerOfFile?.(rel) ?? null;
    return (
      pend(p) ??
      (!ctx.ready.content ? 'content ещё не сдала тексты' : null) ??
      (!ctx.integrated && owner && owner !== ctx.zone ? `${owner} ещё не сдала ${rel}` : null)
    );
  };

  // [words] [kw-stuff]
  for (const p of idx) {
    const lim = WORDS_PATH[p.path] ?? WORDS[p.t ?? ''];
    if (lim) {
      const n = words(mainText(p, { details: p.t !== 'T03' })).length;
      const [min, max, soft] = lim;
      if (n < min && soft) r.warn('words', p.path, `слов ${n} < ${min} (D94 п. 5)`);
      else if (n < min) r.add('words', p.path, `слов ${n} < ${min}`, textWait(p));
      if (max && n > max) r.warn('words', p.path, `слов ${n} > ${max}`);
    }
    const hw = HANDWRITTEN[p.t ?? ''];
    if (hw && o.contentDir) {
      const [need, fileOf] = hw;
      const rel = `src/content/${fileOf(p.path)}`;
      const n = handwrittenWords(join(o.contentDir, fileOf(p.path)));
      const wait = textWait(p); // файл чужой зоны (content) до интеграции — △: зона страницы его не правит (D112)
      if (n === null) r.add('words', p.path, `нет рукописного текста ${rel} (≥ ${need} слов, 50 §50.13)`, wait);
      else if (n < need) r.add('words', p.path, `рукописных ${n} < ${need} (${rel}, 50 §50.13)`, wait);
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
      const clean = new Map(all.map((p) => [p.path, new Set([...(sets.get(p.path) ?? [])].filter((x) => !tpl(p, x)))]));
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
          if (raw.size && rawU < COPY_MAX) {
            report.push({ a: a.path, b: b.path, u: rawU });
            r.add(
              'text',
              a.path,
              `${g.name}: копия ${b.path} — сырой текст совпал на ${Math.round((1 - rawU) * 100)} % (уникальность ${rawU.toFixed(2)})`,
              textWait(a),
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

  // [facet-text]
  const slugOf = (id) => ctx.data?.zhks.find((z) => z.id === id)?.slug ?? o.slugOf?.(id);
  const rows = [...ctx.landings, ...(o.near ?? ctx.near ?? [])];
  for (const row of rows) {
    const n = facetTextWords(row, slugOf, o.contentDir);
    const need = row.t === 'T16' ? 150 : 80;
    const pending = ctx.ready.content ? null : 'content ещё не сдала тексты';
    const where =
      row.t === 'T16'
        ? `pages/kvartiry/${/^sdacha-\d{4}$/.test(row.facet) ? 'sdacha' : row.facet}.md`
        : `zhk/${slugOf(row.zhk) ?? row.zhk}.md landings.${row.facet}`;
    if (n === null) r.add('facet-text', row.path, `нет текста (${where})`, pending);
    else if (n < need) r.add('facet-text', row.path, `текст ${n} слов < ${need}`, pending);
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
