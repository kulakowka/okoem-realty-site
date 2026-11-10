// Вид выдачи <lot-filter> (20 §20.8.1–20.8.4): карточки (клон <template id="tpl-lot-tile">, ≤ 24 за кадр), квиз —
// 9-я ячейка, «Найдено {n}», «Показано {k} из {n}», «Применённые», полоса (группа задана — инверсия и счётчик, пресет
// посадочной тоже), «Пусто» с ослаблениями, строки Dz по очередям выдачи (движок только удаляет строки, 20 §20.8.3).
// Перерисовка без ввода (заход с ?, возврат «Показано») снимает лишние строки Dz сразу, но абзац Dz держит прежнюю
// высоту (min-block-size) до первого ввода: сдвиг hero без ввода — это CLS (T15q, ревью r2 spec P2-2). Пока открыт
// поповер или шторка, строки Dz не трогаем — полоса с поповером не уезжает из-под пальца (ревью r2 design P1-2), их
// снимает закрытие. Чанк — с первой перерисовкой или «Показать ещё».
import { yieldToMain } from './data';
import { relax, type Group } from '~/lib/catalog/filter';
import { cardNode, keepY, listIds } from './cards';
import { buildingOf } from '~/lib/catalog/view';
import { pruneDz } from './dz-live';
import { barCount, label, type BarGroup } from './chips';
import type { Ctx } from './engine';

const PAGE = 24;
let quiz: Element | null | undefined; // 9-я ячейка (T15, T16): узел переживает перерисовки
let held = true; // заход с ?: обёртка держит высоту SSR до первого ввода (CLS 0)

const RANGE: Partial<Record<Group, string>> = { price: 'цену', area: 'площадь', floor: 'этаж' };

/** auto — перерисовка без ввода пользователя (boot движка): строки Dz остаются как в SSR */
export async function render(c: Ctx, append = false, auto = false) {
  if (!c.data) return;
  const root = c.root;
  const list = root.querySelector('.cat-results') as HTMLOListElement;
  const box = list.parentElement as HTMLElement;
  const all = c.results();
  const n = all.length;
  quiz ??= list.querySelector('.cat-quiz');
  const ssrH = box.offsetHeight;
  // возврат без bfcache на заходе с «?»: позиция до дорисовки (чанк back — только на этом пути)
  const back = auto && c.shown > PAGE ? await import('./back') : null;
  const before = back?.markY();
  if (!append) list.replaceChildren();
  c.rendered = c.url();
  const tpl = root.querySelector('#tpl-lot-tile') as HTMLTemplateElement;
  const pressed = { fav: listIds('fav.v1'), cmp: listIds('cmp.v1') };
  const from = append ? list.querySelectorAll('.cat-results__li').length : 0;
  const to = Math.min(n, c.shown - (quiz && n > 8 ? 1 : 0)); // квиз — 9-я ячейка: карточек на одну меньше
  for (let k = from; k < to; k += PAGE) {
    if (k > from) await yieldToMain();
    const frag = document.createDocumentFragment();
    for (const it of all.slice(k, Math.min(to, k + PAGE))) {
      const li = cardNode(tpl, c.data.c, it, c.cfg, pressed);
      if (!auto) li.classList.add('is-in'); // fade — только карточкам по вводу (40 §40.7.1)
      frag.append(li);
    }
    list.append(frag);
  }
  if (quiz) {
    if (n > 8) list.children[8]?.before(quiz);
    else quiz.remove();
  }
  // квиз с контекстом ЖК, если фильтр выбрал один (ящик convert: Z = 1 в оценке)
  for (const b of root.querySelectorAll<HTMLElement>('.cat-quiz [commandfor="quiz"]'))
    if (c.s.zhk.length === 1) b.dataset.ctx = JSON.stringify({ zhk: c.s.zhk[0] });
    else delete b.dataset.ctx;
  const q = document.documentElement.classList.contains('q');
  list.dataset.state = 'ready';
  document.documentElement.classList.remove('q');
  (root.querySelector('.flt-found__n') as HTMLElement).textContent = c.flats(n);
  (root.querySelector('.flt-sort__sel') as HTMLSelectElement).value = c.s.sort;
  const more = root.querySelector('.cat-more') as HTMLElement;
  more.hidden = n <= to;
  (more.querySelector('.cat-more__n') as HTMLElement).textContent = `Показано ${to} из ${n}`;
  const empty = root.querySelector('.cat-empty') as HTMLElement;
  empty.hidden = n > 0;
  if (!n) {
    emptyState(c);
    c.param('empty_result', { q: c.url() });
  }
  chips(c, auto);
  dz(c, auto, all);
  // «Ещё 2 таунхауса — в ЖК …» — про выдачу SSR; с фильтрами (ЖК, комнаты…) подсказка уже не о ней
  const th = root.querySelector<HTMLElement>('.flt-th');
  if (th) th.hidden = !c.pristine();
  // высота: заход с ? (T15q) — низ выдачи не выше низа окна, пока не было ввода: блоки под ней остаются за краем
  // экрана, а сдвиг вне вьюпорта в CLS не идёт; не больше SSR и без экрана пустоты под «Пусто» (ревью r1 design P2-2);
  // дальше — по содержимому (20 §20.8.3)
  if (!append) {
    box.style.minBlockSize = '';
    const h = box.offsetHeight;
    const fold = innerHeight - box.getBoundingClientRect().top;
    if (q && held && h < ssrH && h < fold) box.style.minBlockSize = `${Math.min(ssrH, Math.ceil(fold))}px`;
    else held = false;
  }
  c.writeUrl();
  // «Показано» больше страницы — позиция перед уходом; возврат без bfcache (заход с «?») — позиция после дорисовки
  if (c.shown > PAGE) keepY();
  if (back && before) back.restoreY(before);
  // «Показать ещё»: фокус — на первую новую карточку (кнопка уехала на 24 карточки вниз, 2.4.3), «Показано k из n» —
  // живая область (ревью r2 design P2-7)
  if (append && !auto) focusFirst(list, from);
  root.dispatchEvent(new Event('lot-filter:render'));
}

/** Первая карточка пачки «Ещё» (с индекса `from` среди карточек) — в фокус без прокрутки */
export function focusFirst(list: HTMLElement, from: number) {
  const li = list.querySelectorAll<HTMLElement>('.cat-results__li')[from];
  if (!li) return;
  li.tabIndex = -1;
  li.focus({ preventScroll: true });
}

// ── «Применённые», полоса, «Пусто» ──
/** auto (без ввода, T15q): инверсия кнопок полосы и чипы — без перехода, в 1Э анимаций без ввода нет (D98 п. 4) */
function chips(c: Ctx, auto = false) {
  const root = c.root;
  if (auto) {
    root.classList.add('is-still');
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('is-still')));
  }
  const groups = c.u?.activeGroups(c.s, c.cfg.p) ?? [];
  const applied = root.querySelector('.flt-applied') as HTMLElement;
  const x = root.querySelector('#tpl-flt-x') as HTMLTemplateElement;
  (applied.querySelector('ul') as HTMLElement).replaceChildren(
    ...groups.map((g) => {
      const li = x.content.firstElementChild?.cloneNode(true) as HTMLElement;
      const b = li.querySelector('button') as HTMLButtonElement;
      const t = label(c, g);
      b.value = g;
      b.prepend(t);
      b.setAttribute('aria-label', `Убрать фильтр: ${t}`);
      return li;
    }),
  );
  applied.hidden = !groups.length;
  const bar = new Set<string>();
  for (const b of root.querySelectorAll<HTMLButtonElement>('.flt-bar__btn')) {
    const g = b.value;
    if (g === 'far') b.setAttribute('aria-pressed', String(c.s.view.includes('far')));
    else if (g) {
      bar.add(g);
      // задана своим фильтром или пресетом посадочной (20 §20.8.3) — инверсия и число значений (диапазон — 1)
      const k = barCount(c.s, g as BarGroup);
      b.classList.toggle('is-on', k > 0);
      const n = b.querySelector<HTMLElement>('.flt-bar__n');
      if (n) {
        n.hidden = !k;
        n.textContent = String(k);
      }
    }
  }
  // «Ещё · {n}» — группы вне полосы (20 §20.8.1)
  const rest = groups.filter((g) => !bar.has(g)).length;
  for (const n of root.querySelectorAll<HTMLElement>('.flt-bar__all-n')) n.textContent = rest ? ` · ${rest}` : '';
}

function emptyState(c: Ctx) {
  const data = c.data;
  if (!data) return;
  const empty = c.root.querySelector('.cat-empty') as HTMLElement;
  const active = c.u?.activeGroups(c.s, c.cfg.p) ?? [];
  const tips = relax(c.scope(), c.s, data.promos, active);
  (empty.querySelector('ul') as HTMLElement).replaceChildren(
    ...tips.map((r) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip cat-empty__chip';
      b.value = r.group;
      b.textContent = `Убрать «${label(c, r.group)}» → ${r.n}`;
      li.append(b);
      return li;
    }),
  );
  // подсказка — по группам состояния: диапазоны можно изменить, прочее — убрать
  const ranges = active.flatMap((g) => RANGE[g] ?? []);
  const hint = empty.querySelector('.cat-empty__hint') as HTMLElement;
  hint.textContent = tips.length
    ? `${ranges.length ? `Измените ${ranges.join(' или ')} — или уберите` : 'Уберите'} один из фильтров:`
    : 'Сбросьте фильтры или оставьте заявку — подберём вручную.';
  const cb = empty.querySelector<HTMLElement>('[value="callback"]');
  if (cb) cb.dataset.ctx = JSON.stringify({ label: `Подбор: ${active.map((g) => label(c, g)).join(', ')}` });
}

let dzLater = false;
/**
 * Строки Dz HeroUi — только очередей выдачи; пустая выдача — все строки пресета (цены hero остаются). auto (без
 * ввода) — блок держит высоту до первого ввода; открыт поповер или шторка — после закрытия
 */
function dz(c: Ctx, auto: boolean, all: readonly { id: string }[] = c.results()) {
  const p = document.querySelector<HTMLElement>('.cat-hero [data-disclaimer="zhk"]');
  if (!p) return;
  const sheet = c.root.querySelector('dialog') as HTMLDialogElement;
  if (sheet.open) {
    if (!dzLater) {
      dzLater = true;
      sheet.addEventListener(
        'close',
        () => {
          dzLater = false;
          dz(c, false);
        },
        { once: true },
      );
    }
    return;
  }
  // высоту держит сам абзац Dz (узел тот же — LCP-узел T15q): Dp рядом с ним и блоки ниже не сдвигаются до ввода
  const h = p.getBoundingClientRect().height;
  pruneDz(p, new Set(all.map((it) => c.cfg.q[buildingOf(it.id)] ?? '')));
  p.style.minBlockSize = auto ? `${h}px` : '';
}
