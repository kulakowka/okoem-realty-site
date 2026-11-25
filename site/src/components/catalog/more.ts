// «Показать ещё 24» без движка (20 §20.8.4): выдача в состоянии SSR (чистый путь, без ввода) — порядок её лотов SSR уже
// знает (data-json `o`: строки catalog.json в порядке выдачи), так что «Ещё» не тянет фильтр, URL-состояние и фасеты —
// только JSON и карточки (§7.3 Ж). Пачка ≤ 24 узла за кадр, «Показано» — в history.state (тот же ключ, что у движка:
// он продолжит с этого места). Возврат «лот → назад» без bfcache — дорисовка до «Показано» из history.state, позиция —
// markY/restoreY/keepY ниже (их же зовёт render.ts чанком этого модуля: отдельный файл стоил бы графу движка, D127).
import { load, yieldToMain } from './data';
import { cardNode, type CardCfg } from './cards';
import { focusFirst, pressedIds } from './pressed';
import type { LotFilter } from './islands/lot-filter';

// ── Позиция выдачи (20 §20.8.4, §20.25 п. 8): «Показано» и позиция в history.state; Chrome без bfcache восстанавливает
// прокрутку до дорисовки — в блоки под короткой SSR-выдачей, а якорь прокрутки после дорисовки уводит страницу ещё
// дальше; после дорисовки позиция возвращается, если пользователь её не трогал ──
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
 * страницы: возврат без bfcache дорисует выдачу и вернёт её. Ставят «Ещё» и render.ts — один раз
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

interface Cfg extends CardCfg {
  /** Порядок SSR-выдачи: индексы строк catalog.json */
  o: number[];
}
const PAGE = 24;
let queue = Promise.resolve();

/** Ячеек выдачи (карточки + квиз) после «Ещё»: следующая страница или `upto` («Показано» из history.state) */
export const nextShown = (cells: number, upto?: number) => Math.max(cells + PAGE, upto ?? 0);

/**
 * Ещё одна страница выдачи SSR (или до `upto` ячеек); клики подряд — по очереди. Сбой JSON — строка ошибки с
 * [Повторить] (её ведёт движок)
 */
export const more = (root: LotFilter, upto?: number) =>
  (queue = queue
    .then(() => step(root, upto))
    .catch(() => {
      const err = root.querySelector<HTMLElement>('.flt-error');
      if (err) err.hidden = false;
    }));

async function step(root: LotFilter, upto?: number) {
  const cfg = JSON.parse(root.dataset.json ?? '{}') as Cfg;
  const data = await load(false, root.res);
  const list = root.querySelector('.cat-results') as HTMLOListElement;
  const tpl = root.querySelector('#tpl-lot-tile') as HTMLTemplateElement;
  const quiz = list.querySelector('.cat-quiz') ? 1 : 0; // 9-я ячейка: карточек на одну меньше ячеек
  const n = cfg.o.length;
  const from = list.querySelectorAll('.cat-results__li').length;
  const shown = nextShown(from + quiz, upto);
  const to = Math.min(n, shown - quiz);
  const pressed = pressedIds();
  // возврат без bfcache: позиция до дорисовки — её сравнит restoreY
  const before = upto ? markY() : null;
  for (let k = from; k < to; k += PAGE) {
    if (k > from) await yieldToMain();
    const frag = document.createDocumentFragment();
    for (const i of cfg.o.slice(k, Math.min(to, k + PAGE))) {
      const it = data.items[i];
      if (!it) continue;
      const li = cardNode(tpl, data.c, it, cfg, pressed);
      if (!upto) li.classList.add('is-in'); // fade — пачке по клику, не дорисовке возврата
      frag.append(li);
    }
    list.append(frag);
  }
  const box = root.querySelector('.cat-more') as HTMLElement;
  box.hidden = n <= to;
  (box.querySelector('.cat-more__n') as HTMLElement).textContent = `Показано ${to} из ${n}`;
  history.replaceState({ ...(history.state as object), shown }, '');
  keepY();
  if (before) restoreY(before);
  // клик «Ещё» (не дорисовка возврата): фокус — на первую новую карточку, как у движка (ревью r2 design P2-7)
  else if (!upto) focusFirst(list, from);
  root.dispatchEvent(new Event('lot-filter:render'));
}
