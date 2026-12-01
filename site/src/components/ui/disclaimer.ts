// Тексты <Disclaimer> (70 §70.2–70.3, §70.15): только из данных через tp(), литералов юрлиц, номеров и дат нет.
// Очереди — QueueLegal из lib/catalog (getQueueLegal, queuesOf) через адаптер каркаса layout/chrome-data.ts.
import { NBSP, dateLegal } from '~/lib/format';
import { nowrapCodes, tp } from '~/lib/typograf';
import { SITE_DEMO, ZHK_ORDER, getQueueLegal, queuesOf, type QueueLegal } from '../layout/chrome-data';
import type { ZhkId } from '~/types/contracts';

/** Часть текста: строка или ссылка на наш.дом.рф (внешняя, ↗) */
export type Part = string | { href: string; text: string };

const DEMO_TAIL = ' (демо: юрлица вымышлены)';
const nashDom = (q: QueueLegal): Part => {
  if (!q.declaration) throw new Error(`[disclaimer] у ${q.id} нет декларации (70 §70.3.2)`);
  return { href: q.declaration.url, text: 'наш.дом.рф' };
};
const nth = (n: number) => `${n}-я очередь`;

/**
 * Очереди оговорки: `queues` (список, D138), точечно `queue`, все очереди ЖК или — без всех — все очереди сайта; concept —
 * никогда. Несколько признаков — объединение в порядке каркаса (ЖК, затем номер очереди)
 */
export function queuesFor(o: { zhk?: ZhkId; queue?: string; queues?: readonly string[] }): QueueLegal[] {
  const ids = [...(o.queues ?? []), ...(o.queue ? [o.queue] : [])];
  if (!ids.length && !o.zhk) return ZHK_ORDER.flatMap((z) => queuesOf(z));
  const set = new Map<string, QueueLegal>();
  for (const id of ids) set.set(id, getQueueLegal(id));
  if (o.zhk) for (const q of queuesOf(o.zhk)) set.set(q.id, q);
  const rank = (q: QueueLegal) => ZHK_ORDER.indexOf(q.projectId) * 100 + q.n;
  return [...set.values()].sort((a, b) => rank(a) - rank(b));
}

/** Строящиеся очереди одного застройщика (ЖК) — одна запись; «{n}-я очередь», если у ЖК есть очередь вне блока */
function builders(qs: QueueLegal[]) {
  const by = new Map<ZhkId, QueueLegal[]>();
  for (const q of qs) by.set(q.projectId, [...(by.get(q.projectId) ?? []), q]);
  return [...by.values()].map((list) => {
    const first = list[0] as QueueLegal;
    const outside = queuesOf(first.projectId).length > list.length || first.projectId === 'vl'; // ВЛ: vl-2 в concept (D82)
    return { q: first, queue: outside && list.length === 1 ? nth(first.n) : undefined };
  });
}

/** Тексты zhk (70 §70.3.3): А — один ЖК в продаже, Б — несколько, В — сданный, Г — Б + сданные */
export function zhkText(qs: QueueLegal[]): Part[] {
  const live = qs.filter((q) => q.saleState !== 'built');
  const built = qs.filter((q) => q.saleState === 'built');
  const tail = SITE_DEMO ? DEMO_TAIL : '';
  const out: Part[] = [];
  const b = builders(live);
  if (b.length === 1 && built.length === 0) {
    const [{ q, queue }] = b as [(typeof b)[number]];
    // «на» и ссылка — через неразрывный пробел вне <a> (подчёркивание не начинается с пробела)
    out.push(
      `${tp(`Застройщик${queue ? ` (${queue})` : ''} — ${q.developerName}. Проектная декларация — на`)}${NBSP}`,
      nashDom(q),
      `${NBSP}${tp(`↗${tail}.`)}`, // «наш.дом.рф ↗» — с пробелом (70 §70.3.3), неразрывным: ↗ не уходит на строку
    );
    return out;
  }
  if (b.length) {
    const list = b.map(({ q, queue }) => `${q.developerName} (ЖК «${q.commercialName}»${queue ? `, ${queue}` : ''})`).join(', ');
    out.push(`${tp(`Застройщики: ${list}. Проектные декларации — на`)}${NBSP}`, nashDom(b[0]!.q), `${NBSP}${tp(`↗${tail}.`)}`);
  }
  if (built.length) out.push(...(b.length ? [' '] : []), tp(builtText(built, b.length > 0)));
  return out;
}

/**
 * zhk `variant="line"` (D139 п. 8, 70 §70.2.3): одной строкой «{developerName} · проектная декларация — наш.дом.рф ↗»
 * — превью ячейки шахматки и узкие слоты. Сданные очереди и несколько застройщиков — полный текст zhkText()
 */
export function zhkLine(qs: QueueLegal[]): Part[] {
  const b = builders(qs.filter((q) => q.saleState !== 'built'));
  if (b.length !== 1 || qs.some((q) => q.saleState === 'built')) return zhkText(qs);
  const { q } = b[0]!;
  return [`${tp(`${q.developerName} · проектная декларация — на`)}${NBSP}`, nashDom(q), `${NBSP}${tp(`↗${SITE_DEMO ? DEMO_TAIL : ''}`)}`];
}

// ── zhk `lines` (D138, 70 §70.3.6): строки по ЖК — клиент снимает строки вне выдачи («клиент только удаляет строки») ──

/** Строка ЖК: очереди, текст (с разделителем впереди у не первой) и текст «один ЖК» (А или В) */
export interface ZhkLine {
  queues: string[];
  text: string;
  one: Part[];
}
/** Группа: «Застройщики: …. Проектные декларации — на наш.дом.рф ↗» или «Готовые дома: ….» */
export interface ZhkGroup {
  queues: string[];
  head: string;
  items: ZhkLine[];
  tail: Part[];
}
export type ZhkLines = { one: Part[] } | { groups: ZhkGroup[] };

const byZhk = (qs: readonly QueueLegal[]) => {
  const m = new Map<ZhkId, QueueLegal[]>();
  for (const q of qs) m.set(q.projectId, [...(m.get(q.projectId) ?? []), q]);
  return [...m.values()];
};

/** Dz строками: текст побуквенно = zhkText(qs) (тест); один застройщик (А) или один сданный ЖК (В) — одной строкой */
export function zhkLines(qs: QueueLegal[]): ZhkLines {
  const live = byZhk(qs.filter((q) => q.saleState !== 'built'));
  const built = byZhk(qs.filter((q) => q.saleState === 'built'));
  if ((live.length === 1 && !built.length) || (!live.length && built.length === 1)) return { one: zhkText(qs) };
  const tail = SITE_DEMO ? DEMO_TAIL : '';
  const groups: ZhkGroup[] = [];
  if (live.length) {
    const first = live[0]![0]!;
    groups.push({
      queues: live.flat().map((q) => q.id),
      head: tp('Застройщики:'),
      items: live.map((list, k) => {
        const [{ q, queue }] = builders(list) as [ReturnType<typeof builders>[number]];
        return {
          queues: list.map((x) => x.id),
          text: `${k ? ', ' : ' '}${tp(`${q.developerName} (ЖК «${q.commercialName}»${queue ? `, ${queue}` : ''})`)}`,
          one: zhkText(list),
        };
      }),
      tail: [`${tp('. Проектные декларации — на')}${NBSP}`, nashDom(first), `${NBSP}${tp(`↗${tail}.`)}`],
    });
  }
  if (built.length)
    groups.push({
      queues: built.flat().map((q) => q.id),
      head: `${live.length ? ' ' : ''}${tp('Готовые дома:')}`,
      items: built.map((list, k) => {
        const q = list[0]!;
        const nums = list.map((x) => `№ ${x.rve!.number}`).join(', ');
        const text = `ЖК «${q.commercialName}» — продавец ${q.developerName}, введён в эксплуатацию, ${list.length > 1 ? 'разрешения' : 'разрешение'} ${nums}`;
        return { queues: list.map((x) => x.id), text: `${k ? '; ' : ' '}${tp(text)}`, one: zhkText(list) };
      }),
      tail: ['.'],
    });
  return { groups };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Внешняя ссылка — разметка ExtLink (70 §70.2.2 п. 5): noopener, новая вкладка, vh-пояснение, без пробелов внутри */
const linkHtml = (p: { href: string; text: string }) =>
  `<a href="${esc(p.href)}" rel="noopener" target="_blank">${esc(p.text)}<span class="vh"> (откроется в новой вкладке)</span></a>`;
/** Части → HTML: номера документов — span.nowrap (D135) */
export const partsHtml = (ps: readonly Part[]) => ps.map((p) => (typeof p === 'string' ? nowrapCodes(esc(p)) : linkHtml(p))).join('');
/** Плоский текст частей (тесты, гейт [legal-zhk]) */
export const partsText = (ps: readonly Part[]) => ps.map((p) => (typeof p === 'string' ? p : p.text)).join('');

/** Содержимое p.disclaimer строками: группы `span.disclaimer__g`, строки ЖК `span.disclaimer__i` — у каждой data-queues */
export function zhkLinesHtml(d: ZhkLines): string {
  if ('one' in d) return partsHtml(d.one);
  return d.groups
    .map(
      (g) =>
        `<span class="disclaimer__g" data-queues="${g.queues.join(' ')}">${esc(g.head)}${g.items
          .map((i) => `<span class="disclaimer__i" data-queues="${i.queues.join(' ')}">${nowrapCodes(esc(i.text))}</span>`)
          .join('')}${partsHtml(g.tail)}</span>`,
    )
    .join('');
}
/**
 * Содержимое `<template data-dz-one>` за абзацем: на каждую строку — span с её data-queues и текстом «один ЖК» (А/В).
 * Клиент, сняв строки и оставив одну, ставит этот текст вместо Б/Г в единственном числе (70 §70.3.6). Одна строка — пусто
 */
export const zhkOneHtml = (d: ZhkLines): string =>
  'one' in d
    ? ''
    : d.groups
        .flatMap((g) => g.items)
        .map((i) => `<span data-queues="${i.queues.join(' ')}">${partsHtml(i.one)}</span>`)
        .join('');

function builtText(qs: QueueLegal[], inList: boolean): string {
  const byZhk = new Map<string, QueueLegal[]>();
  for (const q of qs) byZhk.set(q.commercialName, [...(byZhk.get(q.commercialName) ?? []), q]);
  if (!inList && byZhk.size === 1) {
    const list = [...byZhk.values()][0] as QueueLegal[];
    const dev = (list[0] as QueueLegal).developerName;
    if (list.length === 1) {
      const q = list[0] as QueueLegal;
      return `Продавец — ${dev}. Дом введён в эксплуатацию ${dateLegal(q.rve!.date)}, разрешение № ${q.rve!.number}.`;
    }
    const parts = list.map((q) => `${nth(q.n)} — ${dateLegal(q.rve!.date)}, разрешение № ${q.rve!.number}`).join('; ');
    return `Продавец — ${dev}. Дома введены в эксплуатацию: ${parts}.`;
  }
  const rows = [...byZhk.entries()].map(([name, list]) => {
    const nums = list.map((q) => `№ ${q.rve!.number}`).join(', ');
    return `ЖК «${name}» — продавец ${(list[0] as QueueLegal).developerName}, введён в эксплуатацию, ${list.length > 1 ? 'разрешения' : 'разрешение'} ${nums}`;
  });
  return `Готовые дома: ${rows.join('; ')}.`;
}

/** price (70 §70.2.3) */
export const priceText = (asOf: string, variant: 'full' | 'short') =>
  tp(
    variant === 'short'
      ? `Цены на ${dateLegal(asOf)}, не оферта.`
      : `Цены на ${dateLegal(asOf)}. Вид из окон — оценка по рельефу на ${dateLegal(asOf)}, не гарантия. Информация на сайте не является публичной офертой (ст. 437 ГК РФ).`,
  );

export const RENDER_TEXT = tp(
  'Архитектурная визуализация. Облик, материалы и благоустройство могут отличаться. Не является публичной офертой.',
);

/** demo (70 §70.15.2) */
export const demoFooterText = (epoch: string, marketAt: string) =>
  tp(
    `Демо-проект: компания, ЖК, цены и документы вымышлены, изображения созданы с помощью ИИ. Легенда на ${dateLegal(epoch)}, рынок на ${dateLegal(marketAt)}.`,
  );
export const DEMO_FORM_TEXT = tp('Это демо: заявка никуда не уйдёт.');
/** Строка печати (70 §70.15.5): плашка DemoBar не печатается, вместо неё — эта строка и адрес страницы */
export const DEMO_PRINT_TEXT = 'Демо-проект: компания и цены вымышлены';
export const DEMO_OG_TEXT = 'Демо · Визуализация · ИИ';
