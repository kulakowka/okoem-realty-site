// Цели (D58): [data-goal] → событие `goal` {name, params}. Метрику подключает convert (lib/metrika.ts, после согласия);
// без неё событие просто никто не слушает — сети нет.
export function goal(name: string, params?: Record<string, unknown>) {
  document.dispatchEvent(new CustomEvent('goal', { detail: { name, params } }));
}

export function initGoals() {
  document.addEventListener('click', (e) => {
    const el = (e.target as Element).closest?.<HTMLElement>('[data-goal]');
    if (el?.dataset.goal) goal(el.dataset.goal);
  });
  lotView();
}

/**
 * Параметр визита `lot_view` (80 §80.14, D139 п. 10): hero лота — первый `main [data-lot]` вне карточек и ячеек
 * (T08, T08t; на T07 и в выдаче первый [data-lot] — карточка). Раз на загрузку страницы (bfcache не повторяет):
 * параметры визита Метрики сливаются, повтор того же лота визит не портит, а новый ключ хранилища — вне реестра
 * STORAGE convert. Метрику convert подключает в idle после согласия — событие уходит после неё (idle + 2 с)
 */
function lotView() {
  const el = document.querySelector<HTMLElement>('main [data-lot]');
  const lot = el && !el.closest('article, li, td') ? el.dataset.lot : undefined;
  if (lot)
    (window.requestIdleCallback ?? setTimeout)(() =>
      setTimeout(() => document.dispatchEvent(new CustomEvent('param', { detail: { name: 'lot_view', value: { lot } } })), 2000),
    );
}
