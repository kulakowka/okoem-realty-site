// Общее избранного и сравнения (20 §20.21): старт движка (счётчики вкладок, пусто и нет хранилища), подборка по
// ссылке ?ids= (QUERY_KEYS: `tz/k4-118`, ≤ 20), подпись лота по id. Его читают движки fav и compare.
import { cmp, fav, onStore, storeOk, type StoredList } from './store';
import type { ClientCatalog } from '~/types/catalog';

export const MAX_SHARE = 20;
const loadData = () => import('./data');
const ID = /^([a-z]{2})\/([kt]\d{1,2}-\d{1,4})$/;

/** id лота ↔ значение ids: `tz-k4-118` ↔ `tz/k4-118` */
export const toShareId = (id: string) => `${id.slice(0, 2)}/${id.slice(3)}`;
export const fromShareId = (v: string) => {
  const m = ID.exec(v);
  return m ? `${m[1]}-${m[2]}` : null;
};

/** ?ids= → id лотов (порядок ссылки, без повторов, ≤ 20); нет или пусто — null */
export function sharedIds(search: string): string[] | null {
  const raw = new URLSearchParams(search).get('ids');
  if (!raw) return null;
  const ids = [...new Set(raw.split(',').map(fromShareId))].filter((x): x is string => !!x).slice(0, MAX_SHARE);
  return ids.length ? ids : null;
}

/** Путь подборки для «Отправить близким»: первые 20 */
export const sharePath = (path: string, ids: readonly string[]) => `${path}?ids=${ids.slice(0, MAX_SHARE).map(toShareId).join(',')}`;

/** «Кв. 118, корп. 4» · «Таунхаус 5, блок 2» — по id лота (`tz-k4-118`, `sg-t2-5`) */
export function lotLabel(id: string): string {
  const m = /^[a-z]{2}-([kt])(\d+)-(\d+)$/.exec(id);
  if (!m) return id;
  return m[1] === 't' ? `Таунхаус ${m[3]}, блок ${m[2]}` : `Кв. ${m[3]}, корп. ${m[2]}`;
}

/** «Кв. 118, корп. 4 · Тихий затон» — `l` снимка ♡ (так пишет frame core) и строка проданной; ЖК вне каталога — без имени */
export function snapLabel(id: string, c: Pick<ClientCatalog, 'dict'>): string {
  const zk = c.dict.zk.find((z) => z[0] === id.slice(0, 2));
  return zk ? `${lotLabel(id)} · ${zk[3]}` : lotLabel(id);
}

/** Счётчики «Квартиры {n} · Сравнение {m}»; нет хранилища — без чисел (80 §80.12) */
export function tabs(doc: Document = document) {
  const ok = storeOk();
  for (const [k, l] of [
    ['fav', fav],
    ['cmp', cmp],
  ] as const) {
    const n = ok ? String(l.count()) : '';
    for (const el of doc.querySelectorAll<HTMLElement>(`.fav-tab__n--${k}`)) el.textContent = n;
  }
}

/** Вид списка T29: монтируется с уже начатым запросом catalog.json */
export interface ListView {
  mount(root: HTMLElement, res: Promise<Response>): void;
}
/**
 * Старт <fav-list> T29 (§7.3 Ж): счётчики вкладок, «Пусто» и «нет хранилища» — без catalog.json и карточек; вид
 * списка (fav-view.ts, compare-view.ts: JSON, LotCard, таблица) грузится, только когда показывать есть что — у пустого
 * избранного JS старта — каркас и оболочка, а не граф выдачи. С отметками JSON идёт параллельно с import() вида —
 * без лесенки «вид → его импорты → JSON» (ревью r1 perf P1-1). Общие чанки вида параллельно не тянем: import() модуля
 * внутри чужого чанка rolldown пишет как import().then(ns), и no-preload-helper core его не снимает.
 */
export function t29(
  root: HTMLElement,
  list: StoredList<{ id: string }>,
  key: 'fav.v1' | 'cmp.v1',
  has: boolean,
  view: () => Promise<ListView>,
): void {
  const run = () => {
    // запрос оболочки (отметки были при подключении) или свой: чанк data — и так зависимость вида, JSON без лесенки
    const res = (root as { res?: Promise<Response> }).res ?? loadData().then((d) => d.request());
    res.catch(() => {}); // сбой покажет вид (fav--error)
    void view().then((m) => m.mount(root, res));
  };
  if (boot(root, list, key, has, run)) run();
}

/**
 * Счётчики вкладок и их подписки; списку нечего показать — fav--empty или fav--nostore, и run() — когда список
 * пополнят в другой вкладке. Возвращает true, если показывать сразу.
 */
export function boot(
  root: HTMLElement,
  list: StoredList<{ id: string }>,
  key: 'fav.v1' | 'cmp.v1',
  has: boolean,
  run: () => void,
): boolean {
  tabs();
  onStore('fav.v1', () => tabs());
  onStore('cmp.v1', () => tabs()); // ♡ ⇄ карточек пишет frame core (actions.ts) — тоже со store:change
  if (has || list.count()) return true;
  root.classList.add(storeOk() ? 'fav--empty' : 'fav--nostore');
  let woke = false;
  onStore(key, () => {
    if (woke || !list.count()) return;
    woke = true;
    root.classList.remove('fav--empty');
    run();
  });
  return false;
}
