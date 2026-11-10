// Вид выдачи <lot-filter> (20 §20.8.1–20.8.4): карточки (клон <template id="tpl-lot-tile">, ≤ 24 за кадр), квиз —
// 9-я ячейка, «Найдено {n}», «Показано {k} из {n}», «Применённые», полоса (группа задана — инверсия и счётчик, пресет
// посадочной тоже), «Пусто» с ослаблениями, строки Dz по очередям выдачи (движок только удаляет строки, 20 §20.8.3).
// Перерисовка без ввода (заход с ?, возврат «Показано») строки Dz не трогает: сдвиг hero без ввода — это CLS (T15q,
// ревью r1 perf P0-1); их снимет первая перерисовка по вводу. Чанк — с первой перерисовкой или «Показать ещё».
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
  list.classList.add('is-live');
  const tpl = root.querySelector('#tpl-lot-tile') as HTMLTemplateElement;
  const pressed = { fav: listIds('fav.v1'), cmp: listIds('cmp.v1') };
  const from = append ? list.querySelectorAll('.cat-results__li').length : 0;
  const to = Math.min(n, c.shown - (quiz && n > 8 ? 1 : 0)); // квиз — 9-я ячейка: карточек на одну меньше
  for (let k = from; k < to; k += PAGE) {
    if (k > from) await yieldToMain();
    const frag = document.createDocumentFragment();
    for (const it of all.slice(k, Math.min(to, k + PAGE))) frag.append(cardNode(tpl, c.data.c, it, c.cfg, pressed));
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
  chips(c);
  if (!auto) dz(c, all);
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
  root.dispatchEvent(new Event('lot-filter:render'));
}

// ── «Применённые», полоса, «Пусто» ──
function chips(c: Ctx) {
  const root = c.root;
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

/** Строки Dz HeroUi — только очередей выдачи; пустая выдача — все строки пресета (цены hero остаются) */
function dz(c: Ctx, all: readonly { id: string }[]) {
  const p = document.querySelector('.cat-hero [data-disclaimer="zhk"]');
  if (p) pruneDz(p, new Set(all.map((it) => c.cfg.q[buildingOf(it.id)] ?? '')));
}
