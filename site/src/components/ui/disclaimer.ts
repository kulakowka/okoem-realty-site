// Тексты <Disclaimer> (70 §70.2–70.3, §70.15): только из данных через tp(), литералов юрлиц, номеров и дат нет.
// TODO(data): очереди — getQueueLegal() из lib/catalog; до неё — фикстура каркаса (layout/chrome-data.ts).
import { dateText } from '~/lib/format';
import { tp } from '~/lib/typograf';
import { SITE_DEMO, getQueueLegal, queuesOf, type QueueLegalChrome } from '../layout/chrome-data';
import type { ZhkId } from '~/types/contracts';

/** Часть текста: строка или ссылка на наш.дом.рф (внешняя, ↗) */
export type Part = string | { href: string; text: string };

const DEMO_TAIL = ' (демо: юрлица вымышлены)';
const nashDom = (q: QueueLegalChrome): Part => ({ href: q.declaration?.url ?? '', text: 'наш.дом.рф' });
const nth = (n: number) => `${n}-я очередь`;

/** Очереди оговорки: точечно `queue`, все очереди ЖК или — без обоих — все очереди сайта; concept — никогда */
export function queuesFor(o: { zhk?: ZhkId; queue?: string }): QueueLegalChrome[] {
  if (o.queue) return [getQueueLegal(o.queue)];
  if (o.zhk) return queuesOf(o.zhk);
  return (['tz', 'oy', 'vl', 'sl', 'sg'] as ZhkId[]).flatMap(queuesOf);
}

/** Строящиеся очереди одного застройщика (ЖК) — одна запись; «{n}-я очередь», если у ЖК есть очередь вне блока */
function builders(qs: QueueLegalChrome[]) {
  const by = new Map<ZhkId, QueueLegalChrome[]>();
  for (const q of qs) by.set(q.zhk, [...(by.get(q.zhk) ?? []), q]);
  return [...by.values()].map((list) => {
    const first = list[0] as QueueLegalChrome;
    const outside = queuesOf(first.zhk).length > list.length || first.zhk === 'vl'; // ВЛ: vl-2 в concept (D82)
    return { q: first, queue: outside && list.length === 1 ? nth(first.n) : undefined };
  });
}

/** Тексты zhk (70 §70.3.3): А — один ЖК в продаже, Б — несколько, В — сданный, Г — Б + сданные */
export function zhkText(qs: QueueLegalChrome[]): Part[] {
  const live = qs.filter((q) => q.status !== 'built');
  const built = qs.filter((q) => q.status === 'built');
  const tail = SITE_DEMO ? DEMO_TAIL : '';
  const out: Part[] = [];
  const b = builders(live);
  if (b.length === 1 && built.length === 0) {
    const [{ q, queue }] = b as [(typeof b)[number]];
    out.push(tp(`Застройщик${queue ? ` (${queue})` : ''} — ${q.developerName}. Проектная декларация — на `), nashDom(q), tp(` ↗${tail}.`));
    return out;
  }
  if (b.length) {
    const list = b.map(({ q, queue }) => `${q.developerName} (ЖК «${q.commercialName}»${queue ? `, ${queue}` : ''})`).join(', ');
    out.push(tp(`Застройщики: ${list}. Проектные декларации — на `), nashDom(b[0]!.q), tp(` ↗${tail}.`));
  }
  if (built.length) out.push(...(b.length ? [' '] : []), tp(builtText(built, b.length > 0)));
  return out;
}

function builtText(qs: QueueLegalChrome[], inList: boolean): string {
  const byZhk = new Map<string, QueueLegalChrome[]>();
  for (const q of qs) byZhk.set(q.commercialName, [...(byZhk.get(q.commercialName) ?? []), q]);
  if (!inList && byZhk.size === 1) {
    const list = [...byZhk.values()][0] as QueueLegalChrome[];
    const dev = (list[0] as QueueLegalChrome).developerName;
    if (list.length === 1) {
      const q = list[0] as QueueLegalChrome;
      return `Продавец — ${dev}. Дом введён в эксплуатацию ${dateText(q.rve!.date)}, разрешение № ${q.rve!.number}.`;
    }
    const parts = list.map((q) => `${nth(q.n)} — ${dateText(q.rve!.date)}, разрешение № ${q.rve!.number}`).join('; ');
    return `Продавец — ${dev}. Дома введены в эксплуатацию: ${parts}.`;
  }
  const rows = [...byZhk.entries()].map(([name, list]) => {
    const nums = list.map((q) => `№ ${q.rve!.number}`).join(', ');
    return `ЖК «${name}» — продавец ${(list[0] as QueueLegalChrome).developerName}, введён в эксплуатацию, ${list.length > 1 ? 'разрешения' : 'разрешение'} ${nums}`;
  });
  return `Готовые дома: ${rows.join('; ')}.`;
}

/** price (70 §70.2.3) */
export const priceText = (asOf: string, variant: 'full' | 'short') =>
  tp(
    variant === 'short'
      ? `Цены на ${dateText(asOf)}, не оферта.`
      : `Цены на ${dateText(asOf)}. Вид из окон — оценка по рельефу на ${dateText(asOf)}, не гарантия. Информация на сайте не является публичной офертой (ст. 437 ГК РФ).`,
  );

export const RENDER_TEXT = tp(
  'Архитектурная визуализация. Облик, материалы и благоустройство могут отличаться. Не является публичной офертой.',
);

/** demo (70 §70.15.2) */
export const demoFooterText = (epoch: string, marketAt: string) =>
  tp(
    `Демо-проект: компания, ЖК, цены и документы вымышлены, изображения созданы с помощью ИИ. Легенда на ${dateText(epoch)}, рынок на ${dateText(marketAt)}.`,
  );
export const DEMO_FORM_TEXT = tp('Это демо: заявка никуда не уйдёт.');
export const DEMO_OG_TEXT = 'Демо · Визуализация · ИИ';
