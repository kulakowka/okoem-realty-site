// Тексты <Disclaimer> (70 §70.2–70.3, §70.15): только из данных через tp(), литералов юрлиц, номеров и дат нет.
// Очереди — QueueLegal из lib/catalog (getQueueLegal, queuesOf) через адаптер каркаса layout/chrome-data.ts.
import { NBSP, dateLegal } from '~/lib/format';
import { tp } from '~/lib/typograf';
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

/** Очереди оговорки: точечно `queue`, все очереди ЖК или — без обоих — все очереди сайта; concept — никогда */
export function queuesFor(o: { zhk?: ZhkId; queue?: string }): QueueLegal[] {
  if (o.queue) return [getQueueLegal(o.queue)];
  if (o.zhk) return queuesOf(o.zhk);
  return ZHK_ORDER.flatMap((z) => queuesOf(z));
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
