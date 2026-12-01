// Цели (D58): [data-goal] → событие `goal` {name, params}. Метрику подключает convert (lib/metrika.ts, после согласия);
// без неё событие просто никто не слушает — сети нет.
/** Событие документа: `goal`, `param` (Метрика convert), `toast` */
export const ev = (type: string, detail: object) => document.dispatchEvent(new CustomEvent(type, { detail }));

export function goal(name: string, params?: Record<string, unknown>) {
  ev('goal', { name, params });
}

export function initGoals() {
  document.addEventListener('click', (e) => {
    const el = (e.target as Element).closest?.<HTMLElement>('[data-goal]');
    if (el?.dataset.goal) goal(el.dataset.goal);
  });
  // Параметр визита `lot_view` (80 §80.14, D139 п. 10): hero лота — первый `main [data-lot]` вне карточек и ячеек
  // (T08, T08t; на T07 и в выдаче первый [data-lot] — карточка). Раз на загрузку страницы (bfcache не повторяет):
  // параметры визита Метрики сливаются, повтор того же лота визит не портит. Метрику convert подключает в idle после
  // согласия, а frame — тоже в idle: событие — через 3 с после frame, когда слушатель `param` уже есть
  const el = document.querySelector<HTMLElement>('main [data-lot]');
  if (el && !el.closest('article, li, td')) setTimeout(() => ev('param', { name: 'lot_view', value: { lot: el.dataset.lot } }), 3e3);
}
