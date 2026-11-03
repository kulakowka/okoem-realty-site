// Вид выдачи <lot-filter> (20 §20.8.1–20.8.4): карточки (клон <template id="tpl-lot-tile">, ≤ 24 за кадр), квиз —
// 9-я ячейка, «Найдено {n}», «Показано {k} из {n}», «Применённые», «Пусто» с ослаблениями, строки Dz по очередям
// выдачи (движок только удаляет строки, 20 §20.8.3). Чанк — с первой перерисовкой или «Показать ещё».
import { yieldToMain } from './data';
import { relax, type Group } from '~/lib/catalog/filter';
import { cardNode, listIds } from './cards';
import { buildingOf } from '~/lib/catalog/view';
import { pruneDz } from './dz-live';
import { groupText } from './chips';
import type { Ctx } from './engine';

const PAGE = 24;
let quiz: Element | null | undefined; // 9-я ячейка (T15, T16): узел переживает перерисовки
let held = true; // заход с ?: обёртка держит высоту SSR до первого ввода (CLS 0)

// ── Подписи: свои слова (chips.ts) или текст метки формы без счётчика (метка: <input> · текст · <span>n</span>) ──
const RANGE: Partial<Record<Group, string>> = { price: 'цену', area: 'площадь', floor: 'этаж' };
function labelOf(c: Ctx, name: string, value: string): string {
  const l = c.root
    .querySelector<HTMLTemplateElement>('#tpl-filters')
    ?.content.querySelector(`input[name="${name}[]"][value="${value}"]`)?.parentElement;
  const t = l
    ? [...l.childNodes]
        .filter((n) => n.nodeType === 3)
        .map((n) => n.textContent)
        .join('')
        .trim()
    : '';
  return t || value;
}
/** Подпись группы для чипа, ослабления и sticky-сводки */
export function label(c: Ctx, g: Group): string {
  const s = c.s;
  const v: Partial<Record<Group, readonly (string | number)[]>> = {
    zhk: s.zhk,
    korpus: s.korpus,
    ready: s.ready,
    finish: s.finish,
    view: s.view,
    feat: s.feat,
    promo: s.promo ? [s.promo] : [],
  };
  return groupText(s, g) ?? (v[g] ?? []).map((x) => labelOf(c, g, String(x))).join(', ');
}

export async function render(c: Ctx, append = false) {
  if (!c.data) return;
  const root = c.root;
  const list = root.querySelector('.cat-results') as HTMLOListElement;
  const box = list.parentElement as HTMLElement;
  const all = c.results();
  const n = all.length;
  quiz ??= list.querySelector('.cat-quiz');
  const ssrH = box.offsetHeight;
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
  dz(c, all);
  // «Ещё 2 таунхауса — в ЖК …» — про выдачу SSR; с фильтрами (ЖК, комнаты…) подсказка уже не о ней
  const th = root.querySelector<HTMLElement>('.flt-th');
  if (th) th.hidden = !c.pristine();
  // высота: заход с ? (T15q) — не меньше SSR, пока низ ниже окна (сдвиг вне вьюпорта не идёт в CLS), но не больше
  // «Пусто» + экран: пустоты в несколько экранов нет; дальше — по содержимому (20 §20.8.3)
  if (!append) {
    box.style.minBlockSize = '';
    if (q && held && box.offsetHeight < ssrH) box.style.minBlockSize = `${Math.min(ssrH, box.offsetHeight + innerHeight)}px`;
    else held = false;
  }
  c.writeUrl();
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
    const g = b.value as Group;
    if (g === ('far' as Group)) b.setAttribute('aria-pressed', String(c.s.view.includes('far')));
    else if (g) {
      bar.add(g);
      const on = groups.includes(g);
      b.classList.toggle('is-on', on);
      const n = b.querySelector<HTMLElement>('.flt-bar__n');
      const picked = (c.s as unknown as Record<string, unknown>)[g];
      if (n) {
        n.hidden = !on;
        n.textContent = String(Array.isArray(picked) ? picked.length || 1 : 1); // диапазон — 1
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
