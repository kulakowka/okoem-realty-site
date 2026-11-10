// Тост (30 §30.7.3, 40 §40.6.5): popover="manual", role="status", 6 с, пауза по hover и focus-within. Текст — textContent;
// действие — ссылка после текста (♡ → [Открыть], дубль ссылки шапки — 2.2.1).
let el: HTMLElement | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

function ensure(): HTMLElement {
  if (el) return el;
  el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('popover', 'manual');
  el.setAttribute('role', 'status');
  const hold = () => clearTimeout(timer);
  const resume = () => (timer = setTimeout(() => el?.hidePopover(), 6000));
  el.addEventListener('pointerenter', hold);
  el.addEventListener('pointerleave', resume);
  el.addEventListener('focusin', hold);
  el.addEventListener('focusout', resume);
  document.body.append(el);
  return el;
}

export function toast(text: string, link?: { href: string; label: string }) {
  const t = ensure();
  t.textContent = text;
  if (link) {
    const a = document.createElement('a');
    a.className = 'toast__act';
    a.href = link.href;
    a.textContent = link.label;
    t.append(' ', a);
  }
  if (!t.matches(':popover-open')) t.showPopover();
  clearTimeout(timer);
  timer = setTimeout(() => t.hidePopover(), 6000);
}
