// Открытие #lead и переход к #zayavka (80 §80.2.2): модуль frame форм по требованию — грузится import() на первом
// command и заранее в idle, без зависимостей (обёртку __vitePreload плагин core снимает только у таких чанков).
// Клон: <template id="tpl-lead-{form}">, иначе inline-форма той же `form` (значения по умолчанию, id `{id}-…` →
// `lead-…`), для callback — шаблон из самого #lead. data-ctx источника (главнее SSR) → скрытое поле ctx, место →
// data-place формы, data-intent → <lead-form>. Затем закрыть #napisat, showModal(), разбудить остров через L1.
let cb: Element | null | undefined;

const placeOf = (el: Element) => el.closest<HTMLElement>('[data-place]')?.dataset.place ?? 'page';
/** Разбудить остров через L1: focusin внутри [data-load] → import() острова */
export const wake = (el?: Element | null) => el?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));

function merge(lf: Element, src: HTMLElement) {
  const f = lf.querySelector('form')!;
  const c = f.elements.namedItem('ctx') as HTMLInputElement;
  try {
    c.value = JSON.stringify({ ...JSON.parse(c.value || '{}'), ...JSON.parse(src.dataset.ctx || '{}') });
  } catch {}
  f.dataset.place = placeOf(src);
  if (src.dataset.intent) (lf as HTMLElement).dataset.intent = src.dataset.intent;
}

export function openLead(src?: HTMLElement): void {
  const d = document.getElementById('lead') as HTMLDialogElement;
  cb ??= d.querySelector<HTMLTemplateElement>('.lead-slot template')?.content.firstElementChild;
  const f = (src as HTMLButtonElement | undefined)?.value || 'callback';
  const tpl = document.getElementById(`tpl-lead-${f}`) as HTMLTemplateElement | null;
  const inline = !tpl && f !== 'callback' ? document.querySelector(`[name=lead][value^="${f} "]`)?.closest('lead-form') : null;
  const node = (tpl?.content.firstElementChild ?? inline ?? cb)?.cloneNode(true) as Element | undefined;
  if (!node) return d.showModal();
  if (inline) {
    const p = (node.querySelector('[name=ctx]') as HTMLElement).id.slice(0, -3);
    node.removeAttribute('id');
    for (const el of node.querySelectorAll('*'))
      for (const a of ['id', 'for', 'aria-describedby']) {
        const v = el.getAttribute(a);
        if (v) el.setAttribute(a, v.replaceAll(p, 'lead-'));
      }
    node.querySelector('form')!.reset();
  }
  d.querySelector('.lead-slot')!.replaceChildren(node);
  node.querySelectorAll<HTMLButtonElement>('[data-nojs-off]').forEach((b) => (b.disabled = false));
  if (src) merge(node, src);
  (document.getElementById('napisat') as HTMLDialogElement | null)?.close();
  d.showModal();
  wake(node);
}

/** Ссылка #zayavka: контекст ссылки — в inline-форму, фокус на первое пустое поле */
export function toZayavka(a: HTMLElement): void {
  const lf = document.getElementById('zayavka');
  if (!lf) return;
  merge(lf, a);
  const el = [...lf.querySelectorAll<HTMLInputElement>('.field__input')].find((x) => !x.value);
  requestAnimationFrame(() => el?.focus({ preventScroll: true }));
}
