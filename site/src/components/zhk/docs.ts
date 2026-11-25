// Документы complex — B10 (T03), T14, `/dokumenty/` (20 §20.3, §20.14; 70 §70.14.5, §70.15.4; D63): проекция data
// docViews(). DocCard — «{title}», «№ … от …», «PDF · {size} · {pages} стр.», «Образец · демо», «На наш.дом.рф ↗» +
// сводка (строки brief первой страницы PDF). ИНН и ОГРН — только #rekvizity и сами PDF (D32, 70 §70.14.5): строки
// сводки с ними не выводим. Группы T14 — по набору очередей документа; concept-очередей в данных нет (D10).
import { andList, buildingsOf, docViews, housesText, queuesOf, queuesText } from '~/lib/catalog/indexes';
import { NBSP, quarterText } from '~/lib/format';
import type { DocRow, DocView, DocumentItem, QueueLegal, ZhkView } from '~/types/catalog';
import { builtYears } from './data';
import { SEP } from './data';

export interface DocCardModel {
  id: string;
  type: DocumentItem['type'];
  /** «Проектная декларация», «Отчёт застройщика за III кв. 2026» — токены раскрыты */
  title: string;
  /** «№ 50-00-000001-2024 от 18.03.2024» — хвост `DocView.line` (одна правда с PDF) */
  no: string;
  /** «PDF · 75 КБ · 3 стр.»; без prebuild make-pdf — «3 стр.» */
  meta: string;
  /** PDF — ссылкой, только если файл собран (манифест make-pdf) */
  pdf: { href: string; size: string } | null;
  /** Карточка на наш.дом.рф (ЕИСЖС); у документов компании — null */
  ext: string | null;
  /** 3–5 строк сводки без ИНН и ОГРН */
  summary: DocRow[];
}

/** Строки с реквизитами (ИНН, ОГРН) — не для HTML-сводки */
const REQUISITES = /(?<!\p{L})(?:ИНН|ОГРН)(?!\p{L})/u;

/** «№ … от …» — `line` data без заголовка документа */
export function docNo(d: Pick<DocView, 'line' | 'title'>): string {
  if (!d.line.startsWith(`${d.title} `)) throw new Error(`[docs] line «${d.line}» не начинается с title`);
  return d.line.slice(d.title.length + 1);
}

export function docCard(d: DocView): DocCardModel {
  const pages = `${d.pages}${NBSP}стр.`;
  return {
    id: d.id,
    type: d.type,
    title: d.title,
    no: docNo(d),
    meta: d.size ? ['PDF', d.size, pages].join(SEP) : pages,
    pdf: d.size ? { href: d.file, size: d.size } : null,
    ext: d.zhk ? d.eisgsUrl : null,
    summary: d.summary.filter((r) => !REQUISITES.test(r.v)),
  };
}

// ── B10 «Документы» на T03: 4 главных документа очередей сайта ──

const DOC_ORDER: readonly DocumentItem['type'][] = [
  'rns',
  'declaration',
  'zos',
  'rve',
  'land',
  'expertise',
  'ddu-sample',
  'dkp-sample',
  'report',
];
const byOrder = (a: Pick<DocView, 'type'>, b: Pick<DocView, 'type'>) => DOC_ORDER.indexOf(a.type) - DOC_ORDER.indexOf(b.type);

/** Документы очередей сайта ЖК (ВЛ — vl-1, D82) в порядке важности */
export const zhkDocs = (z: Pick<ZhkView, 'id' | 'queues'>): DocView[] => {
  const site = new Set(z.queues);
  return docViews({ projectId: z.id })
    .filter((d) => d.phaseIds.some((p) => site.has(p)))
    .toSorted(byOrder);
};
export const keyDocs = (z: Pick<ZhkView, 'id' | 'queues'>, n = 4): DocCardModel[] =>
  zhkDocs(z)
    .filter((d) => d.type !== 'report')
    .slice(0, n)
    .map(docCard);

/**
 * наш.дом.рф (70 §70.3.3): ссылка проектной декларации очереди сайта (`getQueueLegal().declaration.url`); у сданных
 * деклараций нет — карточка документа ЕИСЖС. Нет ни того, ни другого — ошибка сборки (литерала URL в коде нет)
 */
export function eisgsHref(zs: readonly Pick<ZhkView, 'id' | 'queues'>[]): string {
  for (const z of zs) {
    const site = new Set(z.queues);
    const d = queuesOf(z.id).find((q) => site.has(q.id) && q.declaration)?.declaration;
    if (d) return d.url;
  }
  const doc = zs.flatMap((z) => zhkDocs(z)).find((d) => d.eisgsUrl)?.eisgsUrl;
  if (!doc) throw new Error('[docs] нет ссылки на наш.дом.рф: ни декларации, ни документа ЕИСЖС');
  return doc;
}

// ── T14 и `/dokumenty/`: группы по очередям ──

export interface DocGroup {
  /** `tz-1_tz-2` — якорь и ключ (id: буквы, цифры, «-», «_») */
  id: string;
  /** «1-я и 2-я очереди · корпуса 1–6 · строятся» */
  title: string;
  /** built — обёртка `[data-queue-status=built]` (гейт [built]: без эскроу и декларации) */
  status: 'sale' | 'presale' | 'built';
  queues: string[];
  docs: DocCardModel[];
}

/** Стадия очередей словами: «строится», «ввод — IV кв. 2028», «сдана в 2022» */
function stageText(qs: readonly QueueLegal[], z: Pick<ZhkView, 'id'>): string {
  const many = qs.length > 1;
  const s = qs[0]!.saleState;
  if (s === 'built') {
    const years = andList([...new Set(qs.flatMap((q) => (q.rve ? [q.rve.date.slice(0, 4)] : [])))]) || builtYears(z.id);
    return `${many ? 'сданы' : 'сдана'} в ${years}`;
  }
  if (s === 'presale') return `ввод — ${andList([...new Set(qs.map((q) => quarterText(q.readyQuarter)))])}`;
  return many ? 'строятся' : 'строится';
}

export function docGroups(z: Pick<ZhkView, 'id' | 'queues'>): DocGroup[] {
  const docs = zhkDocs(z);
  const legal = new Map(queuesOf(z.id).map((q) => [q.id, q]));
  const houses = buildingsOf(z.id);
  const groups = new Map<string, { queues: QueueLegal[]; docs: DocView[] }>();
  for (const d of docs) {
    const qs = d.phaseIds.flatMap((id) => legal.get(id) ?? []).toSorted((a, b) => a.n - b.n);
    if (!qs.length) continue;
    const key = qs.map((q) => q.id).join('_');
    const g = groups.get(key) ?? { queues: qs, docs: [] };
    g.docs.push(d);
    groups.set(key, g);
  }
  const all = [...groups.entries()];
  // одиночные очереди — первыми, общие для нескольких — после них
  all.sort(([, a], [, b]) => a.queues.length - b.queues.length || a.queues[0]!.n - b.queues[0]!.n);
  const covered = (q: string, self: string) => all.some(([k, g]) => k !== self && g.queues.some((x) => x.id === q));
  return all.map(([key, g]) => {
    const ns = g.queues.map((q) => q.n);
    const ids = g.queues.map((q) => q.id);
    const shared = g.queues.length > 1 && ids.every((q) => covered(q, key));
    const hs = housesText(houses.filter((b) => ids.includes(b.queue.id)));
    // номер — с соседним словом через U+00A0: «1-я очередь», «корпуса 1 и 2» не рвутся на 320–390 (ревью final design P2-4)
    const title = shared
      ? `Общие для ${g.queues.length === 2 ? 'обеих' : 'всех'} очередей`
      : [queuesText(ns), hs, stageText(g.queues, z)].map(glueNum).join(SEP);
    const s = g.queues[0]!.saleState;
    return { id: key, title, status: s, queues: ids, docs: g.docs.toSorted(byOrder).map(docCard) };
  });
}

/** «1-я очередь», «корпуса 1 и 2», «сдана в 2025»: номер не отрывается от слова (U+00A0) */
const glueNum = (s: string) => s.replace(/(\d-[яйео]) (?=\p{L})/gu, '$1\u00A0').replace(/(\p{L}) (?=\d)/gu, '$1\u00A0');

/** Банк эскроу очередей ЖК (EscrowSteps T14): у очередей сайта один банк — его имя; built — null */
export function escrowBank(z: Pick<ZhkView, 'id' | 'queues' | 'saleState'>): string | null {
  if (z.saleState === 'built') return null;
  const site = new Set(z.queues);
  return queuesOf(z.id).find((q) => site.has(q.id) && q.escrowBank)?.escrowBank?.name ?? null;
}

// ── `/dokumenty/`: образцы компании (договор с УК, бронь, приёмка, передача) ──

const COMPANY_ORDER: readonly DocumentItem['type'][] = ['booking-sample', 'acceptance', 'transfer-act', 'uk-contract'];
export const companyDocs = (): DocCardModel[] =>
  docViews({ projectId: null })
    .toSorted((a, b) => COMPANY_ORDER.indexOf(a.type) - COMPANY_ORDER.indexOf(b.type))
    .map(docCard);
