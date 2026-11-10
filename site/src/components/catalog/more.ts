// «Показать ещё 24» без движка (20 §20.8.4): выдача в состоянии SSR (чистый путь, без ввода) — порядок её лотов SSR уже
// знает (data-json `o`: строки catalog.json в порядке выдачи), так что «Ещё» не тянет фильтр, URL-состояние и фасеты —
// только JSON и карточки (§7.3 Ж). Пачка ≤ 24 узла за кадр, «Показано» — в history.state (тот же ключ, что у движка:
// он продолжит с этого места). Возврат «лот → назад» без bfcache — дорисовка до «Показано» из history.state.
import { load, yieldToMain } from './data';
import { cardNode, keepY, listIds, type CardCfg } from './cards';
import type { LotFilter } from './islands/lot-filter';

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
  const pressed = { fav: listIds('fav.v1'), cmp: listIds('cmp.v1') };
  // возврат без bfcache: позиция до дорисовки — её сравнит restoreY (чанк только на этом пути)
  const back = upto ? await import('./back') : null;
  const before = back?.markY();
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
  if (back && before) back.restoreY(before);
  // клик «Ещё» (не дорисовка возврата): фокус — на первую новую карточку, как у движка (ревью r2 design P2-7)
  else if (!upto) {
    const li = list.querySelectorAll<HTMLElement>('.cat-results__li')[from];
    if (li) {
      li.tabIndex = -1;
      li.focus({ preventScroll: true });
    }
  }
  root.dispatchEvent(new Event('lot-filter:render'));
}
