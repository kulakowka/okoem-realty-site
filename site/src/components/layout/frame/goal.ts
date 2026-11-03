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
}
