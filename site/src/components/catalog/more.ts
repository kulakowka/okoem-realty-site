// «Показать ещё 24» без движка (20 §20.8.4): выдача в состоянии SSR (чистый путь, без carry и ввода) — порядок её
// лотов SSR уже знает (data-json `o`: строки catalog.json в порядке выдачи), так что «Ещё» не тянет фильтр, URL-
// состояние и фасеты — только JSON и карточки (§7.3 Ж, ревью r1 perf P0-1). Пачка ≤ 24 узла за кадр, «Показано»
// — в history.state (тот же ключ, что у движка: он продолжит с этого места).
import { load } from './data';
import { cardNode, listIds, type CardCfg } from './cards';
import type { LotFilter } from './islands/lot-filter';

interface Cfg extends CardCfg {
  /** Порядок SSR-выдачи: индексы строк catalog.json */
  o: number[];
}
const PAGE = 24;
let queue = Promise.resolve();

/** Ещё одна страница выдачи SSR; клики подряд — по очереди. Сбой JSON — строка ошибки с [Повторить] (её ведёт движок) */
export const more = (root: LotFilter) =>
  (queue = queue
    .then(() => step(root))
    .catch(() => {
      const err = root.querySelector<HTMLElement>('.flt-error');
      if (err) err.hidden = false;
    }));

async function step(root: LotFilter) {
  const cfg = JSON.parse(root.dataset.json ?? '{}') as Cfg;
  const data = await load(false, root.res);
  const list = root.querySelector('.cat-results') as HTMLOListElement;
  const tpl = root.querySelector('#tpl-lot-tile') as HTMLTemplateElement;
  const quiz = list.querySelector('.cat-quiz') ? 1 : 0; // 9-я ячейка: карточек на одну меньше ячеек
  const n = cfg.o.length;
  const from = list.querySelectorAll('.cat-results__li').length;
  const shown = from + quiz + PAGE;
  const to = Math.min(n, shown - quiz);
  const pressed = { fav: listIds('fav.v1'), cmp: listIds('cmp.v1') };
  const frag = document.createDocumentFragment();
  for (const i of cfg.o.slice(from, to)) {
    const it = data.items[i];
    if (it) frag.append(cardNode(tpl, data.c, it, cfg, pressed));
  }
  list.classList.add('is-live');
  list.append(frag);
  const box = root.querySelector('.cat-more') as HTMLElement;
  box.hidden = n <= to;
  (box.querySelector('.cat-more__n') as HTMLElement).textContent = `Показано ${to} из ${n}`;
  history.replaceState({ ...(history.state as object), shown }, '');
}
