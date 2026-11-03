// tel: на десктопе (80 §80.9) — чанк frame форм по требованию (после копии номера, без зависимостей): текст ссылки на
// 2 с — «Номер скопирован» в role=status, ширина ссылки не прыгает (фиксируется по текущей). Иконки ссылки остаются.
const busy = new WeakSet<Element>();

export function copied(a: HTMLAnchorElement): void {
  const t = [...a.childNodes].reverse().find((n) => n.nodeType === 3 && n.textContent!.trim());
  if (!t || busy.has(a)) return;
  busy.add(a);
  const s = document.createElement('span');
  s.setAttribute('role', 'status');
  a.style.minInlineSize = `${a.offsetWidth}px`;
  t.replaceWith(s);
  requestAnimationFrame(() => (s.textContent = 'Номер скопирован'));
  setTimeout(() => {
    s.replaceWith(t);
    a.style.minInlineSize = '';
    busy.delete(a);
  }, 2000);
}
