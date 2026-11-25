// Отметки ♡ ⇄ и фокус пачки «Ещё» для карточек выдачи (render.ts, more.ts): без чанка списков T29 и lib/storage —
// формат 80 §80.12 `{v:1, items}` (пишет frame core); массив id — запись frame core до v1. Позиция возврата — в more.ts:
// она грузится только на своём пути, а не на заходе с ? (T15q `query` ≤ 16, D127).
/**
 * id отмеченных ♡ или ⇄ из хранилища — без чанка списков T29 и lib/storage: формат 80 §80.12 `{v:1, items}` (пишет
 * frame core); массив id — запись frame core до v1
 */
export function listIds(key: 'fav.v1' | 'cmp.v1'): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null') as { items?: { id?: unknown }[] } | unknown[] | null;
    const xs = Array.isArray(v) ? v : (v?.items ?? []).map((x) => x?.id);
    return new Set(xs.filter((x): x is string => typeof x === 'string'));
  } catch {
    return new Set();
  }
}

/** ♡ и ⇄ разом — aria-pressed карточек */
export const pressedIds = () => ({ fav: listIds('fav.v1'), cmp: listIds('cmp.v1') });

/** Первая карточка пачки «Ещё» (с индекса `from` среди карточек) — в фокус без прокрутки (2.4.3; render.ts, more.ts) */
export function focusFirst(list: Element, from: number) {
  const li = list.querySelectorAll<HTMLElement>('.cat-results__li')[from];
  if (!li) return;
  li.tabIndex = -1;
  li.focus({ preventScroll: true });
}
