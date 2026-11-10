// Строки Dz на клиенте (20 §20.8.3, §20.21): движок выдачи и T29 удаляют строки ЖК вне показанных лотов. Отдельный
// модуль: «Показать ещё» без движка (more.ts) карточки берёт, а Dz не трогает.
const pristine = new WeakMap<Element, Element>();
/**
 * Строки Dz (QueueDz) — только очередей `live` (20 §20.8.3: клиент только удаляет строки); пусто — все строки SSR.
 * Строки снимаются с копии исходного Dz (при расширении выдачи вернутся), узел Dz — тот же: на T15q он LCP-узел, и
 * замена узла давала «LCP-узел удалён из DOM» ([lcp], ревью r2). Возвращает этот же узел.
 */
export function pruneDz(p: Element, live: ReadonlySet<string>): Element {
  let proto = pristine.get(p);
  if (!proto) {
    if (!p.querySelector('.dz-i')) return p;
    proto = p.cloneNode(true) as Element;
    pristine.set(p, proto);
  }
  const d = proto.cloneNode(true) as HTMLElement;
  const qs = (el: HTMLElement) => (el.dataset.queues ?? '').split(' ');
  if (live.size) for (const i of d.querySelectorAll<HTMLElement>('.dz-i')) if (!qs(i).some((q) => live.has(q))) i.remove();
  const keep: string[] = [];
  for (const g of d.querySelectorAll<HTMLElement>('.dz-g')) {
    const items = g.querySelectorAll<HTMLElement>('.dz-i');
    if (!items.length) {
      g.remove();
      continue;
    }
    const t = items[0]?.firstChild as Text;
    t.data = t.data.replace(/^[,;] /, ' '); // разделитель первой строки — прочь
    for (const i of items) keep.push(...qs(i));
  }
  const head = d.querySelector('.dz-g')?.firstChild as Text | null;
  if (head) head.data = head.data.trimStart();
  p.replaceChildren(...d.childNodes);
  (p as HTMLElement).dataset.queues = keep.join(' ');
  return p;
}
