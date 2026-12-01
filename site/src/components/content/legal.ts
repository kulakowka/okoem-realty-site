// Юридические документы T28d и хаб T28 (70 §70.12, 20 §20.20, D26, D81, D84): исходник src/content/legal/{doc}.md →
// ветки `:::if demo` / `:::if ym` (+ `:::else`, `:::end`) → таблицы из данных `:::table {name}` → значения сборки
// `{{name}}` → Markdown-подмножество с разделами «## » → токены 70 (`legalTokens()` data: `{company.legal.name}`,
// `{asOf:text}`) и значения таблиц — местами `{raw.N}` → типограф → значения, каждое через `tp()`. Ссылки — ключами
// render.ts (`@mail:privacy`, `@tel` — тоже там) и `@author` (автор демо ↗).
// Документ описывает фактическую обработку (D84, D87): ветки выбирают демо или прод и наличие Метрики. Голый Node.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getCatalog } from '../../lib/catalog/load.ts';
import { TOKEN_RE, legalTokens, queuesOf, tokenText, zhkView } from '../../lib/catalog/indexes.ts';
import { tp } from '../../lib/typograf.ts';
import { dateLegal, dateShort } from '../../lib/format.ts';
import { LEGAL, url, type LegalDoc } from '../../lib/routes.ts';
import { ZHK_IDS, type ZhkId } from '../../types/contracts.ts';
import type { MdLink } from './md.ts';
import { publishedOrParent, renderWith, resolveRef, type Rendered } from './render.ts';
import type { LegalEntry } from './schema.ts';
import { STORAGE, type StorageEntry } from './storage-registry.ts';

/** Условия сборки, от которых зависит текст документа */
export interface LegalCtx {
  /** site.demo: врезка, «в рабочем проекте…», «напишите автору демо» */
  demo: boolean;
  /** PUBLIC_YM_ID задан: Метрика по согласию, баннер, «Настройки cookie» (70 §70.11) */
  ym: boolean;
  /** Дата последнего полного зелёного verify (ISO, по Москве) — «Доступность», 70 §70.12.6 */
  verified?: string;
  /** PUBLIC_DEMO_AUTHOR_URL; нет — «автор демо» ведёт на /o-proekte/ */
  author?: string;
  /** HTML иконки «↗» внешней ссылки (спрайт — у страницы: модуль без Vite-импортов) */
  extIcon?: string;
}

export interface LegalDocView {
  doc: LegalDoc;
  title: string;
  description: string;
  summary: string;
  version: number;
  updatedDate: string;
  order: number;
  review?: 'legal';
  /** Версия для заявки и баннера: `soglasie-pd@1` (D59, 70 §70.10.4) */
  ref: string;
  /** «Редакция 1 от 01.11.2026» (70 §70.12.1) */
  revision: string;
  body: Rendered;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** «Редакция {version} от {updatedDate:date}»: дата редакции — литерал, не легенда (70 §70.12.1) */
export const revisionText = (version: number, updatedDate: string) => `Редакция ${version} от ${dateShort(updatedDate)}`;
export const docRef = (doc: LegalDoc, version: number) => `${doc}@${version}`;

// ── Ветки ──

const IF = /^:::if (!?)(demo|ym)$/;

/** Ветки `:::if demo` … `:::else` … `:::end` (без вложенности); строки директив убираются, абзацы вокруг — нет */
export function branches(src: string, ctx: LegalCtx, source: string): string {
  const out: string[] = [];
  let open: { on: boolean; other: boolean } | null = null;
  for (const line of src.split('\n')) {
    const t = line.trim();
    const m = IF.exec(t);
    if (m) {
      if (open) throw new Error(`[legal] ${source}: вложенный «${t}»`);
      const v = ctx[m[2] as 'demo' | 'ym'];
      open = { on: m[1] ? !v : v, other: false };
      continue;
    }
    if (t === ':::else' || t === ':::end') {
      if (!open || (t === ':::else' && open.other)) throw new Error(`[legal] ${source}: «${t}» без «:::if»`);
      if (t === ':::end') open = null;
      else open = { on: !open.on, other: true };
      continue;
    }
    if (t.startsWith(':::') && !t.startsWith(':::table ')) throw new Error(`[legal] ${source}: неизвестная директива «${t}»`);
    if (!open || open.on) out.push(line);
  }
  if (open) throw new Error(`[legal] ${source}: нет «:::end»`);
  return out.join('\n');
}

// ── Таблицы из данных ──

/** Ячейка таблицы Markdown: «|» внутри данных — не разделитель */
const cell = (s: string) => s.replace(/\|/g, '/');
const mdTable = (head: string[], rows: string[][], caption: string) => [
  `| ${head.join(' | ')} |`,
  `|${head.map(() => '---').join('|')}|`,
  ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`),
  `: ${caption}`,
];
/**
 * «Где и сколько»: хранилище и срок одной ячейкой — «в браузере — 30 дней», «во вкладке — до её закрытия». Через тире, не
 * запятую: типограф core склеивает «, 12» неразрывным пробелом, и «в браузере, 12 месяцев» одной строкой шире поля
 * карточки 8.5rem на 320 (overflow 330 > 320); после тире строка переносится
 */
const kept = (s: StorageEntry) =>
  s.area === 'local' ? `в браузере — ${s.ttl}` : `во вкладке — ${s.ttl.replace(/^до закрытия вкладки$/, 'до её закрытия')}`;
const storageRows = (rows: readonly StorageEntry[]) => rows.map((s) => [`\`${s.key}\``, s.purpose, kept(s)]);
/** Значение из данных — местом `{raw.N}`: в текст после типографа, по отдельности (см. hideTokens) */
type Raw = (value: string) => string;
const isDemoName = (name: string) => /^\(демо/.test(name);
/**
 * Роль обработчика по-русски (70 §70.9 [latin], 168-ФЗ; D135: «CRM» → «система учёта клиентов» в `company.processors`,
 * правка data). Таблица документа берёт роль из данных как есть; словарь — страховка, чтобы латиница из данных любой
 * версии не попала в текст политики: после правки data он ничего не меняет (тест — роль без латиницы).
 */
const ROLE_RU: Readonly<Record<string, string>> = { CRM: 'Система учёта клиентов' };
const roleOf = (role: string) => ROLE_RU[role] ?? role;

/** Генераторы `:::table {name}`: строки Markdown-таблицы с подписью (md.ts) */
export const LEGAL_TABLES: Readonly<Record<string, (raw: Raw) => string[]>> = {
  /** Обработчики по поручению (D96 `processors`): в демо — категории без наименований */
  processors: (raw) => {
    const ps = getCatalog().company.processors;
    const named = ps.every((p) => !isDemoName(p.name));
    return named
      ? mdTable(
          ['Что делает', 'Обработчик', 'Где хранит данные'],
          ps.map((p) => [raw(roleOf(p.role)), raw(p.name), raw(p.address)]),
          'Обработчики по поручению Оператора',
        )
      : mdTable(
          ['Что делает', 'Где хранит данные'],
          ps.map((p) => [raw(roleOf(p.role)), raw(p.address)]),
          'Обработчики по поручению Оператора: в демо — категории, наименования и адреса называются до запуска',
        );
  },
  /** Застройщики группы (D81): получают данные по выбранному ЖК */
  developers: (raw) =>
    mdTable(
      ['Жилой комплекс', 'Застройщик'],
      (ZHK_IDS as readonly ZhkId[]).map((id) => {
        const z = zhkView(id);
        return [raw(`ЖК «${z.name}»`), raw(z.developerName)];
      }),
      'Специализированные застройщики группы «Окоём»',
    ),
  /** Необходимые данные в браузере (STORAGE, necessary) */
  storage: () =>
    mdTable(
      ['Ключ', 'Зачем', 'Где и сколько хранится'],
      storageRows(STORAGE.filter((s) => s.necessary)),
      'Необходимые данные: работают без согласия и не уходят на сервер сами по себе',
    ),
  /** Источник перехода (attr.v1, necessary: false — D87) */
  attr: () =>
    mdTable(
      ['Ключ', 'Зачем', 'Где и сколько хранится'],
      storageRows(STORAGE.filter((s) => !s.necessary)),
      'Источник перехода: уходит на сервер только вместе с заявкой',
    ),
};

function tables(src: string, source: string, raw: Raw): string {
  return src.replace(/^[ \t]*:::table ([a-z-]+)[ \t]*$/gm, (_, name: string) => {
    const make = LEGAL_TABLES[name];
    if (!make) throw new Error(`[legal] ${source}: нет таблицы «${name}» (LEGAL_TABLES)`);
    return make(raw).join('\n');
  });
}

// ── Значения сборки {{name}} ──

/**
 * `{{verified}}` — « — 3 ноября 2026 года» или пусто (70 §70.12.6: нет отчёта — без даты). «года» — от core
 * (`dateLegal()`; D135 — `dateText()` с «года» везде): своё «года» после даты удвоилось бы
 */
function vars(src: string, ctx: LegalCtx, source: string): string {
  const v: Record<string, string> = { verified: ctx.verified ? ` — ${dateLegal(ctx.verified)}` : '' };
  // даты легенды {{d 2026-11-14}} — с пробелом, их раскрывает legend.ts
  return src.replace(/\{\{([a-z]+)\}\}/g, (all, name: string) => {
    if (!(name in v)) throw new Error(`[legal] ${source}: нет значения ${all}`);
    return v[name] as string;
  });
}

// ── Ссылки и токены ──

const NEW_TAB = '<span class="vh"> (откроется в новой вкладке)</span>';
/** Внешняя ссылка — как ExtLink core: rel noopener, новая вкладка, иконка и пояснение для скринридера */
export const extLink = (href: string, ctx: LegalCtx): MdLink => ({
  href,
  attrs: ' rel="noopener" target="_blank"',
  after: `${ctx.extIcon ?? ''}${NEW_TAB}`,
});

const legalLink =
  (ctx: LegalCtx, source: string) =>
  (ref: string): string | MdLink =>
    ref === '@author' ? (ctx.author ? extLink(ctx.author, ctx) : resolveRef('@company:o-proekte', source)) : resolveRef(ref, source);

/**
 * Токены 70 и значения таблиц → места `{raw.N}` до типографа, значения — после, каждое через `tp()` и экранированное.
 * До типографа подставлять нельзя: tpHtml ломает вложенные кавычки в конце элемента («ООО «ГК „Окоём“»</td>» →
 * «…„Окоём““»), а имена юрлиц в данных — как раз такие; сам токен он тоже портит (`{asOf:date}` → `{asOf: date}`).
 * Неизвестный токен и опечатка — ошибка сборки, как у fillTokens() data.
 */
function hideTokens(html: string, source: string, raw: Raw): string {
  const t = legalTokens();
  const out = html.replace(TOKEN_RE, (all: string, name: string, fmt?: string) => {
    if (/^raw\.\d+$/.test(name)) return all; // место значения таблицы
    const v = t.get(name);
    if (!v) throw new Error(`[legal] ${source}: нет токена {${name}} (legalTokens data)`);
    return raw(tokenText(v, fmt));
  });
  const typo = out
    .replace(/<[^>]+>/g, '')
    .replace(/\{raw\.\d+\}/g, '')
    .match(/\{[A-Za-z][^{}\s]*\}/);
  if (typo) throw new Error(`[legal] ${source}: не токен по грамматике 70 §70.18: ${typo[0]}`);
  return out;
}

/** Текст документа → HTML (разделы «## » с якорями `razdel-{n}` — оглавление при ≥ 4) */
export function renderLegal(src: string, ctx: LegalCtx, source: string): Rendered {
  const raws: string[] = [];
  const raw: Raw = (value) => `{raw.${raws.push(value) - 1}}`;
  const pre = vars(tables(branches(src, ctx, source), source, raw), ctx, source);
  return renderWith(pre, source, {
    link: legalLink(ctx, source),
    fill: (html) => hideTokens(html, source, raw),
    after: (html) => html.replace(/\{raw\.(\d+)\}/g, (_, i: string) => esc(tp(raws[Number(i)] as string))),
    sections: true,
  });
}

/** Документ из записи коллекции legal (или с диска): id — слаг LEGAL (D26) */
export function buildLegalDoc(e: { id: string; data: LegalEntry; body: string }, ctx: LegalCtx): LegalDocView {
  const doc = e.id as LegalDoc;
  if (!(LEGAL as readonly string[]).includes(doc)) throw new Error(`[legal] legal/${e.id}.md: слаг вне LEGAL (D26)`);
  const d = e.data;
  return {
    doc,
    title: d.title,
    description: d.description,
    summary: d.summary,
    version: d.version,
    updatedDate: d.updatedDate,
    order: d.order,
    review: d.review,
    ref: docRef(doc, d.version),
    revision: revisionText(d.version, d.updatedDate),
    body: renderLegal(e.body, ctx, `legal/${e.id}.md`),
  };
}

/** Документы по `order`; все пять LEGAL — иначе ошибка сборки */
export function sortLegal(docs: LegalDocView[]): LegalDocView[] {
  const missing = LEGAL.filter((d) => !docs.some((x) => x.doc === d));
  if (missing.length) throw new Error(`[legal] нет src/content/legal/{${missing.join(',')}}.md`);
  return [...docs].sort((a, b) => a.order - b.order);
}

// ── verify.json → дата проверки «Доступности» ──

/**
 * Дата последнего **полного** зелёного verify по Москве (axe на всех шаблонах): `dist-report/verify.json` сайта.
 * Нет файла, прогон частичный (`--zone`, `--quick`) или красный — даты нет (70 §70.12.6).
 */
export function verifiedAt(siteDir = process.env.OKOEM_SITE_DIR ?? process.cwd()): string | undefined {
  try {
    const r = JSON.parse(readFileSync(join(siteDir, 'dist-report', 'verify.json'), 'utf8')) as {
      date?: string;
      ok?: boolean;
      env?: { kind?: string };
    };
    if (!r.ok || r.env?.kind !== 'full' || !r.date) return undefined;
    return new Date(r.date).toLocaleDateString('sv-SE', { timeZone: 'Europe/Moscow' });
  } catch {
    return undefined;
  }
}

// ── Хаб: агент и застройщики (D81) ──

export interface AgentQueue {
  /** «1-я очередь» */
  label: string;
  /** «ДДУ» · «ДКП» */
  contract: string;
  /** «Декларация от 22.03.2024» (ссылка ↗) · «Разрешение на ввод № … от …» */
  doc: string;
  /** Номер разрешения «№ 50-00-000103-2025» — в строке не рвётся по дефисам */
  num?: string;
  /** Декларация — наш.дом.рф */
  href?: string;
}
export interface AgentRow {
  zhk: ZhkId;
  /** «ЖК «Тихий затон»» */
  name: string;
  href: string;
  developer: string;
  inn: string;
  ogrn: string;
  queues: AgentQueue[];
  /** Документы ЖК T14 (или ближайший опубликованный родитель) */
  docs: string;
}

/**
 * «Агент и застройщики» хаба (20 §20.20, D81, D32): по ЖК — СЗ, ИНН и ОГРН (нули, «демо»), очереди сайта с договором
 * и документом: декларация ↗ у строящихся, разрешение на ввод у сданных. ВЛ — только vl-1 (D82).
 */
export function agentRows(order: readonly ZhkId[] = ZHK_IDS, cat = getCatalog()): AgentRow[] {
  return order.map((id) => {
    const z = zhkView(id, cat);
    const dev = cat.developers.find((d) => d.legalName === z.developerName);
    if (!dev) throw new Error(`[legal] нет реквизитов застройщика «${z.developerName}» (${id})`);
    const queues = queuesOf(id, cat).map((q): AgentQueue => {
      const label = `${q.n}-я очередь`;
      if (q.contract === 'dkp') {
        if (!q.rve) throw new Error(`[legal] ${q.id}: ДКП без разрешения на ввод`);
        const num = `№\u00a0${q.rve.number}`;
        return { label, contract: 'ДКП', doc: `Разрешение на ввод ${num} от ${dateShort(q.rve.date)}`, num };
      }
      if (!q.declaration) throw new Error(`[legal] ${q.id}: ДДУ без проектной декларации`);
      return { label, contract: 'ДДУ', doc: `Декларация от ${dateShort(q.declaration.date)}`, href: q.declaration.url };
    });
    return {
      zhk: id,
      name: `ЖК «${z.name}»`,
      href: publishedOrParent(z.url, 'legal').path,
      developer: z.developerName,
      inn: dev.inn,
      ogrn: dev.ogrn,
      queues,
      docs: publishedOrParent(url.docs({ slug: z.slug }), 'legal').path,
    };
  });
}

/** Наш.дом.рф — первоисточник раскрытия (70 §70.14.5): адрес из деклараций очередей */
export function domRfUrl(cat = getCatalog()): string {
  const u = (ZHK_IDS as readonly ZhkId[]).flatMap((id) => queuesOf(id, cat)).find((q) => q.declaration)?.declaration?.url;
  if (!u) throw new Error('[legal] нет адреса наш.дом.рф в декларациях');
  return u;
}
