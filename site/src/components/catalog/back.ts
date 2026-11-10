// Возврат «лот → назад» без bfcache (20 §20.8.4, §20.25 п. 8): «Показано» и позиция уже в history.state (позицию перед
// уходом пишет keepY, cards.ts). Chrome без bfcache восстанавливает прокрутку до дорисовки — в блоки под короткой
// SSR-выдачей, а якорь прокрутки после дорисовки уводит страницу ещё дальше; после дорисовки позиция возвращается,
// если пользователь её не трогал. Чанк — только на пути возврата (more.ts, render.ts).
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
