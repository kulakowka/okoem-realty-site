// Фокус и слои (2.4.11, D102 п. 4) — функции для page.evaluate: общие для e2e/keyboard.spec.ts и e2e/cookie.spec.ts.

/**
 * Фокус перекрыт слоем (2.4.11): точка — первый прямоугольник строки (`getClientRects()[0]`: у многострочной inline-ссылки
 * центр bbox попадает на соседнюю строку — ревью content r1 spec), перекрытие — только попадание в fixed/sticky-слой,
 * который не содержит элемент (шапка, подменю, бар, cookie); внутри SVG — фон той же схемы не в счёт.
 * Возвращает подпись активного элемента и слой поверх (пусто — не перекрыт); null — фокуса на странице нет.
 */
export function focusProbe(): { id: string; by: string } | null {
  const f = document.activeElement as HTMLElement | null;
  if (!f || f === document.body || f.closest('dialog, [popover]')) return null;
  // скрытый контрол (`input.vh` в чипе) виден подписью — её и проверяем на перекрытие
  const r0 = f.getBoundingClientRect();
  const a = (r0.width < 4 || r0.height < 4 ? (f.closest('label') ?? f.parentElement) : f) as HTMLElement;
  const id = a.outerHTML.slice(0, 80).replace(/\s+/g, ' ');
  const box = [...a.getClientRects()].find((r) => r.width > 1 && r.height > 1) ?? a.getBoundingClientRect();
  if (!box.width || !box.height) return { id, by: '' };
  const x = Math.min(Math.max(box.left + Math.min(box.width / 2, 12), 0), innerWidth - 1);
  const y = Math.min(Math.max(box.top + box.height / 2, 0), innerHeight - 1);
  const hit = document.elementFromPoint(x, y);
  if (!hit || a.contains(hit) || hit.contains(a)) return { id, by: '' };
  if (a.closest('svg') && hit.closest('svg') === a.closest('svg')) return { id, by: '' };
  for (let el: Element | null = hit; el; el = el.parentElement) {
    const pos = getComputedStyle(el).position;
    if (pos === 'fixed' || pos === 'sticky') return el.contains(a) ? { id, by: '' } : { id, by: el.outerHTML.slice(0, 60) };
  }
  return { id, by: '' };
}

/**
 * Равномерная выборка фокусируемого в #main до конца страницы (ревью qa r2 P2-24: 40 Tab почти не выходили за шапку):
 * метит `data-qa-pick="i"` элемент ПЕРЕД каждой выбранной целью — тест ставит на него фокус без прокрутки и жмёт Tab,
 * браузер ведёт и прокручивает фокус, как с клавиатуры. Возвращает число меток.
 */
export function sampleMain(o: number | { max: number; root: string }): number {
  // root — другая область каркаса (футер, открытый #menu; ревью core r1 design): диалог-корень не исключается
  const { max, root } = typeof o === 'number' ? { max: o, root: '#main' } : o;
  const host = document.querySelector(root);
  const sel = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex]:not([tabindex="-1"])';
  const all = [...(host?.querySelectorAll<HTMLElement>(`:is(${sel})`) ?? [])].filter((el) => {
    const shut = el.closest('dialog, [popover], [inert], template');
    return el.checkVisibility() && (!shut || shut.contains(host)) && !(el as HTMLButtonElement).disabled;
  });
  const n = Math.min(max, all.length);
  for (const el of document.querySelectorAll('[data-qa-pick]')) el.removeAttribute('data-qa-pick');
  for (let i = 0; i < n; i++) all[Math.max(0, Math.floor(((i + 1) * all.length) / (n + 1)) - 1)].setAttribute('data-qa-pick', String(i));
  return n;
}

/** Фокус на метку выборки без прокрутки; false — метки нет или фокус не встал */
export function focusPick(k: string): boolean {
  const el = document.querySelector<HTMLElement>(`[data-qa-pick="${k}"]`);
  el?.focus({ preventScroll: true });
  return !!el && document.activeElement === el;
}
