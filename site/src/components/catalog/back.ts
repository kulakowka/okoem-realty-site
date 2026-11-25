// Состояние выдачи из браузера (render.ts, more.ts; в путь T29 не входит): отметки ♡ ⇄ карточек и позиция для
// возврата «лот → назад» без bfcache (20 §20.8.4, §20.25 п. 8) — «Показано» и позиция в history.state (позицию перед
// уходом пишет keepY). Одним чанком: у отметок и позиции одни и те же читатели. Chrome без bfcache восстанавливает прокрутку до дорисовки — в блоки под короткой SSR-выдачей, а якорь
// прокрутки после дорисовки уводит страницу ещё дальше; после дорисовки позиция возвращается, если пользователь её не
// трогал.
type St = { shown?: number; y?: number } | null;

/** Прокрутка до дорисовки: её сравнит restoreY — пользователь не трогал страницу, если она там, где её поставил браузер */
export const markY = () => ({ y: scrollY, max: document.documentElement.scrollHeight - innerHeight });

/** После дорисовки до «Показано»: вернуть сохранённую позицию, если прокрутка — браузерная (или упёрлась в конец) */
export function restoreY(before: { y: number; max: number }) {
  const y = (history.state as St)?.y;
  if (!y) return;
  const browser = Math.abs(before.y - y) < 2 || before.y >= before.max - 2;
  if (browser && Math.abs(scrollY - y) > 1) scrollTo(0, y);
}

let kept = false;
/**
 * Позиция выдачи — в history.state перед уходом (переход по ссылке, закрытие вкладки), когда «Показано» больше
 * страницы: возврат без bfcache дорисует выдачу и вернёт её. Ставят more.ts и render.ts — один раз
 */
export function keepY() {
  if (kept) return;
  kept = true;
  const save = () => {
    const st = history.state as St;
    if ((st?.shown ?? 0) > 24) history.replaceState({ ...st, y: Math.round(scrollY) }, '');
  };
  addEventListener('pagehide', save);
  document.addEventListener('click', (e) => (e.target as Element).closest?.('a[href]') && save(), true);
}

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
