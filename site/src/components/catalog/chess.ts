// Движок <lot-filter mode="chess"> шахматки T09 (D91 п. 7, 30 §30.3.3; ≤ 4,5 КБ br): без выдачи — тот же фильтр по
// catalog.<hash>.json, результат — классы ячеек `c--match` / `c--miss` у `td[data-lot]` свободных и брони (проданные
// не трогаем), счётчик «Подходит {n}» и событие `lot-filter:change` {ids, n} на острове (лот — легенда «рамка 2»).
// Разметку даёт ChessFilter.astro (catalog), таблицу — lot. Свои ключи query — rooms, price, view (замена url-state:
// её грамматика и пресеты шахматке не нужны); чужие (`cell` «В ячейке» 20 §20.11 и прочие) остаются на месте. Сбой
// JSON — строка ошибки D91 п. 3 с [Повторить] и чипы aria-disabled, без необработанного reject (ревью r1 spec P2-8).
import { load } from './data';
import type { Range } from '~/lib/catalog/filter';
import type { Item } from '~/lib/catalog/view';
import type { ProjectId } from '~/types/catalog';
import type { LotFilter } from './islands/lot-filter';

interface Config {
  z: ProjectId;
  k: number | null;
}
/** Состояние шахматки — три группы фильтра выдачи */
export interface ChessState {
  rooms: number[];
  view: 'far'[];
  price: Range;
}

const OWN = ['rooms', 'price', 'view'] as const;
const N1 = /^\d{1,3}(?:\.\d)?$/;
const mlnQ = (rub: number) => String(Math.round(rub / 1e5) / 10);

/** query → состояние: невалидное отброшено (грамматика lib/query.ts для своих ключей) */
export function chessFrom(search: string): ChessState {
  const q = new URLSearchParams(search);
  const list = (k: string) => (q.get(k) ?? '').split(',').filter(Boolean);
  const [a = '', b = ''] = (q.get('price') ?? '').split('-');
  const price: Range = {};
  if (/^(?:[\d.]*-[\d.]*)$/.test(q.get('price') ?? '') && (a || b) && (!a || N1.test(a)) && (!b || N1.test(b))) {
    if (a) price.min = Math.round(Number(a) * 1e6);
    if (b) price.max = Math.round(Number(b) * 1e6);
  }
  return {
    rooms: [
      ...new Set(
        list('rooms')
          .filter((x) => /^[0-4]$/.test(x))
          .map(Number),
      ),
    ].sort((x, y) => x - y),
    view: list('view').includes('far') ? ['far'] : [],
    price,
  };
}

/** Свои ключи поверх текущего query: порядок QUERY_KEYS (rooms → price → view → прочие, в т. ч. cell), пустое — прочь */
export function chessSearch(search: string, s: ChessState): string {
  const cur = new URLSearchParams(search);
  const out = new URLSearchParams();
  const own: Record<(typeof OWN)[number], string> = {
    rooms: s.rooms.join(','),
    price:
      s.price.min === undefined && s.price.max === undefined
        ? ''
        : `${s.price.min === undefined ? '' : mlnQ(s.price.min)}-${s.price.max === undefined ? '' : mlnQ(s.price.max)}`,
    view: s.view.join(','),
  };
  // ключи до rooms в QUERY_KEYS (zhk, korpus, bedrooms) — впереди, остальные чужие — после своих
  const before = ['zhk', 'korpus', 'bedrooms'];
  for (const [k, v] of cur) if (before.includes(k)) out.append(k, v);
  for (const k of OWN) if (own[k]) out.set(k, own[k]);
  for (const [k, v] of cur) if (!before.includes(k) && !(OWN as readonly string[]).includes(k)) out.append(k, v);
  return out.toString().replace(/%2C/g, ',');
}

/**
 * Лот подходит под фильтр шахматки — та же правда, что select(scope, state({reserved: true, rooms, view, price})) движка
 * выдачи (тест на всех лотах): квартиры, «4+» = 4 комнаты и больше, «Вид дальше 5 км» — горизонт > 5 км, бронь — в
 * шахматке. Без filter.ts: граф mode="chess" ≤ 4,5 КБ (§7.3 Ж, ревью r1 perf P0-4)
 */
export const chessMatch = (it: Item, s: ChessState) =>
  it.kind === 'flat' &&
  (!s.rooms.length || s.rooms.includes(Math.min(it.rooms, 4))) &&
  (s.price.min === undefined || it.price >= s.price.min) &&
  (s.price.max === undefined || it.price <= s.price.max) &&
  (!s.view.length || it.hz > 50);

const num = (v: string, k = 1) => {
  const x = Number(v.replace(/\s/g, '').replace(',', '.'));
  return v.trim() && Number.isFinite(x) && x >= 0 ? Math.round(x * k) : undefined;
};
const on = (s: ChessState) => s.rooms.length > 0 || s.view.length > 0 || s.price.min !== undefined || s.price.max !== undefined;

export function start(root: LotFilter) {
  const cfg = JSON.parse(root.dataset.json ?? '{}') as Config;
  const form = root.querySelector('form') as HTMLFormElement;
  const out = root.querySelector('output');
  const field = (n: string) => form.elements.namedItem(n) as HTMLInputElement | null;
  let s = chessFrom(location.search);

  const read = (): ChessState => {
    const vals = (n: string) => [...form.querySelectorAll<HTMLInputElement>(`input[name="${n}[]"]:checked`)].map((i) => i.value);
    const lo = num(field('price-min')?.value ?? '', 1e6);
    const hi = num(field('price-max')?.value ?? '', 1e6);
    return {
      rooms: vals('rooms').map(Number),
      view: vals('view').includes('far') ? ['far'] : [],
      price: { ...(lo !== undefined ? { min: lo } : {}), ...(hi !== undefined ? { max: hi } : {}) },
    };
  };
  const write = () => {
    for (const i of form.querySelectorAll<HTMLInputElement>('input[type=checkbox]'))
      i.checked = (i.name === 'rooms[]' ? s.rooms.map(String) : i.name === 'view[]' ? s.view : []).includes(i.value);
    const put = (n: string, x: number | undefined) => {
      const el = field(n);
      if (el) el.value = x === undefined ? '' : String(x / 1e6).replace('.', ',');
    };
    put('price-min', s.price.min);
    put('price-max', s.price.max);
  };

  const err = root.querySelector<HTMLElement>('.flt-error');
  const lock = (on: boolean) => {
    if (err) err.hidden = !on;
    for (const i of form.querySelectorAll('input[type=checkbox]'))
      on ? i.setAttribute('aria-disabled', 'true') : i.removeAttribute('aria-disabled');
  };
  async function apply(again = false) {
    let data;
    try {
      data = await load(again, again ? undefined : root.res);
      lock(false);
    } catch {
      return lock(true);
    }
    const scope = data.items.filter((it) => it.zhk === cfg.z && (cfg.k === null || it.korpus === cfg.k));
    const active = on(s);
    const ids = new Set(scope.filter((it) => chessMatch(it, s)).map((it) => it.id));
    for (const td of document.querySelectorAll<HTMLElement>('td[data-lot]')) {
      const id = td.dataset.lot ?? '';
      td.classList.toggle('c--match', active && ids.has(id));
      td.classList.toggle('c--miss', active && !ids.has(id));
    }
    if (out) out.textContent = active ? `Подходит ${ids.size}` : '';
    root.dispatchEvent(new CustomEvent('lot-filter:change', { detail: { ids, n: ids.size }, bubbles: true }));
    const q = chessSearch(location.search, s);
    history.replaceState(history.state, '', q ? `${location.pathname}?${q}` : location.pathname);
  }

  // форма — вид состояния URL; отметки до движка (первый клик на холодной странице) — поверх
  write();
  for (const [el, v] of root.touched)
    if (form.contains(el)) typeof v === 'boolean' ? ((el as HTMLInputElement).checked = v) : (el.value = v);
  if (root.touched.size) s = read();
  const change = () => {
    s = read();
    void apply();
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    change();
  });
  form.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    // сбой JSON: чип фокусируется, но не выбирается (aria-disabled, D91 п. 3)
    if (t.getAttribute('aria-disabled') === 'true') t.checked = !t.checked;
    else change();
  });
  form.addEventListener('reset', () => requestAnimationFrame(change));
  root.addEventListener('click', (e) => (e.target as Element).closest('.flt-retry') && void apply(true));
  if (on(s) || root.touched.size) void apply();
}
