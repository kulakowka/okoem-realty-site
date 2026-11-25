// Вид сравнения <fav-list mode="cmp"> (20 §20.21, 30 §30.9.3; ставит compare.ts): cmp.v1 (≤ 4) → <table>: колонка
// признаков, шапка — план 96, название, цена, ✕ (sticky, высота → --sticky-extra); «Только различия» прячет
// одинаковые строки, а в обычном виде выделяет подписи строк с различием. < 37.5em — две колонки, лоты выбирают два
// <select>. Нет в JSON — строка «… · ЖК — больше не продаётся» и «Планировки ЖК «…»» (T06). Есть отметки — оболочка
// зовёт start() этого модуля сразу, пусто — compare.ts.
import { load, type Loaded } from './data';
import { buildingOf, glue } from '~/lib/catalog/view';
import { pruneDz } from './dz-live';
import { cmp, onStore } from './store';
import { lotLabel, snapLabel, t29, tabs } from './shared';
import { columns, rows, type CmpData } from '../compare/rows';
import { fill, type Hrefs } from './cards';

interface Cfg {
  q: Record<string, string>;
  d: CmpData;
  h: Hrefs;
}
const $ = <T extends Element = HTMLElement>(root: ParentNode, sel: string) => root.querySelector<T>(sel) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const STATES = ['fav--list', 'fav--empty', 'fav--error'] as const;

export function mount(root: HTMLElement, res?: Promise<Response>) {
  const cfg = JSON.parse(root.dataset.json ?? '{}') as Cfg;
  const table = el('table', 'cmp__t');
  const wrap = $(root, '.cmp__wrap');
  wrap.append(table);
  // прокрутка вбок (37.5–64em, 3–4 колонки) — область в порядке Tab, иначе лишней остановки нет
  new ResizeObserver(() => {
    if (wrap.scrollWidth > wrap.clientWidth + 1) wrap.tabIndex = 0;
    else wrap.removeAttribute('tabindex');
  }).observe(table);
  const gone = $<HTMLUListElement>(root, '.fav__gone');
  const tplH = $<HTMLTemplateElement>(root, '#tpl-cmp-h');
  const tplGone = $<HTMLTemplateElement>(root, '#tpl-fav-gone');
  const picks = [...root.querySelectorAll<HTMLSelectElement>('.cmp__pick select')];
  const diff = $<HTMLInputElement>(root, '.cmp__diff input');
  const cta = $(root, '.fav__cta button');
  const narrow = matchMedia('(width < 37.5em)');
  const tiny = matchMedia('(width < 24.375em)');
  let data: Loaded | null = null;
  let pick: string[] = []; // id лотов в колонках узкого экрана

  const state = (s: (typeof STATES)[number]) => {
    for (const c of STATES) root.classList.toggle(c, c === s);
  };

  function head(c: ReturnType<typeof columns>[number]): HTMLTableCellElement {
    const th = tplH.content.firstElementChild?.cloneNode(true) as HTMLTableCellElement;
    th.dataset.lot = c.id;
    $<HTMLImageElement>(th, '.cmp__plan').src = c.plan;
    const a = $<HTMLAnchorElement>(th, '.cmp__a');
    a.href = c.href;
    a.textContent = glue(c.title); // «· 61,9 м²» не начинает строку (ревью r1 design P2-6)
    const p = $(th, '[data-price]');
    p.textContent = c.price;
    p.dataset.queue = cfg.q[buildingOf(c.id)] ?? '';
    const x = $<HTMLButtonElement>(th, '.cmp__x');
    x.value = c.id;
    x.setAttribute('aria-label', `Убрать из сравнения: ${lotLabel(c.id).toLowerCase()}`);
    return th;
  }

  function render() {
    const d = data;
    if (!d) return;
    const ids = cmp.all().map((x) => x.id);
    const byId = new Map(d.items.map((it) => [it.id, it]));
    const index = new Map(d.items.map((it) => [it.id, it.i]));
    const live = ids.filter((id) => index.has(id));
    gone.replaceChildren(
      ...ids
        .filter((id) => !index.has(id))
        .map((id) => {
          const li = tplGone.content.firstElementChild?.cloneNode(true) as HTMLLIElement;
          // как строка избранного: ЖК в подписи, ссылка — планировки ЖК (T06), а не общий каталог (ревью r3 spec P2-4)
          const zk = d.c.dict.zk.find((z) => z[0] === id.slice(0, 2));
          $(li, '.fav__g-t').textContent = snapLabel(id, d.c).replace(' · ', '\u00a0· ');
          const a = $<HTMLAnchorElement>(li, '.fav__g-a');
          if (zk) {
            a.href = fill(cfg.h.ps, { z: zk[1] });
            a.textContent = `Планировки ЖК «${zk[3]}»`;
          } else a.remove();
          const b = $<HTMLButtonElement>(li, '.fav__x');
          b.value = id;
          b.setAttribute('aria-label', `Убрать из сравнения: ${lotLabel(id).toLowerCase()}`);
          return li;
        }),
    );
    cta.dataset.ctx = JSON.stringify({ compare: live });
    const dz = root.querySelector('.fav__legal [data-disclaimer="zhk"]');
    if (dz) pruneDz(dz, new Set(live.map((id) => cfg.q[buildingOf(id)] ?? '')));
    root.classList.toggle('cmp--one', live.length === 1);
    if (!live.length) {
      table.replaceChildren();
      state(ids.length ? 'fav--list' : 'fav--empty');
      return tabs();
    }
    // узкий экран — две колонки: выбор держим, пока лоты в списке
    pick = pick.filter((id) => live.includes(id));
    for (const id of live) if (pick.length < 2 && !pick.includes(id)) pick.push(id);
    const two = narrow.matches && live.length > 2;
    root.classList.toggle('cmp--pick', two);
    const shownIds = two ? pick : live;
    if (two)
      picks.forEach((s, k) => {
        s.replaceChildren(
          ...live.map((id) => {
            // коротко — узкий <select>: «№ 118 · 65 м²», на 320 — «№ 118» (иначе обрезана площадь)
            const no = `№ ${id.slice(id.lastIndexOf('-') + 1)}`;
            const o = el('option', undefined, tiny.matches ? no : `${no} · ${Math.round(byId.get(id)?.area ?? 0)} м²`);
            o.value = id;
            o.selected = id === pick[k];
            return o;
          }),
        );
      });
    const idx = shownIds.map((id) => index.get(id) ?? 0);
    const cols = columns(d.c, idx, cfg.h);
    const tr = el('tr');
    const corner = el('td', 'cmp__corner');
    tr.append(corner, ...cols.map(head));
    const thead = el('thead');
    thead.append(tr);
    const tbody = el('tbody');
    for (const r of rows(d.c, cfg.d, idx, cfg.h)) {
      const row = el('tr', r.same && idx.length > 1 ? 'cmp__r cmp__r--same' : 'cmp__r');
      const th = el('th', undefined, r.label);
      th.scope = 'row';
      row.append(
        th,
        ...r.cells.map((v, k) => {
          const td = el('td', undefined, v);
          if (r.price) {
            td.dataset.price = '';
            td.dataset.queue = cfg.q[buildingOf(cols[k]?.id ?? '')] ?? '';
          }
          return td;
        }),
      );
      tbody.append(row);
    }
    table.replaceChildren(el('caption', 'vh', 'Сравнение квартир'), thead, tbody);
    table.className = `cmp__t cmp__t--${idx.length}`;
    // < 37.5em строки — сеткой (признак над значениями): display меняет вид, роли держат семантику таблицы
    table.setAttribute('role', 'table');
    for (const x of table.querySelectorAll('thead, tbody')) x.setAttribute('role', 'rowgroup');
    for (const x of table.querySelectorAll('tr')) x.setAttribute('role', 'row');
    for (const x of table.querySelectorAll('thead th')) x.setAttribute('role', 'columnheader');
    for (const x of table.querySelectorAll('tbody th')) x.setAttribute('role', 'rowheader');
    for (const x of table.querySelectorAll('td')) x.setAttribute('role', 'cell');
    table.dataset.state = 'ready';
    state('fav--list');
    tabs();
    stick();
  }

  // sticky-шапка: пока таблица на экране, её высота — в --sticky-extra (фокус не уходит под шапку, D102)
  let onScreen = false;
  const stick = () => {
    const h = onScreen ? (table.tHead?.offsetHeight ?? 0) : 0;
    document.documentElement.style.setProperty('--sticky-extra', `${h}px`);
  };
  new IntersectionObserver(([e]) => {
    onScreen = !!e?.isIntersecting;
    stick();
  }).observe(table);

  async function fetchData(again = false) {
    const wait = setTimeout(() => root.classList.add('fav--wait'), 300);
    try {
      data = await load(again, res);
      render();
    } catch {
      state('fav--error');
    } finally {
      clearTimeout(wait);
      root.classList.remove('fav--wait');
    }
  }

  root.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (b?.classList.contains('fav__x') || b?.classList.contains('cmp__x')) {
      cmp.remove(b.value);
      render();
      ($<HTMLElement>(root, '.cmp__x') ?? $<HTMLElement>(root, '.fav__empty a'))?.focus();
    } else if (b?.classList.contains('fav__retry')) void fetchData(true);
  });
  diff.addEventListener('change', () => root.classList.toggle('cmp--diff', diff.checked));
  picks.forEach((s, k) =>
    s.addEventListener('change', () => {
      const prev = pick[k];
      if (prev && pick[1 - k] === s.value) pick[1 - k] = prev; // тот же лот в обеих колонках — меняем местами
      pick[k] = s.value;
      render();
    }),
  );
  narrow.addEventListener('change', render);
  onStore('cmp.v1', render);
  addEventListener('pageshow', (e) => e.persisted && render());
  void fetchData(); // счётчики вкладок и «Пусто» — до загрузки этого модуля (shared.ts t29)
}

/** Старт <fav-list mode="cmp"> с отметками (оболочка зовёт его вместо compare.ts) */
export const start = (root: HTMLElement) => t29(root, cmp, 'cmp.v1', false, () => Promise.resolve({ mount }));
