#!/usr/bin/env node
// Юр.-гейт рекламы по dist (SPEC §6.5; 70 §70.3.6, §70.6, §70.8, §70.10.3, §70.15.6; D11, D80–D86, D89, D105) и общий
// разбор текста страниц для lint-content и pdf-check. usage:
//   node scripts/lint-ads.mjs [--dist dist-audit] [--mode open|closed|prod] [--zone <z>] [--only код,код] [--json f] [--quiet]
//                             [--root <site/>]   — манифест медиа другой рабочей копии (прогон по сборкам зон)
// Вывод — как у seo-assert: «✗ [код] /путь/: суть» — ошибка, «△ …» — предупреждение (шаблон pending, D112; файл чужой
// зоны не сдан); exit 1 — есть ошибки.
// Правила: [ad] (AD_RE вне [data-ad]: текст, alt/title/aria-label/placeholder, meta, <title>, JSON-LD, llms.txt, фиды,
//   входы OG, pdftotext PDF) [one-price] [ad-dom] [offers] [legal-zhk] [price-attr] [concept] [concept-totals] [presale]
//   [built] [forms-consent] [demo-first] [ai-badge] [ai-alt] [demo-links] [agent].
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import picomatch from 'picomatch';
import {
  Report,
  SITE_DIR,
  cliArgs,
  closest,
  descendants,
  distMissing,
  find,
  findAll,
  finish,
  gateOptions,
  hasClass,
  loadContext,
  loadSite,
  parseXml,
  pendingOf,
  walkJson,
  xtext,
} from './seo-assert.mjs';

// ═════════ нормализация и регулярки 70 §70.8 ═════════

/** 70 §70.8: NFC; U+2060, U+00AD — прочь; U+00A0, U+202F (и прочие пробелы типографа) — пробел; U+2011 — дефис */
export const normalize = (s) =>
  String(s ?? '')
    .normalize('NFC')
    .replace(/[⁠­​﻿]/g, '')
    .replace(/[      ]/g, ' ')
    .replace(/[‐‑]/g, '-')
    .replace(/[ \t\r\n]+/g, ' ')
    .trim();

// \w и \b не используем — в JS они ASCII (08 §2.11); B — левая граница (D105 п. 4)
export const B = String.raw`(?<![\p{L}\d])`;
export const E = String.raw`(?![\p{L}\d])`;
const N = String.raw`\d+(?:[.,]\d+)?(?:\s?[–—-]\s?\d+(?:[.,]\d+)?)?`;
export const AD_RE = new RegExp(
  [
    String.raw`₽\s?\/\s?мес`,
    String.raw`(?:тыс\.?|млн)\s?₽?\s?(?:\/|в)\s?мес`,
    String.raw`в\s+месяц`,
    String.raw`ежемесячн\p{L}*\s+плат`,
    String.raw`плат[её]ж\p{L}*\s+(?:от|—|–|-|:)?\s*\d`,
    B + String.raw`(?:ипотек\p{L}*|под|от|ставк\p{L}*)\s*[—–:-]?\s*` + N + String.raw`\s?%`,
    String.raw`%\s*годовых`,
    String.raw`взнос\p{L}*\s*[—–:-]?\s*(?:от\s+)?\d`,
    B + String.raw`ПВ(?![\p{L}\d])`,
    String.raw`без\s+(?:первоначальн\p{L}*\s+)?взнос\p{L}*`,
    String.raw`полн\p{L}*\s+стоимост\p{L}*\s+кредит\p{L}*(?:\s*\(займа\))?\s*[—–:-]?\s*(?:от\s+)?\d`,
    B + String.raw`ПСК(?![\p{L}\d])\s*[—–:-]?\s*(?:от\s+)?\d`,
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
export const PRICE_RE = /\d[\d  ]*(?:[.,]\d+)?\s?(?:млн|тыс\.)?\s?₽(?!\s?\/\s?м²\s+в\s+мес)/gu;

const blank = (s, re) => s.replace(re, (m) => ' '.repeat(m.length));
/** Совпадения регулярки: [{m, at}] (глобальная копия — lastIndex исходной не трогаем) */
export function hits(s, re) {
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  return [...s.matchAll(g)].map((x) => ({ m: x[0], at: x.index }));
}
/** AD_RE после белого списка */
export const adHits = (s) => hits(AD_WHITELIST.reduce(blank, normalize(s)), AD_RE);
export const oneHits = (s) => ONE_PRICE_RE.flatMap((re) => hits(normalize(s), re));
/** Строка вокруг совпадения — для сообщения */
export const around = (s, at, len, pad = 28) =>
  `«${at > pad ? '…' : ''}${s.slice(Math.max(0, at - pad), at + len + pad).trim()}${at + len + pad < s.length ? '…' : ''}»`;

// ═════════ сегменты текста страницы (общие для lint-ads, lint-content, pdf-check) ═════════

const INLINE = new Set([
  'a', 'abbr', 'b', 'bdi', 'bdo', 'cite', 'code', 'data', 'dfn', 'em', 'i', 'kbd', 'mark', 'q', 's', 'samp', 'small', 'span',
  'strong', 'sub', 'sup', 'time', 'u', 'var', 'wbr', 'label', 'output', 'nobr', 'picture',
]); // prettier-ignore
const NO_TEXT = new Set(['script', 'style', 'head']);
const has = (n, a) => n.attrs[a] !== undefined;

/** @typedef {{ text: string, node: any, ad: boolean, price: boolean, code: boolean, guide: boolean, tpl: boolean, vh: boolean }} Seg */

/**
 * Текст под узлом сегментами: подряд идущий текст одного блока с одинаковыми флагами. Шаблоны (`<template>`),
 * `[hidden]`, `.vh`, `noscript`, SVG `<text>` — входят: их покажут клон, дата или скринридер. Блоки и смена флагов
 * режут сегмент — регулярка не склеит соседние абзацы.
 * Флаги: ad — внутри [data-ad]; price — внутри [data-price]; code — <code>/<kbd>; guide — p/li внутри
 * article[data-kind="guide"]; tpl — внутри <template>; vh — подсказка скринридеру `.vh`.
 * @returns {Seg[]}
 */
export function textSegments(root) {
  /** @type {Seg[]} */
  const out = [];
  let buf = '';
  let cur = null;
  let node = root;
  const key = (f) => `${f.ad}${f.price}${f.code}${f.guide}${f.tpl}${f.vh}`;
  const flush = () => {
    const text = normalize(buf);
    if (text && cur) out.push({ text, node, ...cur });
    buf = '';
  };
  const walk = (n, f) => {
    for (const c of n.children) {
      if (typeof c === 'string') {
        if (!cur || key(cur) !== key(f)) {
          flush();
          cur = f;
        }
        if (!buf.trim() && c.trim()) node = n; // узел сегмента — где начался его текст
        buf += c;
        continue;
      }
      if (NO_TEXT.has(c.tag)) continue;
      const g = {
        ad: f.ad || has(c, 'data-ad'),
        price: f.price || has(c, 'data-price'),
        code: f.code || c.tag === 'code' || c.tag === 'kbd',
        guide:
          f.guide || ((c.tag === 'p' || c.tag === 'li') && !!closest(c, (x) => x.tag === 'article' && x.attrs['data-kind'] === 'guide')),
        tpl: f.tpl || c.tag === 'template',
        vh: f.vh || hasClass(c, 'vh'),
      };
      const block = !INLINE.has(c.tag);
      if (block) flush();
      walk(c, g);
      if (block) flush();
    }
  };
  walk(root, { ad: false, price: false, code: false, guide: false, tpl: false, vh: false });
  flush();
  return out;
}

const TEXT_ATTRS = ['alt', 'title', 'aria-label', 'placeholder'];
/**
 * Атрибуты с текстом (alt, title, aria-label, placeholder) в body и meta[content], <title> в head
 * @returns {{ text: string, where: string, ad: boolean, narrow: boolean }[]}
 */
export function attrSegments(p) {
  const out = [];
  for (const n of descendants(p.body))
    for (const a of TEXT_ATTRS)
      if (n.attrs[a])
        out.push({ text: normalize(n.attrs[a]), where: `${n.tag}[${a}]`, ad: !!closest(n, (x) => has(x, 'data-ad')), narrow: true });
  const NARROW_META = new Set(['description', 'og:title', 'og:description', 'og:image:alt']);
  for (const m of findAll(p.head, (n) => n.tag === 'meta' && n.attrs.content !== undefined)) {
    const k = m.attrs.name ?? m.attrs.property ?? m.attrs['http-equiv'] ?? '?';
    if (k === 'viewport' || k === 'theme-color' || /^og:(?:url|image(?::(?:width|height|type))?|type|locale)$/.test(k)) continue;
    out.push({ text: normalize(m.attrs.content), where: `meta[${k}]`, ad: false, narrow: NARROW_META.has(k) });
  }
  if (p.title) out.push({ text: normalize(p.title), where: '<title>', ad: false, narrow: true });
  return out;
}

const LD_SKIP = new Set(['@id', '@context', '@type', 'url', 'item', 'image', 'logo', 'contentUrl', 'layoutImage', 'sameAs', 'email', 'telephone', 'inLanguage']); // prettier-ignore
const LD_NARROW = new Set(['name', 'headline', 'description', 'text']);
/** Строковые значения JSON-LD (без ссылок, контактов и типов): narrow — name, headline, description, text */
export function ldSegments(nodes) {
  const out = [];
  walkJson(nodes, (o) => {
    for (const [k, v] of Object.entries(o))
      if (typeof v === 'string' && !LD_SKIP.has(k))
        out.push({ text: normalize(v), where: `JSON-LD ${k}`, ad: false, narrow: LD_NARROW.has(k) });
  });
  return out;
}

/** Текст XML (фиды): значения элементов; narrow — name, description (70 §70.9) */
export function xmlSegments(src) {
  const { root } = parseXml(src);
  const out = [];
  const rec = (n) => {
    const kids = n.children.filter((c) => typeof c !== 'string');
    if (!kids.length) {
      const t = normalize(xtext(n));
      if (t) out.push({ text: t, where: `<${n.name}>`, ad: false, narrow: n.name === 'name' || n.name === 'description' });
    } else kids.forEach(rec);
    for (const v of Object.values(n.attrs))
      if (/\p{L}{3}/u.test(v) && !/^https?:/.test(v)) out.push({ text: normalize(v), where: `<${n.name}> @`, ad: false, narrow: false });
  };
  if (root) rec(root);
  return out;
}

/** Текст страниц PDF (pdftotext; страницы — по \f) или null, если pdftotext нет */
export async function pdfPagesOf(file) {
  const { pdfPages } = await import('./qa/pdf-check.mjs');
  return pdfPages(file);
}

// ═════════ данные (data, core) ═════════

/** @typedef {{ id: string, projectId: string, n: number, saleState: string, developerName: string, commercialName: string, declarationUrl: string | null, rve: { number: string, date: string } | null }} Queue */

/** Контекст юр.-гейтов из данных data (§7.3 А): очереди, ЖК, акции, агент, справочные суммы, манифест медиа */
export async function loadLegal(root = SITE_DIR) {
  const idx = await import('../src/lib/catalog/indexes.ts');
  const { getCatalog } = await import('../src/lib/catalog/load.ts');
  const cat = getCatalog();
  /** @type {Map<string, Queue>} */
  const queues = new Map();
  for (const ph of cat.phases) {
    if (ph.saleState === 'concept') continue;
    const q = idx.getQueueLegal(ph.id, cat);
    queues.set(ph.id, {
      id: q.id,
      projectId: q.projectId,
      n: q.n,
      saleState: q.saleState,
      developerName: q.developerName,
      commercialName: q.commercialName,
      declarationUrl: q.declaration?.url ?? null,
      rve: q.rve ?? null,
    });
  }
  const concept = new Set(cat.phases.filter((p) => p.saleState === 'concept').map((p) => p.id));
  const conceptBuildings = new Set(cat.buildings.filter((b) => concept.has(b.phaseId)).map((b) => b.id));
  const zhk = new Map(
    cat.projects.map((p) => {
      const ids = cat.phases.filter((ph) => ph.projectId === p.id && !concept.has(ph.id)).map((ph) => ph.id);
      const states = ids.map((i) => queues.get(i)?.saleState);
      return [
        p.slug,
        { id: p.id, slug: p.slug, name: p.name, queueIds: ids, presale: states.length > 0 && states.every((s) => s === 'presale') },
      ];
    }),
  );
  // [concept-totals] (D82): числа ЖК по всем очередям, которые расходятся с числами без concept
  const totals = new Map();
  for (const p of cat.projects) {
    const phases = cat.phases.filter((ph) => ph.projectId === p.id);
    if (!phases.some((ph) => concept.has(ph.id))) continue;
    const site = (ph) => !concept.has(ph.phaseId ?? ph.id);
    const count = (list, pred) => [list.filter(pred).length, list.filter((x) => pred(x) && site(x)).length];
    const b = cat.buildings.filter((x) => x.projectId === p.id || phases.some((ph) => ph.id === x.phaseId));
    const l = cat.lots.filter((x) => x.projectId === p.id);
    const pairs = [
      ['дом', count(b, (x) => x.kind === 'house')],
      ['квартир', count(l, (x) => x.kind === 'apartment')],
      ['таунхаус', count(l, (x) => x.kind === 'townhouse')],
    ];
    totals.set(
      p.slug,
      pairs.filter(([, [all, s]]) => all !== s).map(([word, [all]]) => ({ word, n: all })),
    );
  }
  const devName = new Map(cat.developers.map((d) => [d.id, d.legalName]));
  const offers = idx.publishedOffers(cat).map((o) => ({
    id: o.id,
    title: o.title,
    seoTitle: o.seoTitle,
    start: o.start,
    end: o.end,
    organizer: devName.get(o.organizer) ?? o.organizer,
    conditions: o.conditions,
  }));
  const ref = [];
  walkJson(cat.market.reference ?? {}, (o) => {
    for (const v of Object.values(o)) if (typeof v === 'number') ref.push(v);
  });
  return {
    asOf: cat.asOf,
    queues,
    concept,
    conceptBuildings,
    conceptLots: new Set(cat.lots.filter((l) => concept.has(l.phaseId)).map((l) => l.id)),
    zhk,
    totals,
    offers,
    agent: cat.company.legal.name,
    developers: cat.developers.filter((d) => d.id !== 'gk').map((d) => d.legalName),
    reference: ref,
    manifest: loadManifest(root),
  };
}

/** Манифест медиа (§7.3 А5): src/data/media-manifest.json, до него — фикстура core (D118) */
export function loadManifest(dir = SITE_DIR) {
  for (const rel of ['src/data/media-manifest.json', 'src/lib/media.fixture.json']) {
    const f = join(dir, rel);
    if (existsSync(f)) return { file: rel, frames: JSON.parse(readFileSync(f, 'utf8')) };
  }
  return { file: null, frames: {} };
}
/** Кадр по имени файла сборки: Astro пишет `{основа src}.{hash}_{x}.{ext}` — основа = имя мастера или кропа без
 * расширения (`olhovyy-yar-fasad-4x3.3a3dcd0c`, у фикстуры — `oy-EXT~3x2`); запасной путь — id манифеста */
const stems = new WeakMap();
export function frameOfSrc(src, frames) {
  let idx = stems.get(frames);
  if (!idx) {
    idx = new Map();
    for (const [id, f] of Object.entries(frames)) {
      const base = String(f?.src ?? '')
        .split('/')
        .pop()
        ?.replace(/\.[a-z0-9]+$/i, '');
      if (base && !idx.has(base)) idx.set(base, f);
      if (!idx.has(id)) idx.set(id, f);
    }
    stems.set(frames, idx);
  }
  const file = decodeURIComponent(
    String(src)
      .split(/[?#\s]/)[0]
      .split('/')
      .pop() ?? '',
  );
  const parts = file.split('.');
  if (parts.length < 2) return null;
  const stem = parts.slice(0, Math.max(1, parts.length - 2)).join('.');
  return idx.get(stem) ?? idx.get(parts[0]) ?? idx.get(parts[0].split('~')[0]) ?? null;
}

// ═════════ правила страницы ═════════

const attrList = (n, a) => (n.attrs[a] ?? '').split(/\s+/).filter(Boolean);
const textIn = (n) =>
  normalize(
    textSegments(n)
      .map((s) => s.text)
      .join(' '),
  );
/** Текст без визуально скрытых подсказок `.vh` («(откроется в новой вкладке)») */
const visibleTextIn = (n) =>
  normalize(
    textSegments(n)
      .filter((s) => !s.vh)
      .map((s) => s.text)
      .join(' '),
  );
const isCard = (n) => n.tag === 'section' || n.tag === 'dialog';
/** Узел в DOM, а не в <template> (клон появится позже — в своём контейнере) */
const live = (n) => !closest(n, (x) => x.tag === 'template');
const LEGAL_FREE = picomatch(['/pravovaya-informaciya/**', '/vladelcam/'], { dot: true });

/** Ожидаемые части Dz для набора очередей (70 §70.3.3): имена СЗ, декларация, РВЭ, демо-хвост */
export function zhkIssues(text, queues, { demo = true } = {}) {
  const t = normalize(text);
  const out = [];
  const live = queues.filter((q) => q.saleState !== 'built');
  const built = queues.filter((q) => q.saleState === 'built');
  for (const q of queues) if (!t.includes(normalize(q.developerName))) out.push(`нет «${q.developerName}» (${q.id})`);
  if (live.length) {
    if (!/Проектн\p{L}+ деклараци\p{L}+ — на наш\.дом\.рф ?↗/u.test(t)) out.push('нет «Проектная декларация — на наш.дом.рф ↗»');
    if (!/Застройщик/u.test(t)) out.push('нет «Застройщик»');
    if (demo && !t.includes('(демо: юрлица вымышлены)')) out.push('нет «(демо: юрлица вымышлены)»');
  }
  for (const q of built) {
    if (q.rve && !t.includes(`№ ${q.rve.number}`)) out.push(`нет разрешения № ${q.rve.number} (${q.id})`);
    if (!/введ[её]н\p{L}* в эксплуатацию/u.test(t)) out.push('нет «введён в эксплуатацию»');
    if (!/[Пп]родав(?:ец|цы)/u.test(t)) out.push('нет «Продавец»');
  }
  if (/ИНН|ОГРН/u.test(t)) out.push('ИНН/ОГРН в оговорке (D32)');
  return out;
}

/** Правила одной страницы */
export function checkPage(p, ctx, r) {
  const pend = pendingOf(ctx, p.t);
  const L = ctx.legal;
  const add = (rule, msg) => r.add(rule, p.path, msg, pend);
  const segs = textSegments(p.body);
  const attrs = attrSegments(p);
  const ld = ldSegments(p.ld);

  // [ad] и [one-price]: вне [data-ad]
  if (r.on('ad') || r.on('one-price'))
    for (const s of [...segs, ...attrs.map((a) => ({ ...a, node: null })), ...ld.map((a) => ({ ...a, node: null }))]) {
      if (s.ad) continue;
      const where = s.where ? ` (${s.where})` : '';
      for (const h of adHits(s.text)) add('ad', `«${h.m}» вне [data-ad]${where}: ${around(s.text, h.at, h.m.length)}`);
      for (const h of oneHits(s.text)) add('one-price', `«${h.m}» — вторая цена или скидка за способ оплаты${where}`);
    }

  // [ad-dom] (D85, 70 §70.4.1–§70.4.2, §70.5): один [data-ad="mortgage"]; части; T03 и T16 «под семейную» — без [data-ad]
  if (r.on('ad-dom')) {
    const ads = findAll(p.body, (n) => has(n, 'data-ad') && live(n));
    const mort = ads.filter((n) => n.attrs['data-ad'] === 'mortgage');
    if (mort.length > 1) add('ad-dom', `[data-ad="mortgage"] × ${mort.length} (один на странице, D85 п. 2)`);
    if (p.t === 'T03' && mort.length) add('ad-dom', 'на T03 калькулятора и [data-ad] нет (D85 п. 4)');
    if (p.path === '/kvartiry/pod-semeynuyu-ipoteku/' && ads.length) add('ad-dom', 'T16 «под семейную ипотеку» — без [data-ad] (D85 п. 5)');
    for (const a of ads) {
      const kind = a.attrs['data-ad'];
      if (!['mortgage', 'installment', 'offer'].includes(kind))
        add('ad-dom', `[data-ad="${kind}"] вне канона (mortgage·installment·offer)`);
      if (kind === 'mortgage' || kind === 'installment') {
        for (const part of ['ad-head', 'ad-body']) {
          const n = findAll(a, (x) => hasClass(x, part) && live(x)).length;
          if (n !== 1) add('ad-dom', `[data-ad="${kind}"]: .${part} × ${n} (ровно одна, 70 §70.2.2 п. 6)`);
        }
        if (a.tag !== 'section' || !['raschet', 'rassrochka'].includes(a.attrs.id))
          add('ad-dom', `[data-ad="${kind}"] — не section#raschet/#rassrochka (<${a.tag}${a.attrs.id ? `#${a.attrs.id}` : ''}>)`);
      }
      if (kind === 'mortgage') {
        const first = textSegments(a).find((s) => !s.tpl && /\d/.test(s.text));
        if (first && !closest(first.node, (x) => hasClass(x, 'ad-psk') || hasClass(x, 'ad-psk-calc')))
          add('ad-dom', `первая цифра в [data-ad="mortgage"] — не в .ad-psk: «${first.text.slice(0, 60)}»`);
        if (!findAll(a, (x) => hasClass(x, 'ad-warn')).length) add('ad-dom', '[data-ad="mortgage"] без .ad-warn (ч. 2.1, 3.1 ст. 28)');
      }
      if (kind === 'offer') {
        const n = findAll(a, (x) => x.attrs['data-disclaimer'] === 'offer').length;
        if (n !== 1) add('offers', `[data-ad="offer"]: оговорок offer × ${n} (одна, 70 §70.2.2 п. 6)`);
        if (!a.attrs['data-end']) add('offers', '[data-ad="offer"] без data-end (70 §70.6.3)');
      }
    }
  }

  // [offers] (70 §70.6, §70.8): T20 — без цифр в мете; чип — ссылка с data-end; просроченные — только на T20
  if (r.on('offers')) {
    if (p.t === 'T20') {
      const meta = [['<title>', p.title], ['description', p.description], ['og:title', p.meta('og:title')], ['og:description', p.meta('og:description')], ['H1', p.h1]]; // prettier-ignore
      for (const [k, v] of meta) if (v && /[\d%]/u.test(v)) add('offers', `${k} акции с цифрой или «%»: «${normalize(v)}»`);
      const o = L?.offers.find((x) => x.id === p.params.slug);
      if (o) {
        const all = textIn(p.main ?? p.body);
        if (normalize(p.h1) !== normalize(o.title)) add('offers', `H1 ≠ title акции «${o.title}»`);
        if (!all.includes(normalize(o.organizer))) add('offers', `нет организатора «${o.organizer}»`);
        if (!all.includes(normalize(o.conditions).slice(0, 80))) add('offers', 'нет условий акции (conditions)');
        const dt = find(
          find(p.main ?? p.body, (n) => n.tag === 'dl'),
          (n) => n.tag === 'dt' || n.tag === 'dd',
        );
        if (!dt || !/^Размер/u.test(textIn(dt))) add('offers', '<dl> акции: первая строка — «Размер — …» (70 §70.6.3)');
      }
    }
    for (const s of segs) {
      if (s.ad || p.t === 'T20') continue;
      if (/^[−-]\s?\d+\s?%/u.test(s.text) && /·/u.test(s.text)) {
        const a = closest(s.node, (x) => x.tag === 'a');
        if (!a || !/^\/akcii\/[^/]+\/$/.test(a.attrs.href ?? '') || !a.attrs['data-end'])
          add('offers', `чип акции без ссылки на правила и data-end: «${s.text}» (ст. 9, 70 §70.6.3)`);
      }
    }
    for (const n of findAll(p.body, (x) => has(x, 'data-end')))
      for (const end of attrList(n, 'data-end'))
        if (end < ctx.epoch && p.t !== 'T20') add('offers', `data-end ${end} < ${ctx.epoch}: истёкшая акция вне T20`);
  }

  // [legal-zhk] (70 §70.3.6, D89 п. 6–7)
  if (r.on('legal-zhk')) {
    const dzs = findAll(p.body, (n) => n.attrs['data-disclaimer'] === 'zhk');
    for (const dz of dzs) {
      const ids = attrList(dz, 'data-queues');
      if (!ids.length) {
        add('legal-zhk', 'Dz без data-queues');
        continue;
      }
      const qs = ids.map((i) => L?.queues.get(i));
      const bad = ids.filter((_, k) => !qs[k]);
      if (bad.length) {
        add('legal-zhk', `Dz: очереди ${bad.join(', ')} нет среди sale·presale·built (concept — никогда)`);
        continue;
      }
      if (L)
        for (const e of zhkIssues(visibleTextIn(dz), /** @type {Queue[]} */ (qs), { demo: ctx.demo }))
          add('legal-zhk', `Dz «${ids.join(' ')}»: ${e}`);
      const link = find(dz, (n) => n.tag === 'a' && /наш\.дом\.рф/u.test(textIn(n)));
      const want = qs.find((q) => q?.declarationUrl)?.declarationUrl;
      if (want && link && link.attrs.href !== want) add('legal-zhk', `Dz: ссылка наш.дом.рф → ${link.attrs.href} ≠ ${want}`);
      if (link && (!/noopener/.test(link.attrs.rel ?? '') || link.attrs.target !== '_blank'))
        add('legal-zhk', 'Dz: ссылка наш.дом.рф без rel="noopener" target="_blank" (70 §70.2.2 п. 5)');
    }
    const blocks = findAll(
      p.body,
      (n) =>
        (has(n, 'data-price') || has(n, 'data-count') || n.attrs['data-intent'] === 'book') && !closest(n, (x) => x.tag === 'template'),
    );
    for (const e of blocks) {
      const what = has(e, 'data-price') ? '[data-price]' : has(e, 'data-count') ? '[data-count]' : '[data-intent="book"]';
      if (closest(e, (x) => x.tag === 'header' || x.tag === 'nav' || x.attrs.id === 'menu' || x.attrs.id === 'tpl-menu'))
        if (what !== '[data-intent="book"]') add('legal-zhk', `${what} в шапке, nav или #menu (D89 п. 6)`);
      if (closest(e, (x) => x.tag === 'footer')) continue; // футер несёт свою Dz «Г»
      const want = attrList(e, 'data-queue');
      if (!want.length) {
        add('legal-zhk', `${what} без data-queue: «${textIn(e).slice(0, 50)}»`);
        continue;
      }
      const scope = closest(e.parent, isCard) ?? p.body;
      const cover = findAll(scope, (n) => n.attrs['data-disclaimer'] === 'zhk' && !closest(n, (x) => x.tag === 'footer'));
      const covered = cover.some((dz) => want.every((q) => attrList(dz, 'data-queues').includes(q)));
      if (!covered)
        add(
          'legal-zhk',
          `${what} «${textIn(e).slice(0, 40)}» (${want.join(' ')}): нет Dz с этими очередями в своей ${scope === p.body ? 'странице' : `<${scope.tag}>`}`,
        );
    }
  }

  // [price-attr] (D105 п. 3)
  if (r.on('price-attr') && !LEGAL_FREE(p.path)) {
    const okAmount = (m) => {
      const v = normalize(m).replace(/\s/g, '');
      const n = /млн/.test(v)
        ? Number(v.replace(/[^\d,.]/g, '').replace(',', '.')) * 1e6
        : Number(v.replace(/[^\d,.]/g, '').replace(',', '.'));
      return [2e6, 3e6, 10e6, 30e6, ...(L?.reference ?? [])].some((x) => Math.abs(x - n) < 1);
    };
    for (const s of segs) {
      if (s.ad || s.price) continue;
      if (closest(s.node, (x) => x.tag === 'footer' || x.attrs['data-disclaimer'] !== undefined)) continue;
      for (const h of hits(s.text, PRICE_RE))
        if (!okAmount(h.m)) add('price-attr', `«${h.m.trim()}» вне [data-price] и [data-ad]: ${around(s.text, h.at, h.m.length)}`);
    }
  }

  // [concept] (70 §70.3.6, D82)
  if (r.on('concept')) {
    for (const c of findAll(p.body, (n) => n.attrs['data-queue-status'] === 'concept')) {
      const t = textIn(c);
      for (const [re, name] of [
        [/₽/u, '₽'],
        [/%/u, '%'],
        [/м²/u, 'м²'],
        [/20\d{2}/u, 'год'],
        [/(?<![\p{L}])(?:I|II|III|IV)\s+кв/u, 'квартал'],
      ])
        // prettier-ignore
        if (re.test(t)) add('concept', `в concept-блоке ${name}: «${t.slice(0, 60)}»`);
      for (const sel of ['data-price', 'data-lot', 'data-ad', 'data-intent'])
        if (find(c, (n) => has(n, sel))) add('concept', `в concept-блоке [${sel}]`);
      if (find(c, (n) => n.attrs['data-disclaimer'] === 'zhk')) add('concept', 'в concept-блоке Dz');
      if (find(c, (n) => /waitlist/.test(n.attrs.class ?? '') || n.attrs.value?.startsWith('waitlist')))
        add('concept', 'в concept-блоке waitlist');
    }
    if (L)
      for (const n of findAll(p.body, (x) => has(x, 'data-lot') || has(x, 'data-queue'))) {
        const lot = n.attrs['data-lot'];
        const qs = attrList(n, 'data-queue');
        if (lot && L.conceptLots.has(lot)) add('concept', `лот concept-очереди ${lot}`);
        for (const q of qs) if (L.concept.has(q)) add('concept', `data-queue="${q}" — concept-очередь`);
      }
    for (const s of ld)
      if (L && [...L.conceptLots].some((id) => s.text.includes(`/${id}`)))
        add('concept', `JSON-LD ссылается на лот concept-очереди (${s.where})`);
  }

  // [concept-totals] (D82): на /zhk/{ЖК с concept}/**, T01, T02 — числа без concept-очередей
  if (r.on('concept-totals') && L)
    for (const [slug, list] of L.totals) {
      if (!(p.path.startsWith(`/zhk/${slug}/`) || p.t === 'T01' || p.t === 'T02')) continue;
      const scopeNodes = p.path.startsWith(`/zhk/${slug}/`)
        ? [p.main ?? p.body]
        : findAll(p.main ?? p.body, (n) => (n.attrs.href ?? '').startsWith(`/zhk/${slug}/`)).map(
            (a) => closest(a, (x) => x.tag === 'article' || x.tag === 'li') ?? a,
          );
      for (const node of scopeNodes) {
        const t = textIn(node);
        for (const { word, n } of list) {
          const re = new RegExp(`(?<![\\d\\p{L},.])${n}\\s+${word}`, 'iu');
          if (re.test(t)) add('concept-totals', `«${n} ${word}…» у ${slug} — число вместе с concept-очередью (D82)`);
        }
      }
    }

  // [presale] (70 §70.3.6): у ЖК presale нет лотов, брони, ссылок на kvartiry/ и shahmatka/
  if (r.on('presale') && L)
    for (const z of L.zhk.values()) {
      if (!z.presale) continue;
      for (const a of p.anchors)
        if (new RegExp(`^/zhk/${z.slug}/(?:kvartiry|shahmatka|kvartira|taunhaus)/`).test(a.href))
          add('presale', `ссылка на ${a.href} у presale-ЖК`);
      for (const n of findAll(p.body, (x) => attrList(x, 'data-queue').some((q) => z.queueIds.includes(q))))
        if (has(n, 'data-lot') || n.attrs['data-intent'] === 'book')
          add('presale', `${has(n, 'data-lot') ? 'лот' : 'бронь'} у presale-очереди ${attrList(n, 'data-queue').join(' ')}`);
    }

  // [built] (70 §70.3.6): в блоках built нет «эскроу», «проектная декларация», «срок ввода»
  if (r.on('built')) {
    const scopes = findAll(p.body, (n) => n.attrs['data-queue-status'] === 'built');
    const z = p.params.zhk ? L?.zhk.get(p.params.zhk) : null;
    if ((p.t === 'T08' || p.t === 'T08t') && z && z.queueIds.every((q) => L?.queues.get(q)?.saleState === 'built') && p.main)
      scopes.push(p.main);
    for (const sc of scopes) {
      const t = textSegments(sc)
        .filter((s) => !closest(s.node, (x) => x.attrs['data-disclaimer'] !== undefined && x.attrs['data-disclaimer'] !== 'zhk'))
        .map((s) => s.text)
        .join(' ');
      for (const re of [/эскроу/iu, /проектн\p{L}* деклараци/iu, /срок\p{L}* ввода/iu]) {
        const m = re.exec(t);
        if (m) add('built', `«${m[0]}» в блоке сданного дома`);
      }
    }
  }

  // [forms-consent] (D86, 70 §70.10.3)
  if (r.on('forms-consent'))
    for (const f of findAll(
      p.body,
      (n) => n.tag === 'form' && !!find(n, (x) => x.tag === 'input' && (x.attrs.name === 'lead' || /^consent_/.test(x.attrs.name ?? ''))),
    )) {
      const id = formIdOf(f);
      const at = `форма ${id ?? '?'}${closest(f, (x) => x.tag === 'template') ? ' (шаблон)' : ''}`;
      const boxes = findAll(f, (x) => x.tag === 'input' && /^consent_/.test(x.attrs.name ?? ''));
      const names = boxes.map((b) => b.attrs.name).sort();
      if (names.join() !== 'consent_ad,consent_pd')
        add('forms-consent', `${at}: согласия ${names.join(', ') || '—'} (нужны ровно consent_pd и consent_ad)`);
      for (const b of boxes) {
        if (b.attrs.type !== 'checkbox') add('forms-consent', `${at}: ${b.attrs.name} — не checkbox`);
        if (has(b, 'checked')) add('forms-consent', `${at}: ${b.attrs.name} отмечен по умолчанию`);
        const label = closest(b, (x) => x.tag === 'label') ?? findAll(f, (x) => x.tag === 'label' && x.attrs.for === b.attrs.id)[0];
        if (label && find(label, (x) => x.tag === 'a')) add('forms-consent', `${at}: ссылка внутри <label> ${b.attrs.name}`);
      }
      const pd = boxes.find((b) => b.attrs.name === 'consent_pd');
      const ad = boxes.find((b) => b.attrs.name === 'consent_ad');
      if (pd && !has(pd, 'required')) add('forms-consent', `${at}: consent_pd без required`);
      const adNeed = id === 'subscribe' || id === 'waitlist';
      if (ad && has(ad, 'required') !== adNeed)
        add('forms-consent', `${at}: consent_ad ${adNeed ? 'без required' : 'с required'} (обязателен только в subscribe и waitlist)`);
      if (id === 'partner') {
        const cc = find(f, (x) => x.tag === 'input' && x.attrs.name === 'clientConsent');
        if (!cc || !has(cc, 'required')) add('forms-consent', `${at}: нет обязательного clientConsent`);
      }
      const hrefs = findAll(f, (x) => x.tag === 'a').map((a) => a.attrs.href ?? '');
      for (const [doc, why] of [
        ['soglasie-pd', 'текст согласия на ПДн'],
        ['soglasie-reklama', 'текст согласия на рекламу'],
        ['politika', 'Политика у кнопки'],
      ])
        if (!hrefs.some((h) => h.includes(`/pravovaya-informaciya/${doc}/`)))
          add('forms-consent', `${at}: нет ссылки /pravovaya-informaciya/${doc}/ (${why})`);
      if (/Вы\s+принимаете\s+Политик/iu.test(textIn(f))) add('forms-consent', `${at}: «Вы принимаете Политику» — нельзя`);
      if (ctx.demo && !find(f, (x) => x.attrs['data-disclaimer'] === 'demo'))
        add('forms-consent', `${at}: нет демо-строки «Это демо: заявка никуда не уйдёт.»`);
    }

  // [demo-first] (D80, 70 §70.15.6)
  if (r.on('demo-first') && ctx.demo) {
    const first = p.body.children.find((c) => typeof c !== 'string');
    if (!first || !hasClass(first, 'demo-bar')) add('demo-first', 'первый ребёнок body — не .demo-bar');
    else {
      const skip = first.children.find((c) => typeof c !== 'string');
      if (!skip || skip.tag !== 'a' || !hasClass(skip, 'skip-link') || skip.attrs.href !== '#main')
        add('demo-first', 'первый ребёнок .demo-bar — не a.skip-link[href="#main"]');
      const focus = [...descendants(p.body)].find(focusable);
      if (focus && focus !== skip) add('demo-first', `первый фокусируемый — <${focus.tag}>, не skip-link`);
    }
    if (!find(p.body, (n) => n.attrs.id === 'main')) add('demo-first', 'нет #main — цели skip-link');
    const footer = find(p.body, (n) => n.tag === 'footer');
    if (footer && !find(footer, (n) => n.attrs['data-disclaimer'] === 'demo')) add('demo-first', 'в футере нет [data-disclaimer="demo"]');
  }

  // [ai-badge], [ai-alt] (D80, 70 §70.15.3)
  if ((r.on('ai-badge') || r.on('ai-alt')) && L) {
    for (const img of findAll(p.body, (n) => n.tag === 'img')) {
      const fr = frameOfSrc(img.attrs.src ?? '', L.manifest.frames);
      if (!fr?.ai) continue;
      const box = closest(img, (x) => hasClass(x, 'img')) ?? img.parent?.parent ?? img.parent;
      const badge = box && find(box, (x) => hasClass(x, 'badge--ai'));
      const name = (img.attrs.src ?? '').split('/').pop();
      if (!badge) add('ai-badge', `кадр ИИ ${name} без .badge--ai`);
      else if (badge.attrs['aria-hidden'] !== 'true') add('ai-badge', `.badge--ai ${name} без aria-hidden="true"`);
      if (badge && (p.t === 'T11' || p.t === 'T24') && textIn(badge) !== 'ИИ' && textIn(badge) !== 'ИИ-изображение, не реальная съёмка')
        add('ai-badge', `стройка: метка «${textIn(badge)}» ≠ «ИИ-изображение, не реальная съёмка»`);
      if (!/^ИИ-/u.test(normalize(img.attrs.alt ?? '')))
        add('ai-alt', `alt кадра ИИ ${name} не с «ИИ-»: «${normalize(img.attrs.alt ?? '')}»`);
    }
    const og = p.meta('og:image') ?? '';
    if (/\/og\/(?:zhk-[^/]+|default)\.jpg$/.test(og) && !/^ИИ-/u.test(normalize(p.meta('og:image:alt') ?? '')))
      add('ai-alt', `og:image:alt кадра ИИ не с «ИИ-»: «${normalize(p.meta('og:image:alt') ?? '')}»`);
  }

  // [demo-links] (D84)
  if (r.on('demo-links') && ctx.demo) {
    const urls = [];
    for (const n of descendants(p.doc)) for (const a of ['href', 'src', 'action', 'content']) if (n.attrs[a]) urls.push(n.attrs[a]);
    walkJson(p.ld, (o) => {
      for (const v of Object.values(o)) for (const s of [].concat(v)) if (typeof s === 'string') urls.push(s);
    });
    for (const u of new Set(urls))
      if (DEMO_LINK.test(u) && !SHARE.test(u)) add('demo-links', `${u}: в демо мессенджеры → /o-proekte/#messendzhery`);
  }

  // [agent] (D81): «Сайт и офис продаж — … (агент застройщиков)» в футере, /kontakty/, хабе; «Продавец — ГК» — нигде
  if (r.on('agent') && L) {
    const all = segs.map((s) => s.text).join(' ¶ ');
    if (new RegExp(`Продав\\p{L}*\\s+—\\s+${escape(normalize(L.agent))}`, 'u').test(all) || /Продав\p{L}*\s+—\s+(?:ООО\s+)?«?ГК/u.test(all))
      add('agent', '«Продавец — ГК»: продаёт застройщик, ГК — агент (D81)');
    const need = [find(p.body, (n) => n.tag === 'footer'), ...(['/kontakty/', '/pravovaya-informaciya/'].includes(p.path) ? [p.main] : [])];
    for (const n of need.filter(Boolean))
      if (!new RegExp(`Сайт и офис продаж — ${escape(normalize(L.agent))} \\(агент застройщиков\\)`, 'u').test(textIn(n)))
        add('agent', `${n.tag === 'footer' ? 'футер' : 'страница'}: нет «Сайт и офис продаж — ${L.agent} (агент застройщиков)»`);
  }
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const DEMO_LINK = /(?:^|\/\/|\.)(?:max\.ru|vk\.me|t\.me)\//i;
const SHARE = /t\.me\/share\/url|vk\.com\/share\.php/i;
const FOCUSABLE = new Set(['a', 'button', 'input', 'select', 'textarea', 'summary', 'iframe']);
function focusable(n) {
  if (closest(n, (x) => x.tag === 'template' || x.attrs.hidden !== undefined || x.attrs.inert !== undefined || x.tag === 'dialog'))
    return false;
  if (n.attrs.tabindex !== undefined) return Number(n.attrs.tabindex) >= 0;
  if (!FOCUSABLE.has(n.tag)) return false;
  if (n.tag === 'a') return n.attrs.href !== undefined;
  if (n.tag === 'input') return n.attrs.type !== 'hidden' && n.attrs.disabled === undefined;
  if (n.tag === 'summary') return closest(n, (x) => x.tag === 'details') !== null;
  return n.attrs.disabled === undefined;
}
/** id формы: input[name=lead] «{form} {segment}» → шаблон tpl-lead-{form} → класс lead--{form} */
export function formIdOf(f) {
  const lead = find(f, (x) => x.tag === 'input' && x.attrs.name === 'lead');
  if (lead?.attrs.value) return lead.attrs.value.split(/\s+/)[0];
  const tpl = closest(f, (x) => x.tag === 'template' && /^tpl-lead-/.test(x.attrs.id ?? ''));
  if (tpl) return tpl.attrs.id.slice('tpl-lead-'.length);
  const host = closest(f, (x) => /(?:^|\s)lead--[a-z]+/.test(x.attrs.class ?? ''));
  return host ? /lead--([a-z]+)/.exec(host.attrs.class)[1] : null;
}

// ═════════ файлы сайта: llms.txt, фиды, входы OG, PDF ═════════

/** Тексты не-HTML файлов: [{path, segs}]; pdf — null, если pdftotext нет */
export async function fileSegments(ctx, files) {
  const out = [];
  const read = (f) => readFileSync(join(ctx.dist, f), 'utf8');
  for (const f of files) {
    if (f === 'llms.txt')
      out.push({
        path: '/llms.txt',
        segs: read(f)
          .split(/\n{2,}/)
          .map((t) => ({ text: normalize(t), where: 'llms.txt', ad: false, narrow: false })),
      });
    else if (/^feeds\/.+\.xml$/.test(f)) out.push({ path: `/${f}`, segs: xmlSegments(read(f)) });
    else if (f.endsWith('.pdf')) {
      const pages = await pdfPagesOf(join(ctx.dist, f));
      out.push({
        path: `/${f}`,
        pdf: true,
        segs: pages ? pages.map((t, i) => ({ text: normalize(t), where: `стр. ${i + 1}`, ad: false, narrow: true })) : null,
      });
    }
  }
  const og = join(SITE_DIR, 'scripts/media/og.config.mjs');
  if (existsSync(og)) {
    const mod = await import(og);
    const segs = [];
    walkJson(mod.default ?? mod, (o) => {
      for (const [k, v] of Object.entries(o))
        if (typeof v === 'string' && /\p{L}/u.test(v)) segs.push({ text: normalize(v), where: `og.config ${k}`, ad: false, narrow: true });
    });
    out.push({ path: 'scripts/media/og.config.mjs', segs });
  } else
    out.push({ path: 'scripts/media/og.config.mjs', segs: null, missing: 'media ещё не сдала входы OG (scripts/media/og.config.mjs)' });
  return out;
}

/** [ad] и [one-price] по файлам */
export function checkFiles(list, r) {
  for (const f of list) {
    if (!f.segs) {
      r.warn('ad', f.path, f.missing ?? 'pdftotext не найден — PDF не проверен (brew install poppler)');
      continue;
    }
    for (const s of f.segs) {
      for (const h of adHits(s.text)) r.add('ad', f.path, `«${h.m}» (${s.where}): ${around(s.text, h.at, h.m.length)}`);
      for (const h of oneHits(s.text)) r.add('one-price', f.path, `«${h.m}» (${s.where})`);
    }
  }
}

// ═════════ гейт ═════════

/** Гейт целиком: ctx.dist — сборка, ctx.legal — loadLegal() */
export async function run(ctx, only = []) {
  const r = new Report(only);
  const site = loadSite(ctx.dist);
  for (const p of site.pages) checkPage(p, ctx, r);
  checkFiles(await fileSegments(ctx, site.files), r);
  return { pages: site.pages.length, files: site.files.length, errors: r.errors, warnings: r.warnings };
}

/** Контекст: seo-assert (published, templates, режим) + юр. данные */
export async function legalContext(o) {
  const ctx = await loadContext({ ...o, data: false });
  return { ...ctx, legal: await loadLegal(o.root) };
}

if (import.meta.main) {
  const args = cliArgs(process.argv.slice(2));
  const o = gateOptions(args);
  if (distMissing('lint-ads', o.dist)) process.exit(1);
  const ctx = await legalContext({ ...o, root: args.root ? resolve(String(args.root)) : SITE_DIR });
  const res = await run(ctx, o.only);
  process.exit(finish('lint-ads', res, args, `${res.pages} страниц, ${res.files} файлов`));
}
