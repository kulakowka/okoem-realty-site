// Dz выдачи строками (20 §20.8.1, §20.8.3–20.8.4, 70 §70.3.3–70.3.4): текст — побуквенно zhkText() core (тест), но
// застройщик и сданный ЖК — каждый своим узлом с data-queues: движок удаляет строки ЖК вне текущей выдачи («клиент
// только удаляет строки»), SSR несёт все очереди пресета. Один застройщик (А) и один сданный ЖК (В) — одной строкой.
// Dz, который снимает клиент (live), несёт рядом <template> с текстом «один ЖК» (А/В) каждой строки: осталась одна
// строка — абзац становится текстом этого ЖК, а не Б/Г в единственном числе (ревью r3 spec P1-2).
// TODO(core): строки Dz — в <Disclaimer kind="zhk" queues lines> (просьба), тогда этот модуль уходит.
import { NBSP } from '~/lib/format';
import { tp } from '~/lib/typograf';
import { SITE_DEMO, getQueueLegal, queuesOf, type QueueLegal } from '../layout/chrome-data';
import { zhkText, type Part } from '../ui/disclaimer';
import type { ProjectId } from '~/types/catalog';

/** Узел строки: текст (с разделителем впереди у не первой), очереди ЖК и его текст «один ЖК» */
export interface DzItem {
  queues: string[];
  text: string;
  /** zhkText(очереди строки) — А (строящийся, ссылка — его декларация) или В (сданный) */
  one: Part[];
}
/** Группа: «Застройщики: …. Проектные декларации — на наш.дом.рф ↗» или «Готовые дома: …» */
export interface DzGroup {
  queues: string[];
  head: string;
  items: DzItem[];
  /** Хвост после строк: части (ссылка — объект) */
  tail: Part[];
}
export type Dz = { one: Part[] } | { groups: DzGroup[] };

const nth = (n: number) => `${n}-я очередь`;
const byZhk = (qs: readonly QueueLegal[]) => {
  const m = new Map<ProjectId, QueueLegal[]>();
  for (const q of qs) m.set(q.projectId, [...(m.get(q.projectId) ?? []), q]);
  return [...m.values()];
};

/** Dz очередей выдачи (порядок — как у zhkText: по первому появлению ЖК) */
export function dzOf(ids: readonly string[]): Dz {
  const qs = ids.map((id) => getQueueLegal(id));
  const live = byZhk(qs.filter((q) => q.saleState !== 'built'));
  const built = byZhk(qs.filter((q) => q.saleState === 'built'));
  if ((live.length === 1 && !built.length) || (!live.length && built.length === 1)) return { one: zhkText(qs) };
  const groups: DzGroup[] = [];
  if (live.length) {
    const first = live[0]![0]!;
    if (!first.declaration) throw new Error(`[dz] у ${first.id} нет декларации (70 §70.3.2)`);
    groups.push({
      queues: live.flat().map((q) => q.id),
      head: tp('Застройщики:'),
      items: live.map((list, k) => {
        const q = list[0]!;
        const outside = queuesOf(q.projectId).length > list.length || q.projectId === 'vl'; // ВЛ: vl-2 в concept (D82)
        const queue = outside && list.length === 1 ? `, ${nth(q.n)}` : '';
        return {
          queues: list.map((x) => x.id),
          text: `${k ? ', ' : ' '}${tp(`${q.developerName} (ЖК «${q.commercialName}»${queue})`)}`,
          one: zhkText(list),
        };
      }),
      tail: [
        `${tp('. Проектные декларации — на')}${NBSP}`,
        { href: first.declaration.url, text: 'наш.дом.рф' },
        `${NBSP}${tp(`↗${SITE_DEMO ? ' (демо: юрлица вымышлены)' : ''}.`)}`, // «наш.дом.рф ↗» — неразрывно, как zhkText
      ],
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

/** Плоский текст частей (тест равенства с zhkText и гейт [legal-zhk]) */
export const partsText = (ps: readonly Part[]) => ps.map((p) => (typeof p === 'string' ? p : p.text)).join('');
export const dzText = (d: Dz) =>
  'one' in d ? partsText(d.one) : d.groups.map((g) => g.head + g.items.map((i) => i.text).join('') + partsText(g.tail)).join('');

// ── HTML строк (set:html: пробелы и разделители — ровно как в тексте, форматтер разметки их не трогает) ──

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/**
 * Номер разрешения «№ 50-00-000103-2025» — одним куском (.nowrap): иначе строка рвётся на дефисе ([hyphen], ревью r2
 * spec P1-2). Текст тот же, что у zhkText (тест побуквенный), меняется только разметка
 */
const text = (s: string) => esc(s).replace(/№[\s\u00a0][\d-]+/gu, (m) => `<span class="nowrap">${m}</span>`);
/** Внешняя ссылка — как ExtLink core (70 §70.2.2 п. 5): noopener, новая вкладка, vh-пояснение, без пробелов внутри */
const link = (p: { href: string; text: string }) =>
  `<a href="${esc(p.href)}" rel="noopener" target="_blank">${esc(p.text)}<span class="vh"> (откроется в новой вкладке)</span></a>`;
const parts = (ps: readonly Part[]) => ps.map((p) => (typeof p === 'string' ? text(p) : link(p))).join('');

/** Содержимое p.disclaimer: строки — span.cat-dz__g / span.cat-dz__i с data-queues */
export function dzHtml(d: Dz): string {
  if ('one' in d) return parts(d.one);
  return d.groups
    .map(
      (g) =>
        `<span class="cat-dz__g" data-queues="${g.queues.join(' ')}">${esc(g.head)}${g.items
          .map((i) => `<span class="cat-dz__i" data-queues="${i.queues.join(' ')}">${text(i.text)}</span>`)
          .join('')}${parts(g.tail)}</span>`,
    )
    .join('');
}

/**
 * Содержимое <template> рядом с Dz, который снимает клиент (QueueDz live, dz-live.ts): на каждую строку — span с её
 * data-queues и текстом «один ЖК» (А/В). Dz одной строкой — пусто (снимать нечего)
 */
export const dzOneHtml = (d: Dz): string =>
  'one' in d
    ? ''
    : d.groups
        .flatMap((g) => g.items)
        .map((i) => `<span data-queues="${i.queues.join(' ')}">${parts(i.one)}</span>`)
        .join('');
