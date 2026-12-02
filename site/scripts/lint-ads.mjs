#!/usr/bin/env node
// Юр.-гейт рекламы по dist (SPEC §6.5; 70 §70.3.6, §70.6, §70.8, §70.10.3, §70.15.6; D11, D80–D86, D89, D105) и общий
// разбор текста страниц для lint-content и pdf-check. usage:
//   node scripts/lint-ads.mjs [--dist dist-audit] [--mode open|closed|prod] [--zone <z>] [--only код,код] [--json f] [--quiet]
//                             [--root <site/>] [--demo true|false]
//   --root — site/ рабочей копии, чья сборка проверяется: каталог, published(), templates.json, манифест медиа, входы OG.
// Вывод — как у seo-assert: «✗ [код] /путь/: суть» — ошибка, «△ …» — предупреждение (шаблон pending, D112; файл чужой
// зоны не сдан); exit 1 — есть ошибки; --only с неизвестным кодом — exit 2.
// Правила: [ad] (AD_RE вне [data-ad]: текст блока целиком — разметка его не режет; alt/title/aria-*/placeholder/value
//   кнопок, meta, <title>, JSON-LD, llms.txt, фиды, входы OG) [one-price] [ad-dom] [offers] [legal-zhk] [price-attr]
//   [concept] [concept-totals] [presale] [built] [forms-consent] [demo-first] [ai-badge] [ai-alt] [demo-links] [agent].
// PDF — одним гейтом здесь же: qa/pdf-check (колонтитул, мета, размер, noindex) и правила обоих линтеров по тексту страниц.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import picomatch from 'picomatch';
import {
  EPOCH_DEFAULT,
  PRICE_RE,
  Report,
  SITE_DIR,
  adHits,
  areaOf,
  around,
  cliArgs,
  closest,
  descendants,
  distMissing,
  find,
  findAll,
  finish,
  gateOptions,
  hasClass,
  hits,
  inTemplate,
  importFrom,
  internalPath,
  loadContext,
  loadStubs,
  loadSite,
  normalize,
  oneHits,
  onlyGuard,
  parseXml,
  pendingOf,
  siteFooter,
  stubOf,
  walkJson,
  xtext,
  exitFlushed,
} from './seo-assert.mjs';

// ═════════ нормализация и регулярки 70 §70.8 — в seo-assert.mjs (общая библиотека гейтов, без цикла импортов) ═════════

export { AD_RE, AD_WHITELIST, LB as B, RB as E, ONE_PRICE_RE, PRICE_RE, adHits, around, hits, normalize, oneHits } from './seo-assert.mjs';
// заглушки D125 — в общей библиотеке: их видят и lint-ads, и «одна правда» seo-assert (PlanCard, ZhkCard)
export { STUB_ROOTS, loadStubs, stubOf } from './seo-assert.mjs';

/** Коды lint-ads (--only сверяется с ними); pdf-* и правила lint-content — PDF через qa/pdf-check */
export const CODES = ['ad', 'one-price', 'ad-dom', 'offers', 'legal-zhk', 'price-attr', 'concept', 'concept-totals', 'presale', 'built', 'forms-consent', 'forms-no-pii-url', 'demo-first', 'ai-badge', 'ai-alt', 'demo-links', 'agent', 'pdf-size', 'pdf-footer', 'pdf-meta', 'pdf-noindex', 'pdf-docs', 'pdf-tools', 'ban', 'ctx', 'd37', 'review', 'latin', 'caps', 'bang', 'yo', 'date-text']; // prettier-ignore

// ═════════ сегменты текста страницы (общие для lint-ads, lint-content, pdf-check) ═════════

/** Строчные (phrasing) элементы HTML: сегмент не режут — «ставка от<br>6 %» и «ПСК <svg/> 6,3 %» читаются целиком */
const INLINE = new Set([
  'a', 'abbr', 'audio', 'b', 'bdi', 'bdo', 'br', 'button', 'canvas', 'cite', 'code', 'data', 'del', 'dfn', 'em', 'embed', 'i',
  'iframe', 'img', 'input', 'ins', 'kbd', 'label', 'map', 'mark', 'math', 'meter', 'nobr', 'object', 'output', 'picture',
  'progress', 'q', 'ruby', 'rp', 'rt', 's', 'samp', 'slot', 'small', 'span', 'strong', 'sub', 'sup', 'svg', 'time', 'u',
  'var', 'video', 'wbr',
]); // prettier-ignore
/** Строчные, которые на экране — пробел (перевод строки, картинка, поле, кнопка); wbr — только точка переноса */
const SPACED = new Set(['br', 'img', 'input', 'button', 'svg', 'math', 'meter', 'progress', 'video', 'audio', 'canvas', 'embed', 'iframe', 'object']); // prettier-ignore
const NO_TEXT = new Set(['script', 'style', 'head']);
const has = (n, a) => n.attrs[a] !== undefined;
/** Флаги сегмента */
export const FLAGS = ['ad', 'price', 'code', 'guide', 'tpl', 'vh'];

/** @typedef {{ text: string, node: any, ad: boolean, price: boolean, code: boolean, guide: boolean, tpl: boolean, vh: boolean }} Seg */

/**
 * Текст под узлом сегментами: подряд идущий текст одного блока. Шаблоны (`<template>`), `[hidden]`, `.vh`, `noscript`,
 * SVG `<text>` — входят: их покажут клон, дата или скринридер. Блоки режут сегмент всегда; смена флагов из `cut` — тоже
 * (по умолчанию все: `[price-attr]`, `[latin]` смотрят на флаги частей). Для `[ad]` и `[one-price]` — `adSegments()`:
 * режет только `ad`, иначе «Платёж <span data-price>от 45 000 ₽</span>/мес» прошёл бы по частям.
 * Флаги: ad — внутри [data-ad]; price — внутри [data-price]; code — <code>/<kbd>; guide — p/li внутри
 * article[data-kind="guide"]; tpl — внутри <template>; vh — подсказка скринридеру `.vh`. Флаги склеенного сегмента — его начала.
 * @param {any} root
 * @param {readonly string[]} [cut]
 * @returns {Seg[]}
 */
export function textSegments(root, cut = FLAGS) {
  /** @type {Seg[]} */
  const out = [];
  let buf = '';
  let cur = null;
  let node = root;
  const key = (f) => cut.map((k) => (f[k] ? 1 : 0)).join('');
  const flush = () => {
    const text = normalize(buf);
    if (text && cur) out.push({ text, node, ...cur });
    buf = '';
    cur = null;
  };
  const walk = (n, f, svg = false) => {
    for (const c of n.children) {
      if (typeof c === 'string') {
        if (!cur || key(cur) !== key(f)) {
          if (cur) flush();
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
      // внутри <svg> всё строчное: иконка в строке — пробел, подписи схемы — через пробел
      const block = !svg && !INLINE.has(c.tag);
      const space = svg || SPACED.has(c.tag);
      if (block) flush();
      if (space) buf += ' ';
      walk(c, g, svg || c.tag === 'svg');
      if (space) buf += ' ';
      if (block) flush();
    }
  };
  walk(root, { ad: false, price: false, code: false, guide: false, tpl: false, vh: false });
  flush();
  return out;
}
/** Сегменты для [ad] и [one-price]: блок целиком, режет только граница [data-ad] (70 §70.8 — область без [data-ad]) */
export const adSegments = (root) => textSegments(root, ['ad']);

/** Атрибуты с текстом: подпись, подсказка, озвучка (70 §70.8, §70.9) */
const TEXT_ATTRS = ['alt', 'title', 'aria-label', 'aria-description', 'aria-valuetext', 'placeholder'];
/** value кнопок-input — видимый текст (у <button> value не виден) */
const isButtonValue = (n) => n.tag === 'input' && /^(?:submit|button|reset)$/i.test(n.attrs.type ?? '');
/**
 * Атрибуты с текстом (alt, title, aria-label, aria-description, aria-valuetext, placeholder, value кнопок) в body и
 * meta[content], <title> в head
 * @returns {{ text: string, where: string, ad: boolean, narrow: boolean, node?: any }[]}
 */
export function attrSegments(p) {
  const out = [];
  for (const n of descendants(p.body)) {
    const ad = !!closest(n, (x) => has(x, 'data-ad'));
    const tpl = !!templateOf(n);
    for (const a of TEXT_ATTRS)
      if (n.attrs[a]) out.push({ text: normalize(n.attrs[a]), where: `${n.tag}[${a}]`, ad, tpl, narrow: true, node: n });
    if (isButtonValue(n) && n.attrs.value && /\p{L}/u.test(n.attrs.value))
      out.push({ text: normalize(n.attrs.value), where: `${n.tag}[value]`, ad, tpl, narrow: true, node: n });
  }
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

// ═════════ видимость и порядок узлов ═════════

/**
 * Почему узел не виден на экране (70 §70.2.2 п. 2); null — виден. Причины: `<template>` (клон — позже, в своём
 * контейнере), `[hidden]`, `aria-hidden`, `inert`, `display:none` и `visibility:hidden` в style, `.vh` (только скринридер),
 * `<noscript>` (с JS не рисуется), закрытый `<dialog>` и `[popover]`, закрытый `<details>` (кроме его `<summary>`),
 * предохранитель дат (D83) на эпоху сборки: `data-after` позже эпохи, `data-before` не позже. Печать прячет CSS — не причина.
 * `until` — предок, выше которого не смотрим: Dz видна вместе с ценой, если их общий контейнер скрыт целиком (диалог).
 * @param {any} n
 * @param {{ epoch?: string, until?: any }} [o]
 */
export function hiddenBy(n, { epoch = EPOCH_DEFAULT, until = null } = {}) {
  for (let p = n; p && p !== until; p = p.parent) {
    if (p.tag === 'template') return '<template>';
    if (p.tag === 'noscript') return '<noscript>';
    if (has(p, 'hidden')) return '[hidden]';
    if (p.attrs['aria-hidden'] === 'true') return 'aria-hidden';
    if (has(p, 'inert')) return 'inert';
    const style = p.attrs.style ?? '';
    if (/display\s*:\s*none/i.test(style)) return 'display:none';
    if (/visibility\s*:\s*(?:hidden|collapse)/i.test(style)) return 'visibility:hidden';
    if (hasClass(p, 'vh')) return '.vh';
    const after = p.attrs['data-after'];
    if (after && after.slice(0, 10) > epoch) return `data-after ${after} позже эпохи ${epoch}`;
    const before = p.attrs['data-before'];
    if (before && before.slice(0, 10) <= epoch) return `data-before ${before} не позже эпохи ${epoch}`;
    if (p.tag === 'dialog' && !has(p, 'open')) return 'закрытый <dialog>';
    if (has(p, 'popover')) return '[popover]';
    if (p.tag === 'details' && p !== n && !has(p, 'open') && !closest(n, (x) => x.tag === 'summary' && x.parent === p))
      return 'закрытый <details>';
  }
  return null;
}
/** Скрыт до события, а не навсегда: клон шаблона, диалог, поповер, дата предохранителя (D83) — сама Dz там не ошибка */
export const hiddenForNow = (why) =>
  why === '<template>' || why === 'закрытый <dialog>' || why === '[popover]' || /^data-(?:after|before) /.test(why ?? '');
/** Наименьший общий предок двух узлов */
export function commonAncestor(a, b) {
  const up = new Set();
  for (let p = a; p; p = p.parent) up.add(p);
  for (let p = b; p; p = p.parent) if (up.has(p)) return p;
  return null;
}
const templateOf = (n) => closest(n, (x) => x.tag === 'template');
/** Порядок узлов документа: node → номер */
function orderOf(root) {
  const m = new Map();
  let i = 0;
  for (const n of descendants(root)) m.set(n, i++);
  return (n) => m.get(n) ?? -1;
}

// ═════════ данные (data, core) ═════════

/** @typedef {{ id: string, projectId: string, n: number, saleState: string, developerName: string, commercialName: string, declarationUrl: string | null, rve: { number: string, date: string } | null }} Queue */

/**
 * Контекст юр.-гейтов из данных data (§7.3 А) рабочей копии root: очереди, ЖК, акции, агент, суммы, манифест медиа,
 * заглушки чужих зон (D125; zone — чья сборка)
 */
/** @param {string} [root] @param {string} [zone] */
export async function loadLegal(root = SITE_DIR, zone = undefined) {
  const idx = await importFrom(root, 'src/lib/catalog/indexes.ts');
  const { getCatalog } = await importFrom(root, 'src/lib/catalog/load.ts');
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
  const presale = new Set(cat.phases.filter((p) => p.saleState === 'presale').map((p) => p.id));
  const conceptBuildings = new Set(cat.buildings.filter((b) => concept.has(b.phaseId)).map((b) => b.id));
  /** Очередей у ЖК всего (с concept): «{n}-я очередь», если у ЖК есть очередь вне блока (70 §70.3.3) */
  const projectPhases = new Map(cat.projects.map((p) => [p.id, cat.phases.filter((ph) => ph.projectId === p.id).length]));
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
    value: o.discount?.value,
  }));
  const ref = [];
  walkJson(cat.market.reference ?? {}, (o) => {
    for (const v of Object.values(o)) if (typeof v === 'number') ref.push(v);
  });
  // очереди страниц T07 (планировка) и T08 (лот): presale — без рассрочки, built — только ипотека (70 §70.3.1)
  const lotQueue = new Map(cat.lots.map((l) => [l.id, l.phaseId]));
  const planQueues = new Map();
  for (const l of cat.lots) {
    if (l.kind !== 'apartment' && l.kind !== 'townhouse') continue; // коммерция, паркинг — без планировок T07
    const fp = idx.lotView(l, cat).plan?.floorPlanId;
    if (fp) planQueues.set(fp, new Set([...(planQueues.get(fp) ?? []), l.phaseId]));
  }
  return {
    asOf: cat.asOf,
    queues,
    concept,
    presale,
    conceptBuildings,
    conceptLots: new Set(cat.lots.filter((l) => concept.has(l.phaseId)).map((l) => l.id)),
    presaleLots: new Set(cat.lots.filter((l) => presale.has(l.phaseId)).map((l) => l.id)),
    projectPhases,
    zhk,
    totals,
    offers,
    agent: cat.company.legal.name,
    developers: cat.developers.filter((d) => d.id !== 'gk').map((d) => d.legalName),
    reference: ref,
    lotQueue,
    planQueues,
    manifest: loadManifest(root),
    stubs: loadStubs(root, zone),
    root,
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

// ═════════ Dz: своя копия шаблонов А–Г 70 §70.3.3 по QueueLegal (гейт не проверяет core его же zhkText()) ═════════

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
/** {date:text}: «20 декабря 2022» (« года» — по решению ядра, сверка его не различает) */
export const dateText = (iso) => {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};
const nth = (n) => `${n}-я очередь`;
/**
 * Текст Dz по очередям блока (70 §70.3.3): А — один строящийся ЖК, Б — несколько, В — сданный, Г — Б + сданные.
 * «{n}-я очередь» — если у ЖК есть очередь вне блока (ВЛ — всегда: vl-2 в concept); в А — «Застройщик (1-я очередь)».
 * line — `<Disclaimer variant="line">` (D139 п. 8): вместо А строка «{застройщик} · проектная декларация — …»; Б–Г — как есть
 * @param {Queue[]} qs — очереди в порядке data-queues
 * @param {{ demo?: boolean, phasesOf: (projectId: string) => number, line?: boolean }} o
 */
export function zhkTextExpected(qs, { demo = true, phasesOf, line = false }) {
  const live = qs.filter((q) => q.saleState !== 'built');
  const built = qs.filter((q) => q.saleState === 'built');
  const tail = demo ? ' (демо: юрлица вымышлены)' : '';
  const by = Map.groupBy(live, (q) => q.projectId);
  const builders = [...by.values()].map((list) => {
    const q = list[0];
    return { q, queue: phasesOf(q.projectId) > list.length && list.length === 1 ? nth(q.n) : null };
  });
  if (builders.length === 1 && !built.length) {
    const { q, queue } = builders[0];
    // variant="line" (D139 п. 8, #cell-preview): «{застройщик} · проектная декларация — на наш.дом.рф ↗» одной строкой
    if (line) return `${q.developerName} · проектная декларация — на наш.дом.рф ↗${tail}`;
    return `Застройщик${queue ? ` (${queue})` : ''} — ${q.developerName}. Проектная декларация — на наш.дом.рф ↗${tail}.`;
  }
  const parts = [];
  if (builders.length) {
    const list = builders.map(({ q, queue }) => `${q.developerName} (ЖК «${q.commercialName}»${queue ? `, ${queue}` : ''})`).join(', ');
    parts.push(`Застройщики: ${list}. Проектные декларации — на наш.дом.рф ↗${tail}.`);
  }
  if (built.length) {
    const byZhk = Map.groupBy(built, (q) => q.commercialName);
    if (!builders.length && byZhk.size === 1) {
      const dev = built[0].developerName;
      if (built.length === 1) {
        const q = built[0];
        parts.push(`Продавец — ${dev}. Дом введён в эксплуатацию ${dateText(q.rve?.date)}, разрешение № ${q.rve?.number}.`);
      } else {
        const rows = built.map((q) => `${nth(q.n)} — ${dateText(q.rve?.date)}, разрешение № ${q.rve?.number}`).join('; ');
        parts.push(`Продавец — ${dev}. Дома введены в эксплуатацию: ${rows}.`);
      }
    } else {
      const rows = [...byZhk].map(([name, list]) => {
        const nums = list.map((q) => `№ ${q.rve?.number}`).join(', ');
        return `ЖК «${name}» — продавец ${list[0].developerName}, введён в эксплуатацию, ${list.length > 1 ? 'разрешения' : 'разрешение'} ${nums}`;
      });
      parts.push(`Готовые дома: ${rows.join('; ')}.`);
    }
  }
  return parts.join(' ');
}
/** Сверка Dz: нормализация 70 §70.8, пробелы у «↗» и « года» после даты не различаем */
export const canonDz = (s) =>
  normalize(s)
    .replace(/\s*↗\s*/gu, '↗')
    .replace(/(\d{4}) года/gu, '$1')
    .replace(/\s+([.,;:)])/gu, '$1')
    .replace(/\(\s+/gu, '(');

/**
 * Нарушения текста Dz (70 §70.3.3, §70.3.6 «побуквенно»): лишний застройщик, ИНН/ОГРН, текст ≠ шаблону
 * @param {string} text — видимый текст Dz (без `.vh`)
 * @param {Queue[]} queues
 * @param {{ demo?: boolean, phasesOf: (projectId: string) => number, developers?: string[], line?: boolean }} o
 */
export function zhkIssues(text, queues, o) {
  const t = normalize(text);
  const out = [];
  const own = new Set(queues.map((q) => normalize(q.developerName)));
  for (const d of o.developers ?? [])
    if (!own.has(normalize(d)) && t.includes(normalize(d))) out.push(`лишний застройщик «${d}» — не из data-queues`);
  if (/ИНН|ОГРН/u.test(t)) out.push('ИНН/ОГРН в оговорке (D32)');
  const a = canonDz(t);
  const b = canonDz(zhkTextExpected(queues, o));
  if (a !== b) {
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    const cut = (s) => `${i > 30 ? '…' : ''}${s.slice(Math.max(0, i - 30), i + 50)}${s.length > i + 50 ? '…' : ''}`;
    out.push(`текст ≠ шаблону 70 §70.3.3: «${cut(a)}» ≠ «${cut(b)}»`);
  }
  return out;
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
const live = (n) => !templateOf(n);
const isDz = (n) => n.attrs['data-disclaimer'] === 'zhk';
const LEGAL_FREE = picomatch(['/pravovaya-informaciya/**', '/vladelcam/'], { dot: true });
const LOT_T = new Set(['T07', 'T08', 'T08t']);
const SUMMARY_T = new Set(['T03', 'T04']); // «от X» ЖК вне карточек лотов и планировок
/** Шаблоны со сводкой портфеля в hero: T01, T02 (20 §20.6) */
const PORTFOLIO_T = new Set(['T01', 'T02']);
/**
 * D134 п. 7: в hero T02 — не Dz, а одна строка-указатель; оговорки — у карточек ЖК и в секции таблицы «Сравнение».
 * Строка без реквизитов: шаблоны А–Г (70 §70.3.3) к ней не применяются, сводку hero покрывают Dz проектов ниже
 */
export const T02_LINE = 'Застройщики, декларации и разрешения — у каждого проекта ниже';
const isT02Line = (n) => normalize(visibleTextIn(n)).trim().replace(/\.$/u, '') === T02_LINE;
/** Узел в hero страницы — секции (или header) с H1 <main> */
const inHero = (p, e) => {
  const h1 = p.main ? find(p.main, (n) => n.tag === 'h1' && !inTemplate(n)) : null;
  const sec = h1 ? closest(h1, (x) => x.tag === 'section' || x.tag === 'header') : null;
  return !!sec && !!closest(e, (x) => x === sec);
};
/** «от X» и «Цена со старта продаж от X» */
const FROM_RE = /^(?:Цена со старта продаж\s+)?от\s+\d/u;
const PHOTO = 'ИИ-изображение, не реальная съёмка';
const RENDER = 'Визуализация · ИИ';
const SMALL = 160; // кадр < 160 px — «ИИ» 12/16 (70 §70.15.3)
const BUILD_TEXT = 'В демо кадры стройки созданы нейросетью.';
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/**
 * Шаблоны, чьи клоны с ценой проверяет e2e/legal/clones.spec после наполнения (очередь и Dz): карточка лота (T15q,
 * избранное), шапка сравнения, сводка фильтра (T15q). Цена в прочем <template> — ✗ на интеграции
 */
export const E2E_CLONES = new Set(['tpl-lot-tile', 'tpl-cmp-h', 'tpl-flt-sum']);
/** Мессенджеры D84: MAX, ВК (vk.me и vk.com), Telegram; шаринг — SHARE */
const DEMO_LINK = /^tg:|(?:^|\/\/|\.)(?:max\.ru|vk\.me|vk\.com|t\.me|telegram\.me)\//i;
const SHARE = /(?:t|telegram)\.me\/share\/url|vk\.com\/share\.php/i;
/**
 * Поля ПДн формы заявки (152-ФЗ): телефон, почта, имя, ИНН — по name, type, autocomplete, inputmode, подписи, aria-label и
 * placeholder. name — по частям (user_phone, clientName, contact-email: части через -, _, ., [] и смену регистра)
 */
const PD_PART = new Set(['name', 'firstname', 'lastname', 'surname', 'middlename', 'patronymic', 'fio', 'fullname', 'phone', 'phonenumber', 'tel', 'telephone', 'mobile', 'contact', 'contacts', 'email', 'mail', 'inn', 'whatsapp', 'telegram', 'viber']); // prettier-ignore
/** @param {string} name */
export const pdName = (name) =>
  name
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z\d]+/)
    .some((x) => PD_PART.has(x.replace(/\d+$/, '')));
/**
 * Подпись поля ПДн — слово где угодно в подписи: «Ваш телефон», «Ваш номер», «Номер для связи», «Как к вам обращаться»,
 * мессенджеры («Номер WhatsApp», «Ник в Telegram»)
 */
const PD_LABEL =
  /(?<![\p{L}])(?:имя|фио|фамилия|отчество|телефон\p{L}*|ваш номер|номер (?:для связи|телефона|мобильного)|мобильн\p{L}*|[eе]-?m[aа][iі]l|[eе]?-?мейл|имейл|почт\p{L}*|электронн\p{L}* почт\p{L}*|контакт\p{L}*|инн|как (?:к вам )?(?:вас )?(?:обращаться|зовут)|как (?:с )?вам(?:и)? (?:связаться|позвонить|написать)|связаться с вами|для связи|способ связи|ник(?:нейм)?\p{L}{0,2}|username|логин|whats ?app|ватсап|вотсап|вацап|telegram|телеграм\p{L}*|viber|вайбер\p{L}*|мессенджер\p{L}*)(?![\p{L}])/iu;
/** Цифра номера или место маски («+7 (___) ___-__-__», «+7 (9xx) …») */
const PD = String.raw`[\d_xXх•*]`;
/**
 * Номер телефона в подсказке (ревью r3·10.11): «+7» или «8» и 10 цифр или мест маски группами 3-3-2-2 («+7 (999) 123-45-67»,
 * «8 916 123 45 67», «+7 (___) ___-__-__») или голое «+7» / «+7 (» — поле телефона при любом type; цена («8 950 000»,
 * «89000», «+7 000 ₽») — не номер
 */
const PHONE_HINT = new RegExp(
  String.raw`(?:^|[^\d\p{L}+])(?:\+7|8)[\s(‐–-]*${PD}{3}[\s)‐–-]*${PD}{3}[\s‐–-]*${PD}{2}[\s‐–-]*${PD}{2}(?![\d₽])|^\s*\+7[\s(]*$`,
  'u',
);
/** Ник мессенджера в подсказке: «@username», «@ivan» — поле контакта */
const HANDLE_HINT = /^\s*@[\p{L}\d_]/u;
/**
 * Поле autocomplete с ПДн — любой токен (HTML: перед именем поля идут section-*, shipping/billing, home/work/mobile/fax —
 * они сами в список не входят: «section-x tel», «billing tel» — телефон)
 */
const AC_PD = /^(?:name|given-name|family-name|additional-name|honorific-prefix|honorific-suffix|nickname|tel(?:-[a-z-]+)?|email|impp)$/;
/** @param {string} ac */
export const acPd = (ac) =>
  ac
    .toLowerCase()
    .split(/\s+/)
    .some((t) => AC_PD.test(t));
/** <label for> документа по id — один проход на документ */
const labelsFor = new WeakMap();
/** Подпись поля: обёртка <label> или <label for=id> в документе */
const labelOf = (x) => {
  const wrap = closest(x, (l) => l.tag === 'label');
  if (wrap) return wrap;
  if (!x.attrs.id) return null;
  let root = x;
  while (root.parent) root = root.parent;
  let m = labelsFor.get(root);
  if (!m) {
    m = new Map(findAll(root, (l) => l.tag === 'label' && !!l.attrs.for).map((l) => [l.attrs.for, l]));
    labelsFor.set(root, m);
  }
  return m.get(x.attrs.id) ?? null;
};
/** Поле телефона или почты по type или inputmode (у input и textarea) */
export const isContactField = (x) =>
  (x.tag === 'input' && /^(?:tel|email)$/i.test(x.attrs.type ?? '')) ||
  ((x.tag === 'input' || x.tag === 'textarea') && /^(?:tel|email)$/i.test(x.attrs.inputmode ?? ''));
/**
 * Поле ПДн (152-ФЗ): контакт (type, inputmode), name по частям, autocomplete (с префиксами section-*, billing…), подпись,
 * aria-label и placeholder (слово ПДн или номер «+7 …»). type=search — тоже по этим признакам: «поиск» с подписью
 * «Ваш телефон» уносит телефон в URL (ревью r2·10.11)
 */
export const isPdField = (x) => {
  if (x.tag !== 'input' && x.tag !== 'textarea') return false;
  const type = (x.attrs.type ?? '').toLowerCase();
  if (x.tag === 'input' && ['hidden', 'checkbox', 'radio', 'submit', 'button', 'reset', 'image', 'range', 'file', 'color'].includes(type))
    return false;
  if (isContactField(x)) return true;
  if (pdName(x.attrs.name ?? '')) return true;
  if (acPd(x.attrs.autocomplete ?? '')) return true;
  const label = labelOf(x);
  const said = [
    label &&
      textSegments(label)
        .filter((s) => !s.vh)
        .map((s) => s.text)
        .join(' '),
    x.attrs['aria-label'],
    x.attrs.placeholder,
  ];
  return said.some((t) => !!t && (PD_LABEL.test(normalize(t)) || PHONE_HINT.test(normalize(t)) || HANDLE_HINT.test(normalize(t))));
};
/** Поиск: role=search у формы или поле type=search (регистр — любой) */
const isSearch = (f) => f.attrs.role === 'search' || !!find(f, (x) => x.tag === 'input' && (x.attrs.type ?? '').toLowerCase() === 'search');
/**
 * Форма заявки — один предикат для lint-ads и e2e (forms.spec): поле ПДн — всегда, и в поиске («поиск» снимается только
 * без признаков ПДн); иначе скрытые lead или consent_*, кроме поиска
 */
export const isLeadForm = (f) =>
  f.tag === 'form' &&
  (!!find(f, isPdField) ||
    (!isSearch(f) && !!find(f, (x) => x.tag === 'input' && (x.attrs.name === 'lead' || /^consent_/.test(x.attrs.name ?? '')))));
/** Запросы без данных — не сеть: data:, blob:, about: */
const LOCAL_URL = /^(?:data|blob|about):/i;
/** Типы запросов, которые несут данные сами по себе: маяки и каналы (fetch и xhr — по методу, query и ПДн, как прочие) */
const DATA_TYPES = new Set(['ping', 'beacon', 'eventsource', 'websocket']);
/**
 * Запрос несёт данные (D84: демо-форма ничего не отправляет, 70 §70.10.1): метод ≠ GET (тело); ping, beacon, eventsource,
 * websocket; другой origin; любой query (у статики сборки его нет: пиксель `/px.gif?phone=…`, скрипт `/x.js?name=…` —
 * передача, ревью r3·10.11); значение ПДн теста в адресе (в пути, в любом кодировании) или в заголовке (cookie из JS).
 * GET своего origin без query и ПДн — шрифт, картинка, CSS после «спасибо», JSON каталога острова (fetch при загрузке:
 * e2e слушает сеть с goto) — не передача
 * @param {{ url: string, method: string, type: string, headers?: Record<string, string> }} req — Playwright: url(),
 *   method(), resourceType(), headers()
 * @param {string} origin — origin страницы
 * @param {string[]} [pii] — введённые тестом значения ПДн («9000000000», «test@example.ru»)
 */
export function carriesData(req, origin, pii = []) {
  if (LOCAL_URL.test(req.url)) return false;
  let u;
  try {
    u = new URL(req.url);
  } catch {
    return true;
  }
  let raw = req.url;
  try {
    raw = decodeURIComponent(req.url);
  } catch {
    /* битая кодировка — сверяем как есть */
  }
  /** Значение ПДн в строке: как есть или цифрами номера (разделители и «+7» не прячут его) */
  const leaks = (/** @type {string} */ s) => {
    const digits = s.replace(/\D/g, '');
    return pii.some((v) => !!v && (s.includes(v) || (/^\d{10,}$/.test(v) && digits.includes(v))));
  };
  let headers = '';
  try {
    headers = decodeURIComponent(Object.values(req.headers ?? {}).join('\n'));
  } catch {
    headers = Object.values(req.headers ?? {}).join('\n');
  }
  return (
    req.method.toUpperCase() !== 'GET' ||
    DATA_TYPES.has(req.type.toLowerCase()) ||
    u.origin !== origin ||
    u.search !== '' ||
    leaks(raw) ||
    leaks(headers)
  );
}
/** Порядок согласий в форме (70 §70.10.2): ПДн, реклама, клиент */
const CONSENT_ORDER = ['consent_pd', 'consent_ad', 'clientConsent'];
/** Подписи согласий 70 §70.10.3 (D86) побуквенно после нормализации; clientConsent — с именем агента */
export const CONSENT_TEXT = {
  consent_pd: () => 'Даю согласие на обработку персональных данных',
  consent_ad: () => 'Даю согласие получать рекламу и предложения по телефону, в СМС, письмах и мессенджере',
  clientConsent: (agent) => `Клиент разрешил передать его имя и телефон ${agent} для фиксации`,
};

/** Правила одной страницы */
export function checkPage(p, ctx, r) {
  const pend = pendingOf(ctx, p.t, p.path);
  const L = ctx.legal;
  const stubs = ctx.integrated ? [] : (L?.stubs ?? []);
  /** node — где нарушение (внутри заглушки чужой зоны — △, D125); why — своя причина △ */
  const add = (rule, msg, node = null, why = null) => r.add(rule, p.path, msg, pend ?? why ?? stubOf(node, stubs, p.t));
  const segs = textSegments(p.body);
  const ld = ldSegments(p.ld);
  if (r.on('ad') || r.on('one-price')) adRules(p, add, ld);
  if (r.on('ad-dom')) adDom(p, add);
  if (r.on('offers')) offerRules(p, ctx, add, segs);
  if (r.on('legal-zhk') && L) legalZhk(p, ctx, add);
  if (r.on('price-attr')) priceAttr(p, add, segs, L);
  if (r.on('concept')) conceptRules(p, add, ld, L);
  if (r.on('concept-totals') && L) conceptTotals(p, add, L);
  if (r.on('presale') && L) presaleRules(p, ctx, add, L);
  if (r.on('built')) builtRules(p, ctx, add, L);
  if (r.on('forms-consent')) formsConsent(p, ctx, add);
  if (r.on('forms-no-pii-url')) formsNoPiiUrl(p, add);
  if (r.on('demo-first') && ctx.demo) demoFirst(p, add);
  if ((r.on('ai-badge') || r.on('ai-alt')) && L) aiRules(p, ctx, add, L);
  if (r.on('demo-links') && ctx.demo) demoLinks(p, add);
  if (r.on('agent') && L) agentRules(p, add, segs, L);
}

/** [ad] и [one-price]: вне [data-ad] — текст блока целиком, атрибуты, JSON-LD */
function adRules(p, add, ld) {
  const all = [...adSegments(p.body), ...attrSegments(p), ...ld];
  for (const s of all) {
    if (s.ad) continue;
    const where = s.where ? ` (${s.where})` : '';
    for (const h of adHits(s.text)) add('ad', `«${h.m}» вне [data-ad]${where}: ${around(s.text, h.at, h.m.length)}`, s.node);
    for (const h of oneHits(s.text)) add('one-price', `«${h.m}» — вторая цена или скидка за способ оплаты${where}`, s.node);
  }
}

/** [ad-dom] (D85, 70 §70.4.1–§70.4.2, §70.5): один [data-ad="mortgage"]; части; T03 и T16 «под семейную» — без [data-ad] */
function adDom(p, add) {
  const ads = findAll(p.body, (n) => has(n, 'data-ad') && live(n));
  const mort = ads.filter((n) => n.attrs['data-ad'] === 'mortgage');
  if (mort.length > 1) add('ad-dom', `[data-ad="mortgage"] × ${mort.length} (один на странице, D85 п. 2)`, mort[1]);
  if (p.t === 'T03' && mort.length) add('ad-dom', 'на T03 калькулятора и [data-ad] нет (D85 п. 4)');
  if (p.path === '/kvartiry/pod-semeynuyu-ipoteku/' && ads.length) add('ad-dom', 'T16 «под семейную ипотеку» — без [data-ad] (D85 п. 5)');
  for (const a of ads) {
    const kind = a.attrs['data-ad'];
    if (!['mortgage', 'installment', 'offer'].includes(kind))
      add('ad-dom', `[data-ad="${kind}"] вне канона (mortgage·installment·offer)`, a);
    if (kind === 'mortgage' || kind === 'installment') {
      for (const part of ['ad-head', 'ad-body']) {
        const n = findAll(a, (x) => hasClass(x, part) && live(x)).length;
        if (n !== 1) add('ad-dom', `[data-ad="${kind}"]: .${part} × ${n} (ровно одна, 70 §70.2.2 п. 6)`, a);
      }
      if (a.tag !== 'section' || !['raschet', 'rassrochka'].includes(a.attrs.id))
        add('ad-dom', `[data-ad="${kind}"] — не section#raschet/#rassrochka (<${a.tag}${a.attrs.id ? `#${a.attrs.id}` : ''}>)`, a);
    }
    if (kind === 'mortgage') {
      const first = textSegments(a).find((s) => !s.tpl && /\d/.test(s.text));
      if (first && !closest(first.node, (x) => hasClass(x, 'ad-psk') || hasClass(x, 'ad-psk-calc')))
        add('ad-dom', `первая цифра в [data-ad="mortgage"] — не в .ad-psk: «${first.text.slice(0, 60)}»`, a);
      const warns = findAll(a, (x) => hasClass(x, 'ad-warn') && live(x)).length;
      if (warns !== 2) add('ad-dom', `[data-ad="mortgage"]: .ad-warn × ${warns} (две полосы ч. 2.1, 3.1 ст. 28, 70 §70.4.4)`, a);
    }
  }
}

/** [offers] (70 §70.6, §70.8): offer и data-end; T20 — мета без цифр, H1, срок, <dl>, организатор, условия; чипы; истёкшие */
function offerRules(p, ctx, add, segs) {
  const L = ctx.legal;
  for (const a of findAll(p.body, (n) => n.attrs['data-ad'] === 'offer' && live(n))) {
    const n = findAll(a, (x) => x.attrs['data-disclaimer'] === 'offer').length;
    if (n !== 1) add('offers', `[data-ad="offer"]: оговорок offer × ${n} (одна, 70 §70.2.2 п. 6)`, a);
    if (!a.attrs['data-end']) add('offers', '[data-ad="offer"] без data-end (70 §70.6.3)', a);
  }
  if (p.t === 'T20') {
    const meta = [['<title>', p.title], ['description', p.description], ['og:title', p.meta('og:title')], ['og:description', p.meta('og:description')], ['H1', p.h1]]; // prettier-ignore
    for (const [k, v] of meta) if (v && /[\d%]/u.test(v)) add('offers', `${k} акции с цифрой или «%»: «${normalize(v)}»`);
    const o = L?.offers.find((x) => x.id === p.params.slug);
    if (L && !o) add('offers', `акции «${p.params.slug}» нет в publishedOffers() — страница T20 без правил в данных`);
    if (o) {
      const all = textIn(p.main ?? p.body);
      const day = (iso) => `${escape(dateText(iso))}(?: года)?`;
      if (normalize(p.h1) !== normalize(o.title)) add('offers', `H1 ≠ title акции «${o.title}»`);
      // «Организатор — {СЗ}» (offer) или строка <dl> «Организатор»: имя СЗ в Dz — не организатор
      if (!new RegExp(`Организатор\\s*(?:—\\s*)?${escape(normalize(o.organizer))}`, 'u').test(all))
        add('offers', `нет организатора «${o.organizer}»`);
      if (!all.includes(normalize(o.conditions).slice(0, 80))) add('offers', 'нет условий акции (conditions)');
      if (!new RegExp(`Действует до ${day(o.end)}`, 'u').test(all)) add('offers', `нет «Действует до ${dateText(o.end)}» (70 §70.6.3)`);
      // статус (D134 п. 4, 70 §70.6.4): «Начнётся {start:text}» — не «Акция начнётся»; «Акция завершилась {end:text}» — без точки
      if (o.start > ctx.epoch && !new RegExp(`(?<!Акция )Начн[её]тся ${day(o.start)}`, 'u').test(all))
        add('offers', `акция ещё не началась: нет «Начнётся ${dateText(o.start)}» (70 §70.6.4, D134 п. 4)`);
      if (/Акция начн[её]тся/iu.test(all)) add('offers', '«Акция начнётся …» — по D134 п. 4 статус «Начнётся {start:text}»');
      // « года» — необязательный, но без отката на точку: «… 2027 года.» не проходит как «… 2027» + « года.»
      const ended = new RegExp(`^Акция завершилась ${escape(dateText(o.end))}(?: года(?!\\.)|(?! года)(?!\\.))`, 'u');
      for (const m of all.matchAll(/Акция завершилась/gu)) {
        const rest = all.slice(m.index);
        if (!ended.test(rest)) add('offers', `«${rest.slice(0, 48)}» ≠ «Акция завершилась ${dateText(o.end)}» без точки (D134 п. 4)`);
      }
      const dl = find(p.main ?? p.body, (n) => n.tag === 'dl');
      const row = find(dl, (n) => n.tag === 'dt' || n.tag === 'dd');
      if (!row || !/^Размер/u.test(textIn(row))) add('offers', '<dl> акции: первая строка — «Размер — …» (70 §70.6.3)');
      else if (o.value !== undefined && !new RegExp(`(?<![\\d,])${o.value}\\s?%`, 'u').test(textIn(dl)))
        add('offers', `<dl> акции: «Размер» без ${o.value} % (70 §70.6.3)`);
      if (dl && !(new RegExp(day(o.start), 'u').test(textIn(dl)) && new RegExp(day(o.end), 'u').test(textIn(dl))))
        add('offers', `<dl> акции: срок без ${dateText(o.start)} и ${dateText(o.end)} (start, end — 70 §70.6.3)`);
    }
  }
  for (const s of segs) {
    if (s.ad || p.t === 'T20') continue;
    if (/^[−-]\s?\d+\s?%/u.test(s.text) && /·/u.test(s.text)) {
      const a = closest(s.node, (x) => x.tag === 'a');
      const href = a ? internalPath(a.attrs.href ?? '', p.path, ctx.site) : null;
      if (!a || !/^\/akcii\/[^/]+\/$/.test(href ?? '') || !a.attrs['data-end'])
        add('offers', `чип акции без ссылки на правила и data-end: «${s.text}» (ст. 9, 70 §70.6.3)`, s.node);
    }
  }
  for (const n of findAll(p.body, (x) => has(x, 'data-end')))
    for (const end of attrList(n, 'data-end'))
      if (end < ctx.epoch && p.t !== 'T20') add('offers', `data-end ${end} < ${ctx.epoch}: истёкшая акция вне T20`, n);
}

/** [legal-zhk] (70 §70.3.6, D89 п. 6–7): Dz — текст по шаблону, видима; блоки с ценой — Dz своих очередей рядом */
function legalZhk(p, ctx, add) {
  const L = ctx.legal;
  const epoch = ctx.epoch;
  const phasesOf = (id) => L.projectPhases?.get(id) ?? 1;
  // T02 (D134 п. 7): строка в hero вместо Dz; сводку hero покрывают Dz карточек и «Сравнения» вместе
  const t02 = p.t === 'T02' && p.main ? t02Hero(p, epoch) : null;
  if (t02?.missing) add('legal-zhk', t02.missing, t02.at);
  for (const dz of t02?.full ?? [])
    add('legal-zhk', 'полная Dz в hero T02 — там одна строка «…у каждого проекта ниже», Dz — у карточек и в «Сравнении» (D134 п. 7)', dz);
  for (const dz of findAll(p.body, (n) => isDz(n) && !(t02?.line && n === t02.line))) {
    const ids = attrList(dz, 'data-queues');
    if (!ids.length) {
      add('legal-zhk', 'Dz без data-queues', dz);
      continue;
    }
    const why = hiddenBy(dz, { epoch });
    if (why && !hiddenForNow(why))
      add('legal-zhk', `Dz «${ids.join(' ')}» скрыта (${why}) — оговорка не сворачивается (70 §70.2.2 п. 2)`, dz);
    const qs = ids.map((i) => L.queues.get(i));
    const bad = ids.filter((_, k) => !qs[k]);
    if (bad.length) {
      add('legal-zhk', `Dz: очереди ${bad.join(', ')} нет среди sale·presale·built (concept — никогда)`, dz);
      continue;
    }
    const line = /(?:^|\s)disclaimer--line(?:\s|$)/.test(dz.attrs.class ?? ''); // D139 п. 8
    for (const e of zhkIssues(visibleTextIn(dz), /** @type {Queue[]} */ (qs), { demo: ctx.demo, phasesOf, developers: L.developers, line }))
      add('legal-zhk', `Dz «${ids.join(' ')}»: ${e}`, dz);
    const link = find(dz, (n) => n.tag === 'a' && /наш\.дом\.рф/u.test(textIn(n)));
    const want = qs.find((q) => q?.declarationUrl)?.declarationUrl;
    if (want && !link) add('legal-zhk', `Dz «${ids.join(' ')}»: «наш.дом.рф» — не ссылка на declaration.url`, dz);
    if (want && link && link.attrs.href !== want) add('legal-zhk', `Dz: ссылка наш.дом.рф → ${link.attrs.href} ≠ ${want}`, dz);
    if (link && (!/(?:^|\s)noopener(?:\s|$)/.test(link.attrs.rel ?? '') || link.attrs.target !== '_blank'))
      add('legal-zhk', 'Dz: ссылка наш.дом.рф без rel="noopener" target="_blank" (70 §70.2.2 п. 5)', dz);
  }
  const blocks = findAll(p.body, (n) => has(n, 'data-price') || has(n, 'data-count') || n.attrs['data-intent'] === 'book');
  for (const e of blocks) {
    const what = has(e, 'data-price') ? '[data-price]' : has(e, 'data-count') ? '[data-count]' : '[data-intent="book"]';
    const area = areaOf(e);
    if ((area === 'header' || area === 'nav' || area === 'menu') && what !== '[data-intent="book"]')
      add('legal-zhk', `${what} в шапке, nav или #menu (D89 п. 6)`, e);
    if (area === 'footer') continue; // футер несёт свою Dz «Г»
    const holder = has(e, 'data-queue') ? e : closest(e.parent, (x) => has(x, 'data-queue')); // карточка несёт очередь за цену
    const want = holder ? attrList(holder, 'data-queue') : [];
    const tpl = templateOf(e);
    if (!want.length) {
      // клон <template>: очередь ставит JS при наполнении — шаблоны из E2E_CLONES проверяет clones.spec на клоне (△);
      // прочие (фильтры, квиз) не проверяет никто — △ до интеграции, на ней ✗ (ревью r2·10.11 P2-14)
      const id = tpl?.attrs.id ?? '?';
      const why = !tpl
        ? null
        : E2E_CLONES.has(id)
          ? `<template id="${id}">: очередь клона — e2e/legal/clones.spec после наполнения`
          : ctx.integrated
            ? null
            : `<template id="${id}">: клон вне e2e/legal/clones.spec — на интеграции ✗`;
      add(
        'legal-zhk',
        `${what} без data-queue: «${textIn(e).slice(0, 50)}»${tpl && !E2E_CLONES.has(id) ? ` (<template id="${id}">)` : ''}`,
        e,
        why,
      );
      continue;
    }
    // «от X» ЖК и счётчик ZhkCard — все продаваемые очереди ЖК (70 §70.3.6)
    const inZhkCard = !!closest(e, (x) => hasClass(x, 'zhk-card'));
    if ((what === '[data-price]' && FROM_RE.test(textIn(e))) || (what === '[data-count]' && inZhkCard)) {
      const zhkLevel =
        inZhkCard ||
        (SUMMARY_T.has(p.t ?? '') && !closest(e, (x) => has(x, 'data-lot') || hasClass(x, 'plan-card') || hasClass(x, 'lot-card')));
      const pid = L.queues.get(want[0])?.projectId;
      const z = zhkLevel && pid ? [...L.zhk.values()].find((x) => x.id === pid) : null;
      const miss = z ? z.queueIds.filter((q) => !want.includes(q)) : [];
      if (z && miss.length)
        add('legal-zhk', `«${textIn(e).slice(0, 30)}» ЖК ${z.slug}: в data-queue нет ${miss.join(', ')} (все продаваемые очереди)`, e);
    }
    // сводка портфеля T01/T02 — счётчик hero (секция с H1, 20 §20.6): все очереди в продаже (sale, built) — без одной
    // Dz не покрывает её лоты, а сводка молча считает меньше (ревью r3·10.11)
    if (what === '[data-count]' && PORTFOLIO_T.has(p.t ?? '') && !inZhkCard && inHero(p, e)) {
      const miss = [...L.queues.values()].filter((q) => (q.saleState === 'sale' || q.saleState === 'built') && !want.includes(q.id));
      if (miss.length)
        add(
          'legal-zhk',
          `сводка портфеля «${textIn(e).slice(0, 30)}»: в data-queue нет ${miss.map((q) => q.id).join(', ')} (все очереди в продаже)`,
          e,
        );
    }
    // сводка hero T02 при строке D134 п. 7 — Dz всех её очередей в <main> вместе (у карточек и в «Сравнении»)
    const summary = !!t02?.line && what === '[data-count]' && !inZhkCard && inHero(p, e);
    const scope = area === 'bar' || summary ? (p.main ?? p.body) : (closest(e.parent, isCard) ?? p.body);
    // Dz покрывает цену, если видна всякий раз, когда видна цена: скрытое выше их общего предка (шаблон, диалог) — общее
    const covers = (dz) => hiddenBy(dz, { epoch, until: commonAncestor(dz, e) }) === null;
    const dzs = findAll(scope, (n) => isDz(n) && n !== t02?.line && areaOf(n) !== 'footer' && covers(n));
    const got = new Set(dzs.flatMap((dz) => attrList(dz, 'data-queues')));
    const covered = summary ? want.every((q) => got.has(q)) : dzs.some((dz) => want.every((q) => attrList(dz, 'data-queues').includes(q)));
    if (!covered) {
      const where = summary
        ? '<main> (Dz карточек и «Сравнения», D134 п. 7)'
        : area === 'bar'
          ? 'странице (бар)'
          : scope === p.body
            ? 'странице'
            : `<${scope.tag}>`;
      add('legal-zhk', `${what} «${textIn(e).slice(0, 40)}» (${want.join(' ')}): нет видимой Dz с этими очередями в своей ${where}`, e);
    }
  }
  dzPlace(p, add, epoch);
}

/**
 * Hero T02 (D134 п. 7): видимая строка T02_LINE при сводке «{n} в продаже» в hero; полная Dz в hero — нарушение
 * @returns {{ line: any, missing: string | null, at: any, full: any[] }}
 */
function t02Hero(p, epoch) {
  const line = find(p.main, (n) => live(n) && inHero(p, n) && isT02Line(n) && !find(n, (c) => c !== n && isT02Line(c))) ?? null;
  const shown = line && hiddenBy(line, { epoch }) === null;
  const counts = findAll(p.main, (n) => has(n, 'data-count') && live(n) && inHero(p, n) && !closest(n, (x) => hasClass(x, 'zhk-card')));
  const missing =
    counts.length && !shown
      ? `сводка hero «${textIn(counts[0]).slice(0, 30)}»: ${line ? 'строка скрыта' : 'нет строки'} «${T02_LINE}» (D134 п. 7)`
      : null;
  const full = findAll(p.main, (n) => isDz(n) && n !== line && live(n) && inHero(p, n));
  return { line: shown ? line : null, missing, at: counts[0] ?? null, full };
}

/** Место Dz на /zhk/{slug}/** (D89 п. 7): первый блок — T07, T08, T08t сразу после цены, прочие — под H1 (до первого H2) */
function dzPlace(p, add, epoch) {
  if (!/^\/zhk\/[^/]+\//.test(p.path) || !p.main) return;
  const shown = (n) => live(n) && hiddenBy(n, { epoch }) === null && areaOf(n) === 'main';
  const priced = (n) => has(n, 'data-price') || has(n, 'data-count') || n.attrs['data-intent'] === 'book';
  if (!find(p.main, (n) => priced(n) && shown(n))) return;
  const ord = orderOf(p.main);
  const h1 = find(p.main, (n) => n.tag === 'h1' && live(n));
  if (!h1) return;
  const anchor = LOT_T.has(p.t ?? '') ? (find(p.main, (n) => has(n, 'data-price') && shown(n)) ?? h1) : h1;
  const h2 = findAll(p.main, (n) => n.tag === 'h2' && shown(n)).find((n) => ord(n) > ord(anchor));
  const first = findAll(p.main, (n) => isDz(n) && shown(n)).find((n) => ord(n) > ord(anchor));
  if (!first || (h2 && ord(first) > ord(h2)))
    add('legal-zhk', `нет Dz в первом блоке страницы (${anchor === h1 ? 'под H1' : 'сразу после цены'}, D89 п. 7)`);
}

/** [price-attr] (D105 п. 3): «… ₽» только в [data-price] и [data-ad]; новость и гайд с ценой или акцией — offer и Dz в конце */
function priceAttr(p, add, segs, L) {
  if (LEGAL_FREE(p.path)) return;
  const okAmount = (m) => {
    const v = normalize(m).replace(/\s/g, '');
    const n = Number(v.replace(/[^\d,.]/g, '').replace(',', '.')) * (/млн/.test(v) ? 1e6 : /тыс/.test(v) ? 1e3 : 1);
    return [2e6, 3e6, 10e6, 30e6, ...(L?.reference ?? [])].some((x) => Math.abs(x - n) < 1);
  };
  for (const s of segs) {
    if (s.ad || s.price) continue;
    for (const h of hits(s.text, PRICE_RE))
      if (!okAmount(h.m)) add('price-attr', `«${h.m.trim()}» вне [data-price] и [data-ad]: ${around(s.text, h.at, h.m.length)}`, s.node);
  }
  if (p.t !== 'T22' && p.t !== 'T23a') return;
  const art = find(p.main, (n) => n.tag === 'article') ?? p.main;
  if (!art) return;
  const promo =
    !!find(art, (n) => n.attrs['data-disclaimer'] === 'offer' || has(n, 'data-promo')) ||
    !!find(art, (n) => n.tag === 'a' && /^\/akcii\/[^/]+\/$/.test(n.attrs.href ?? ''));
  // цены лотов: [data-price] или «… ₽» вне [data-ad] (расчёт ипотеки в статье — своё раскрытие, D85 п. 6)
  const priced =
    !!find(art, (n) => has(n, 'data-price') && !closest(n, (x) => has(x, 'data-ad'))) ||
    textSegments(art).some((s) => !s.ad && hits(s.text, PRICE_RE).some((h) => !okAmount(h.m))); // константы закона — не цены
  if (!promo && !priced) return;
  const kids = art.children.filter((c) => typeof c !== 'string' && !['script', 'style', 'template'].includes(c.tag));
  const tail = kids.at(-1);
  const inTail = (pred) => !!tail && (pred(tail) || !!find(tail, pred));
  if (!inTail(isDz)) add('price-attr', `${promo ? 'новость с акцией' : 'текст с ценой'}: в конце нет Dz (D105 п. 3)`);
  if (promo && !inTail((n) => n.attrs['data-disclaimer'] === 'offer'))
    add('price-attr', 'новость с акцией: в конце нет <Disclaimer kind="offer"> (D105 п. 3)');
}

/** [concept] (70 §70.3.6, D82): concept-блок без цен, дат, лотов и Dz; лоты и JSON-LD без concept */
function conceptRules(p, add, ld, L) {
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
    if (find(c, isDz)) add('concept', 'в concept-блоке Dz');
    if (find(c, (n) => /waitlist/.test(n.attrs.class ?? '') || n.attrs.value?.startsWith('waitlist')))
      add('concept', 'в concept-блоке waitlist');
  }
  if (!L) return;
  for (const n of findAll(p.body, (x) => has(x, 'data-lot') || has(x, 'data-queue'))) {
    const lot = n.attrs['data-lot'];
    if (lot && L.conceptLots.has(lot)) add('concept', `лот concept-очереди ${lot}`);
    for (const q of attrList(n, 'data-queue')) if (L.concept.has(q)) add('concept', `data-queue="${q}" — concept-очередь`);
  }
  for (const s of ld)
    if ([...L.conceptLots].some((id) => s.text.includes(`/${id}`))) add('concept', `JSON-LD ссылается на лот concept-очереди (${s.where})`);
}

/** [concept-totals] (D82): на /zhk/{ЖК с concept}/**, T01, T02 — числа без concept-очередей */
function conceptTotals(p, add, L) {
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
}

/** Очереди страницы T07 (планировка) или T08/T08t (лот) по published().ctx; null — не такая страница */
function pageQueues(p, ctx, L) {
  const pub = ctx.pubs?.get(p.path);
  if (!pub || !L) return null;
  if (pub.ctx?.lot) {
    const q = L.lotQueue?.get(String(pub.ctx.lot));
    return q ? [q] : null;
  }
  if (pub.ctx?.plan) {
    const qs = L.planQueues?.get(String(pub.ctx.plan));
    return qs ? [...qs] : null;
  }
  return null;
}
/** Общее состояние очередей или null — разное */
const stateOf = (L, qs) => {
  const s = new Set(qs.map((q) => L.queues.get(q)?.saleState));
  return s.size === 1 ? [...s][0] : null;
};
const installmentOf = (p) => find(p.body, (n) => live(n) && (n.attrs['data-ad'] === 'installment' || n.attrs.id === 'rassrochka'));
const isPresaleQueue = (L, q) => L.queues.get(q)?.saleState === 'presale';

/** [presale] (70 §70.3.1, §70.3.6, D9): у очереди presale нет лотов, брони, рассрочки; у ЖК без продаж — выдачи и шахматки */
function presaleRules(p, ctx, add, L) {
  for (const z of L.zhk.values()) {
    if (!z.presale) continue;
    for (const a of p.anchors) {
      const ip = internalPath(a.href, p.path, ctx.site) ?? '';
      if (new RegExp(`^/zhk/${z.slug}/(?:kvartiry|shahmatka|kvartira|taunhaus)/`).test(ip)) add('presale', `ссылка на ${ip} у presale-ЖК`);
    }
  }
  for (const n of findAll(p.body, (x) => attrList(x, 'data-queue').some((q) => isPresaleQueue(L, q))))
    if (has(n, 'data-lot') || n.attrs['data-intent'] === 'book')
      add('presale', `${has(n, 'data-lot') ? 'лот' : 'бронь'} у presale-очереди ${attrList(n, 'data-queue').join(' ')}`, n);
  const qs = pageQueues(p, ctx, L);
  const inst = qs && stateOf(L, qs) === 'presale' ? installmentOf(p) : null;
  if (inst) add('presale', 'рассрочка у presale-очереди: в <Raschet> — только ипотека (70 §70.3.1)', inst);
}

/**
 * [built] (70 §70.3.6, §70.5): в блоках built нет «эскроу», «проектная декларация», «срок ввода»; рассрочки нет.
 * Блок — [data-queue-status="built"] и <main> страницы сданной очереди (T07, T08); вне блока — оговорки (Dz «Г» похожих
 * лотов законно называет декларации строящихся) и поддеревья с очередями не built (карточки похожих лотов ТЗ, ОЯ)
 */
function builtRules(p, ctx, add, L) {
  const scopes = findAll(p.body, (n) => n.attrs['data-queue-status'] === 'built');
  const qs = L ? pageQueues(p, ctx, L) : null;
  const built = !!qs && stateOf(L, qs) === 'built';
  if (built && p.main) scopes.push(p.main);
  const notBuilt = (x) =>
    !!L && [...attrList(x, 'data-queue'), ...attrList(x, 'data-queues')].some((q) => L.queues.get(q)?.saleState !== 'built');
  const off = (x) => x.attrs['data-disclaimer'] !== undefined || notBuilt(x) || (x.attrs['data-queue-status'] ?? 'built') !== 'built';
  /** Узел вне блока built: оговорка или чужая очередь между ним и корнем блока sc (включительно) */
  const outside = (n, sc) => {
    for (let x = n; x; x = x.parent) {
      if (off(x)) return true;
      if (x === sc) return false;
    }
    return false;
  };
  for (const sc of scopes) {
    const segs = textSegments(sc).filter((s) => !outside(s.node, sc));
    for (const re of [/эскроу/iu, /проектн\p{L}* деклараци/iu, /срок\p{L}* ввода/iu])
      for (const s of segs) {
        const m = re.exec(s.text);
        if (m) {
          add('built', `«${m[0]}» в блоке сданного дома`, s.node);
          break;
        }
      }
  }
  const inst = built ? installmentOf(p) : null;
  if (inst) add('built', 'рассрочка у сданного дома: только ипотека, «Условия рассрочки по ДКП — у менеджера» (70 §70.5)', inst);
}

/** [forms-consent] (D86, 70 §70.10.3): каждая форма с ПДн — два согласия по правилам */
function formsConsent(p, ctx, add) {
  const agent = ctx.legal?.agent;
  for (const f of findAll(p.body, isLeadForm)) {
    const id = formIdOf(f);
    const at = `форма ${id ?? '?'}${templateOf(f) ? ' (шаблон)' : ''}`;
    const E = (msg) => add('forms-consent', `${at}: ${msg}`, f);
    const boxes = findAll(f, (x) => x.tag === 'input' && /^consent_/.test(x.attrs.name ?? ''));
    const names = boxes.map((b) => b.attrs.name).sort();
    if (names.join() !== 'consent_ad,consent_pd') E(`согласия ${names.join(', ') || '—'} (нужны ровно consent_pd и consent_ad)`);
    const cc = find(f, (x) => x.tag === 'input' && x.attrs.name === 'clientConsent');
    for (const b of [...boxes, ...(cc ? [cc] : [])]) {
      if (b.attrs.type !== 'checkbox') E(`${b.attrs.name} — не checkbox`);
      if (has(b, 'checked')) E(`${b.attrs.name} отмечен по умолчанию`);
      const label = closest(b, (x) => x.tag === 'label') ?? findAll(f, (x) => x.tag === 'label' && x.attrs.for === b.attrs.id)[0];
      if (label && find(label, (x) => x.tag === 'a')) E(`ссылка внутри <label> ${b.attrs.name}`);
      const want = CONSENT_TEXT[b.attrs.name]?.(agent ?? '');
      const got = label ? visibleTextIn(label).replace(/\s*\*$/u, '') : '';
      if (want && (b.attrs.name !== 'clientConsent' || agent) && normalize(got) !== normalize(want))
        E(`подпись ${b.attrs.name} «${got || '—'}» ≠ «${want}» (70 §70.10.3, D86)`);
    }
    // порядок по DOM — ПДн, реклама, клиент (70 §70.10.2)
    const order = findAll(f, (x) => x.tag === 'input' && CONSENT_ORDER.includes(x.attrs.name ?? '')).map((x) => x.attrs.name);
    const want = CONSENT_ORDER.filter((n) => order.includes(n));
    if (order.join() !== want.join()) E(`порядок согласий ${order.join(' → ')} ≠ ${want.join(' → ')} (ПДн, реклама, клиент — 70 §70.10.2)`);
    const pd = boxes.find((b) => b.attrs.name === 'consent_pd');
    const ad = boxes.find((b) => b.attrs.name === 'consent_ad');
    if (pd && !has(pd, 'required')) E('consent_pd без required');
    const adNeed = id === 'subscribe' || id === 'waitlist';
    if (ad && has(ad, 'required') !== adNeed)
      E(`consent_ad ${adNeed ? 'без required' : 'с required'} (обязателен только в subscribe и waitlist)`);
    if (id === 'partner' && (!cc || !has(cc, 'required'))) E('нет обязательного clientConsent');
    const hrefs = findAll(f, (x) => x.tag === 'a').map((a) => a.attrs.href ?? '');
    for (const [doc, why] of [
      ['soglasie-pd', 'текст согласия на ПДн'],
      ['soglasie-reklama', 'текст согласия на рекламу'],
      ['politika', 'Политика у кнопки'],
    ])
      if (!hrefs.some((h) => h.includes(`/pravovaya-informaciya/${doc}/`))) E(`нет ссылки /pravovaya-informaciya/${doc}/ (${why})`);
    if (/Вы\s+принимаете\s+Политик/iu.test(textIn(f))) E('«Вы принимаете Политику» — нельзя');
    if (ctx.demo && !find(f, (x) => x.attrs['data-disclaimer'] === 'demo')) E('нет демо-строки «Это демо: заявка никуда не уйдёт.»');
  }
  // поле ПДн вне <form>: ни согласий, ни метода отправки не проверить (D86, 70 §70.10.5)
  for (const x of findAll(p.body, (n) => isPdField(n) && !closest(n, (y) => y.tag === 'form')))
    add('forms-consent', `поле ПДн <${x.tag}${x.attrs.name ? ` name="${x.attrs.name}"` : ''}> вне <form> — согласия D86 не проверить`, x);
}

/** [forms-no-pii-url] (80 §80.17, 70 §70.10.5 «ПДн в URL — никогда»): форма с ПДн — method=post, action без query */
function formsNoPiiUrl(p, add) {
  for (const f of findAll(p.body, isLeadForm)) {
    const id = formIdOf(f) ?? '?';
    const method = (f.attrs.method ?? 'get').toLowerCase();
    if (method !== 'post' && method !== 'dialog')
      add('forms-no-pii-url', `форма ${id}: method="${f.attrs.method ?? '— (get)'}" — поля ПДн уйдут в URL`, f);
    const action = f.attrs.action ?? '';
    if (/[?#]/.test(action)) add('forms-no-pii-url', `форма ${id}: action «${action}» с query или hash`, f);
    const fa = findAll(f, (x) => (x.tag === 'button' || x.tag === 'input') && (x.attrs.formmethod ?? '').toLowerCase() === 'get');
    if (fa.length) add('forms-no-pii-url', `форма ${id}: кнопка formmethod="get"`, fa[0]);
  }
}

/** [demo-first] (D80, 70 §70.15.6): плашка — первый ребёнок body, skip-link — первый фокусируемый; демо-строка футера */
function demoFirst(p, add) {
  const first = p.body.children.find((c) => typeof c !== 'string');
  if (!first || !hasClass(first, 'demo-bar')) add('demo-first', 'первый ребёнок body — не .demo-bar');
  else {
    const skip = first.children.find((c) => typeof c !== 'string');
    if (!skip || skip.tag !== 'a' || !hasClass(skip, 'skip-link') || skip.attrs.href !== '#main')
      add('demo-first', 'первый ребёнок .demo-bar — не a.skip-link[href="#main"]');
    const focus = [...descendants(p.body)].find(focusable);
    if (focus && focus !== skip) add('demo-first', `первый фокусируемый — <${focus.tag}>, не skip-link`, focus);
  }
  // порядок Tab — не порядок DOM: tabindex > 0 где угодно ставит узел раньше skip-link (WCAG 2.4.3)
  for (const n of findAll(p.body, (x) => Number(x.attrs.tabindex) > 0))
    add('demo-first', `tabindex="${n.attrs.tabindex}" у <${n.tag}> — Tab придёт сюда раньше skip-link`, n);
  if (!find(p.body, (n) => n.attrs.id === 'main')) add('demo-first', 'нет #main — цели skip-link');
  const footer = siteFooter(p.body);
  if (footer && !find(footer, (n) => n.attrs['data-disclaimer'] === 'demo')) add('demo-first', 'в футере нет [data-disclaimer="demo"]');
}

/** [ai-badge], [ai-alt] (D80, 70 §70.15.3): метка у каждого кадра ИИ (и постера видео), её текст; alt и og:image:alt «ИИ-» */
function aiRules(p, ctx, add, L) {
  const construction = p.t === 'T11' || p.t === 'T24';
  let builds = 0;
  for (const img of findAll(p.body, (n) => n.tag === 'img' || (n.tag === 'video' && !!n.attrs.poster))) {
    const src = img.tag === 'video' ? img.attrs.poster : img.attrs.src;
    const fr = frameOfSrc(src ?? '', L.manifest.frames);
    const name = String(src ?? '')
      .split(/[?#]/)[0]
      .split('/')
      .pop();
    // растр сборки (/_astro/) вне манифеста: ИИ ли он, не узнать — до интеграции △ (кроп ещё не в манифесте), потом ✗
    if (!fr && /^\/_astro\/[^/]+\.(?:jpe?g|avif|webp|png)(?:[?#]|$)/i.test(src ?? ''))
      add(
        'ai-badge',
        `кадр ${name} вне манифеста ${L.manifest.file ?? '—'}: метку ИИ не проверить`,
        img,
        ctx.integrated ? null : 'кадр вне манифеста до интеграции',
      );
    if (!fr?.ai) continue;
    const box = closest(img, (x) => hasClass(x, 'img')) ?? img.parent?.parent ?? img.parent;
    const badge = box && find(box, (x) => hasClass(x, 'badge--ai'));
    const photo = fr.kind === 'build'; // кадр стройки — «photo» (T11, T24, лента стройки); прочее — «render» или «photo»
    if (fr.kind === 'build') builds++;
    if (!badge) add('ai-badge', `кадр ИИ ${name}${img.tag === 'video' ? ' (постер видео)' : ''} без .badge--ai`, img);
    else {
      if (badge.attrs['aria-hidden'] !== 'true') add('ai-badge', `.badge--ai ${name} без aria-hidden="true"`, img);
      const label = textIn(badge);
      const small = renderedMax(img) < SMALL;
      const ok = small && label === 'ИИ' ? true : photo ? label === PHOTO : label === RENDER || label === PHOTO;
      if (!ok)
        add(
          'ai-badge',
          `метка ${name} «${label}» ≠ «${photo ? PHOTO : RENDER}»${small ? ' или «ИИ»' : `; «ИИ» — только у кадра < ${SMALL} px`} (70 §70.15.3)`,
          img,
        );
    }
    if (img.tag === 'img' && !/^ИИ-/u.test(normalize(img.attrs.alt ?? '')))
      add('ai-alt', `alt кадра ИИ ${name} не с «ИИ-»: «${normalize(img.attrs.alt ?? '')}»`, img);
  }
  if (ctx.demo && construction && builds && !textIn(p.main ?? p.body).includes(BUILD_TEXT))
    add('ai-badge', `стройка: нет «${BUILD_TEXT} …» (70 §70.15.3)`);
  const og = p.meta('og:image') ?? '';
  if (/\/og\/(?:zhk-[^/]+|default)\.jpg$/.test(og) && !/^ИИ-/u.test(normalize(p.meta('og:image:alt') ?? '')))
    add('ai-alt', `og:image:alt кадра ИИ не с «ИИ-»: «${normalize(p.meta('og:image:alt') ?? '')}»`);
}

/**
 * Наибольшая ширина кадра на экране, px: из sizes (<img> или <source> того же <picture>; vw — от 1 920 px), иначе width.
 * width у <img> Astro — размер исходника, не показа; calc() и неизвестное — Infinity (кадр считается большим)
 */
export function renderedMax(img) {
  const sizes = img.attrs.sizes ?? findAll(img.parent ?? img, (n) => n.tag === 'source' && !!n.attrs.sizes)[0]?.attrs.sizes;
  if (!sizes) return Number(img.attrs.width) > 0 ? Number(img.attrs.width) : Infinity;
  let max = 0;
  for (const part of sizes.split(',')) {
    const v = part.trim().split(/\s+/).at(-1) ?? '';
    const px = /^(\d+(?:\.\d+)?)px$/.exec(v);
    const vw = /^(\d+(?:\.\d+)?)vw$/.exec(v);
    if (px) max = Math.max(max, Number(px[1]));
    else if (vw) max = Math.max(max, (Number(vw[1]) * 1920) / 100);
    else return Infinity;
  }
  return max;
}

/** [demo-links] (D84): в демо мессенджеры (MAX, ВК, Telegram, tg://) — только через /o-proekte/#messendzhery, кроме шаринга */
function demoLinks(p, add) {
  const urls = [];
  for (const n of descendants(p.doc)) for (const a of ['href', 'src', 'action', 'content']) if (n.attrs[a]) urls.push(n.attrs[a]);
  walkJson(p.ld, (o) => {
    for (const v of Object.values(o)) for (const s of [].concat(v)) if (typeof s === 'string') urls.push(s);
  });
  for (const u of new Set(urls))
    if (DEMO_LINK.test(u) && !SHARE.test(u)) add('demo-links', `${u}: в демо мессенджеры → /o-proekte/#messendzhery`);
}

/** [agent] (D81): «Сайт и офис продаж — … (агент застройщиков)» в футере, /kontakty/, хабе; «Продавец — ГК» — нигде */
function agentRules(p, add, segs, L) {
  const all = segs.map((s) => s.text).join(' ¶ ');
  if (new RegExp(`Продав\\p{L}*\\s+—\\s+${escape(normalize(L.agent))}`, 'u').test(all) || /Продав\p{L}*\s+—\s+(?:ООО\s+)?«?ГК/u.test(all))
    add('agent', '«Продавец — ГК»: продаёт застройщик, ГК — агент (D81)');
  const footer = siteFooter(p.body);
  const need = [footer, ...(['/kontakty/', '/pravovaya-informaciya/'].includes(p.path) ? [p.main] : [])];
  for (const n of need.filter(Boolean))
    if (!new RegExp(`Сайт и офис продаж — ${escape(normalize(L.agent))} \\(агент застройщиков\\)`, 'u').test(textIn(n)))
      add('agent', `${n === footer ? 'футер' : 'страница'}: нет «Сайт и офис продаж — ${L.agent} (агент застройщиков)»`);
}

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

// ═════════ файлы сайта: llms.txt, фиды, входы OG, клиентский JSON ═════════

/**
 * Тексты не-HTML файлов: [{path, segs}] — llms.txt, фиды, входы OG (scripts/media/og.config.mjs рабочей копии root).
 * PDF — не здесь: их целиком проверяет pdf-check (один гейт, 70 §70.15.4)
 */
export async function fileSegments(ctx, files, root = ctx.legal?.root ?? SITE_DIR) {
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
  }
  const og = join(root, 'scripts/media/og.config.mjs');
  if (existsSync(og)) {
    const mod = await importFrom(root, 'scripts/media/og.config.mjs');
    const segs = [];
    walkJson(mod.default ?? mod, (o) => {
      for (const [k, v] of Object.entries(o))
        // входы OG — область AD_RE и полная lint-content (70 §70.8); в узкую [latin] не входят: id кадров, пути
        if (typeof v === 'string' && /\p{L}/u.test(v)) segs.push({ text: normalize(v), where: `og.config ${k}`, ad: false, narrow: false });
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
      r.warn('ad', f.path, f.missing ?? 'файл не прочитан');
      continue;
    }
    for (const s of f.segs) {
      for (const h of adHits(s.text)) r.add('ad', f.path, `«${h.m}» (${s.where}): ${around(s.text, h.at, h.m.length)}`);
      for (const h of oneHits(s.text)) r.add('one-price', f.path, `«${h.m}» (${s.where})`);
    }
  }
}

/** Клиентский JSON (`_astro/*.json`, D9, 70 §70.3.6): нет id concept-очередей и их корпусов и лотов, нет лотов presale */
export function checkJson(ctx, files, r) {
  const L = ctx.legal;
  if (!L) return;
  const concept = new Set([...L.concept, ...L.conceptBuildings, ...L.conceptLots]);
  const presale = new Set([...(L.presaleLots ?? [])]);
  for (const f of files.filter((x) => /^_astro\/.+\.json$/.test(x))) {
    let j;
    try {
      j = JSON.parse(readFileSync(join(ctx.dist, f), 'utf8'));
    } catch (e) {
      // нечитаемый JSON: concept и presale в нём не найти — сборка битая, молча не пропускаем
      r.add('concept', `/${f}`, `клиентский JSON не разобран (${String(e?.message ?? e).slice(0, 80)}) — concept и presale не проверить`);
      continue;
    }
    const seen = { concept: new Set(), presale: new Set() };
    const walk = (v) => {
      if (typeof v === 'string') {
        if (concept.has(v)) seen.concept.add(v);
        if (presale.has(v)) seen.presale.add(v);
      } else if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object')
        for (const [k, x] of Object.entries(v)) {
          walk(k);
          walk(x);
        }
    };
    walk(j);
    if (seen.concept.size) r.add('concept', `/${f}`, `concept в клиентском JSON: ${[...seen.concept].slice(0, 4).join(', ')} (70 §70.3.6)`);
    if (seen.presale.size) r.add('presale', `/${f}`, `лоты presale в клиентском JSON: ${[...seen.presale].slice(0, 4).join(', ')} (D9)`);
  }
}

// ═════════ гейт ═════════

/** Гейт целиком: ctx.dist — сборка, ctx.legal — loadLegal(); PDF — через qa/pdf-check */
export async function run(ctx, only = []) {
  const r = new Report(only);
  const site = loadSite(ctx.dist);
  for (const p of site.pages) checkPage(p, ctx, r);
  checkFiles(await fileSegments(ctx, site.files), r);
  if (r.on('concept') || r.on('presale')) checkJson(ctx, site.files, r);
  // PDF — всегда, когда они ожидаются: в dist или в documents.json рабочей копии (сборка без PDF — ✗ [pdf-docs])
  const pdf = await import('./qa/pdf-check.mjs');
  const root = ctx.legal?.root ?? SITE_DIR;
  if (site.files.some((f) => f.endsWith('.pdf')) || pdf.loadDocuments(root).length) {
    const res = await pdf.run({ dist: ctx.dist, mode: ctx.mode, root }, only);
    r.errors.push(...res.errors);
    r.warnings.push(...res.warnings);
  }
  return { pages: site.pages.length, files: site.files.length, errors: r.errors, warnings: r.warnings };
}

/** Контекст: seo-assert (published, templates, режим) + юр. данные рабочей копии o.root */
export async function legalContext(o) {
  const ctx = await loadContext({ ...o, data: false });
  return { ...ctx, legal: await loadLegal(o.root ?? SITE_DIR, o.zone) };
}

/** CLI: без top-level await — иначе динамический import() модулей гейтов (pdf-check, lint-content) ждёт сам себя */
async function main() {
  const args = cliArgs(process.argv.slice(2));
  const o = gateOptions(args);
  onlyGuard('lint-ads', o.only, CODES);
  if (distMissing('lint-ads', o.dist)) return 1;
  const ctx = await legalContext(o);
  const res = await run(ctx, o.only);
  return finish('lint-ads', res, args, `${res.pages} страниц, ${res.files} файлов`);
}

if (import.meta.main) main().then(exitFlushed);
