// Движок <lot-filter mode="chess"> шахматки T09 (D91 п. 7, 30 §30.3.3; ≤ 4,5 КБ br): без выдачи — тот же фильтр по
// catalog.<hash>.json, результат — классы ячеек `c--match` / `c--miss` у `td[data-lot]` свободных и брони (проданные
// не трогаем), счётчик «Подходит {n}» и событие `lot-filter:change` {ids, n} на острове (лот — легенда «рамка 2»).
// Разметку даёт ChessFilter.astro (catalog), таблицу — lot. Состояние — query (replaceState), как у выдачи.
import { load } from './data';
import { select, state, type FilterState } from '~/lib/catalog/filter';
import { activeGroups, fromSearch, search } from '~/lib/catalog/url-state';
import type { ProjectId } from '~/types/catalog';

interface Config {
  z: ProjectId;
  k: number | null;
}

const num = (v: string, k = 1) => {
  const x = Number(v.replace(/\s/g, '').replace(',', '.'));
  return v.trim() && Number.isFinite(x) ? Math.round(x * k) : undefined;
};

export function start(root: HTMLElement) {
  const cfg = JSON.parse(root.dataset.json ?? '{}') as Config;
  const form = root.querySelector('form') as HTMLFormElement;
  const out = root.querySelector('output');
  let s = fromSearch(location.search, { preset: { reserved: true } });

  const read = (): FilterState => {
    const vals = (n: string) => [...form.querySelectorAll<HTMLInputElement>(`input[name="${n}[]"]:checked`)].map((i) => i.value);
    const v = (n: string) => (form.elements.namedItem(n) as HTMLInputElement | null)?.value ?? '';
    const lo = num(v('price-min'), 1e6);
    const hi = num(v('price-max'), 1e6);
    return state({
      reserved: true,
      rooms: vals('rooms').map(Number),
      view: vals('view') as FilterState['view'],
      price: { ...(lo !== undefined ? { min: lo } : {}), ...(hi !== undefined ? { max: hi } : {}) },
    });
  };

  async function apply() {
    const data = await load();
    const scope = data.items.filter((it) => it.zhk === cfg.z && (cfg.k === null || it.korpus === cfg.k));
    const on = activeGroups(s, { reserved: true }).length > 0;
    const ids = new Set(select(scope, s, data.promos).map((it) => it.id));
    for (const td of document.querySelectorAll<HTMLElement>('td[data-lot]')) {
      const id = td.dataset.lot ?? '';
      td.classList.toggle('c--match', on && ids.has(id));
      td.classList.toggle('c--miss', on && !ids.has(id));
    }
    if (out) out.textContent = on ? `Подходит ${ids.size}` : '';
    root.dispatchEvent(new CustomEvent('lot-filter:change', { detail: { ids, n: ids.size }, bubbles: true }));
    const q = search(s, { preset: { reserved: true } });
    history.replaceState(history.state, '', q ? `${location.pathname}?${q}` : location.pathname);
  }

  // форма — вид состояния из URL
  for (const i of form.querySelectorAll<HTMLInputElement>('input[type=checkbox]'))
    i.checked = (i.name === 'rooms[]' ? s.rooms.map(String) : i.name === 'view[]' ? s.view : []).includes(i.value);
  const put = (n: string, x: number | undefined) => {
    const el = form.elements.namedItem(n) as HTMLInputElement | null;
    if (el) el.value = x === undefined ? '' : String(x / 1e6).replace('.', ',');
  };
  put('price-min', s.price.min);
  put('price-max', s.price.max);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    s = read();
    void apply();
  });
  form.addEventListener('change', () => {
    s = read();
    void apply();
  });
  form.addEventListener('reset', () =>
    requestAnimationFrame(() => {
      s = read();
      void apply();
    }),
  );
  if (activeGroups(s, { reserved: true }).length) void apply();
}
