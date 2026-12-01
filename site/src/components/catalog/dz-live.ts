// Строки Dz на клиенте (20 §20.8.3, §20.21): движок выдачи и T29 снимают строки ЖК вне показанных лотов. Отдельный
// модуль: «Показать ещё» без движка (more.ts) карточки берёт, а Dz не трогает.
// Инвариант гейта [legal-zhk] (70 §70.3.6): текст Dz = zhkText(data-queues) побуквенно, data-queues ⊇ очередей цен.
// Строка — ЖК целиком (все его очереди пресета), поэтому снятие строк сохраняет текст Б/Г; остался один ЖК — текст
// А или В этого ЖК из <template> сразу за абзацем (<Disclaimer lines> core через QueueDz live, D138; ревью r3 spec P1-2); ссылка «наш.дом.рф» группы — та
// же, что в тексте «один ЖК» первой оставшейся строки (декларация её первой очереди, как у zhkText).

/** Строка Dz: очереди ЖК и его текст «один ЖК» (узел из <template>; в тестах — строка) */
export interface DzRow<T = unknown> {
  q: string[];
  one?: T;
}
export type DzPlan<R extends DzRow> = { one: R } | { keep: R[][] };

/**
 * Что останется от Dz по очередям выдачи `live` (пусто — все строки): строки групп, где есть очередь выдачи; один ЖК на
 * весь абзац — его текст А/В
 */
export function planDz<R extends DzRow>(groups: readonly (readonly R[])[], live: ReadonlySet<string>): DzPlan<R> {
  const keep = groups.map((g) => (live.size ? g.filter((r) => r.q.some((q) => live.has(q))) : [...g]));
  const rows = keep.flat();
  const single = rows.length === 1 ? rows[0] : undefined;
  return single?.one ? { one: single } : { keep: keep.filter((g) => g.length) };
}

/** Разделитель перед первой оставшейся строкой группы — прочь («, ООО …» → « ООО …», «; ЖК …» → « ЖК …») */
export const lead = (text: string) => text.replace(/^[,;] /, ' ');

/** Исходник Dz (копия SSR) и тексты «один ЖК» его строк по data-queues */
const pristine = new WeakMap<Element, { proto: Element; ones: Map<string, Element> }>();

/**
 * Строки Dz (QueueDz live) — только ЖК очередей `live`. Строки снимаются с копии исходного Dz (при расширении выдачи
 * вернутся), узел Dz — тот же: на T15q он LCP-узел, и замена узла давала «LCP-узел удалён из DOM» ([lcp], ревью r2).
 * Возвращает этот же узел.
 */
export function pruneDz(p: Element, live: ReadonlySet<string>): Element {
  let src = pristine.get(p);
  if (!src) {
    const tpl = p.nextElementSibling;
    if (!(tpl instanceof HTMLTemplateElement) || !p.querySelector('.disclaimer__i')) return p;
    const ones = [...tpl.content.children].map((x) => [(x as HTMLElement).dataset.queues ?? '', x] as const);
    src = { proto: p.cloneNode(true) as Element, ones: new Map(ones) };
    pristine.set(p, src);
  }
  const d = src.proto.cloneNode(true) as HTMLElement;
  const el = p as HTMLElement;
  const qs = (x: HTMLElement) => x.dataset.queues ?? '';
  const groups = [...d.querySelectorAll<HTMLElement>('.disclaimer__g')];
  const rows = groups.map((g) => [...g.querySelectorAll<HTMLElement>('.disclaimer__i')]);
  const models = rows.map((g) => g.map((i) => ({ q: qs(i).split(' '), one: src.ones.get(qs(i)), i })));
  const plan = planDz(models, live);
  if ('one' in plan) {
    // текст А/В этого ЖК — копия узлов <template> (zhkText его очередей), а не Б/Г в единственном числе
    p.replaceChildren(...(plan.one.one?.cloneNode(true).childNodes ?? []));
    el.dataset.queues = plan.one.q.join(' ');
    return p;
  }
  const kept = new Set(plan.keep.flat().map((r) => r.i));
  const keep: string[] = [];
  groups.forEach((g, k) => {
    const items = (rows[k] ?? []).filter((i) => {
      if (kept.has(i)) return true;
      i.remove();
      return false;
    });
    if (!items.length) return g.remove();
    const first = items[0] as HTMLElement;
    const t = first.firstChild as Text;
    t.data = lead(t.data);
    // ссылка «наш.дом.рф» группы застройщиков — декларация первого оставшегося ЖК (как у zhkText)
    const href = src.ones.get(qs(first))?.querySelector('a')?.getAttribute('href');
    const a = g.querySelector<HTMLAnchorElement>(':scope > a');
    if (href && a) a.href = href;
    for (const i of items) keep.push(...qs(i).split(' '));
  });
  const head = d.querySelector('.disclaimer__g')?.firstChild as Text | null;
  if (head) head.data = head.data.trimStart();
  p.replaceChildren(...d.childNodes);
  el.dataset.queues = keep.join(' ');
  return p;
}
