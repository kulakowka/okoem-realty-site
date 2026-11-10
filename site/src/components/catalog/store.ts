// Списки ♡ ⇄ (80 §80.12, 20 §20.21): fav.v1 ≤ 50, cmp.v1 ≤ 4 — сигнатура lib/storage.ts (convert): StoredList, fav,
// cmp, onStore. Всё в try/catch: нет хранилища — состояние в памяти вкладки, <html data-store="0">, счётчиков нет.
// TODO(convert): тело модуля — реэкспорт `fav`, `cmp`, `onStore`, `FavItem`, `CmpItem` из ~/lib/storage (+ поле `fp`).
// TODO(core): actions.ts до lib/storage.ts пишет массив id — читаем оба вида и пишем тем видом, что нашли
// (иначе ♡ на выдаче затёр бы снимки, а ✕ на T29 — счётчики шапки).

export interface FavItem {
  id: string;
  /** Когда добавлена, мс */
  t: number;
  /** Цена при добавлении */
  p?: number;
  /** «Кв. 118, корп. 4 · Тихий затон» — для проданных */
  l?: string;
  /** Планировка `{zhk}-{slug}` (dict.fp) — ссылка на T07 у проданной (20 §20.21: снимок `zhk`, `plan`) */
  fp?: string;
}
export interface CmpItem {
  id: string;
  t: number;
}
export type ListKey = 'fav.v1' | 'cmp.v1';

export interface StoredList<T extends { id: string }> {
  all(): T[];
  has(id: string): boolean;
  count(): number;
  add(item: T): 'added' | 'exists' | 'full';
  remove(id: string): void;
  /** Новое состояние: true — в списке */
  toggle(item: T): boolean;
  clear(): void;
}

export const FAV_MAX = 50;
export const CMP_MAX = 4;

const mem = new Map<string, unknown[]>();
/** Ключ хранится массивом id (заглушка core) */
const legacy = new Set<string>();

const ls = (): Storage | null => {
  try {
    return localStorage;
  } catch {
    return null;
  }
};
const changed = (key: ListKey) => {
  try {
    dispatchEvent(new CustomEvent('store:change', { detail: { key } }));
  } catch {
    // нет window (тесты, SSR)
  }
};

/** Хранилище доступно: чтение не бросает и прошлая запись удалась */
export function storeOk(): boolean {
  try {
    return !!ls() && document.documentElement.dataset.store !== '0';
  } catch {
    return false;
  }
}

/** Разбор значения ключа: `{v:1, items}` или массив id; битое и чужая `v` — пусто. Новые — первыми */
export function parse<T extends { id: string }>(raw: string | null): { items: T[]; legacy: boolean } {
  let v: unknown;
  try {
    v = raw ? JSON.parse(raw) : null;
  } catch {
    return { items: [], legacy: false };
  }
  if (Array.isArray(v))
    return {
      items: v
        .filter((x): x is string => typeof x === 'string')
        .reverse()
        .map((id) => ({ id, t: 0 }) as unknown as T),
      legacy: true,
    };
  const o = v as { v?: number; items?: unknown } | null;
  if (o?.v !== 1 || !Array.isArray(o.items)) return { items: [], legacy: false };
  return { items: o.items.filter((x): x is T => typeof (x as { id?: unknown })?.id === 'string'), legacy: false };
}

function read<T extends { id: string }>(key: ListKey): T[] {
  const m = mem.get(key);
  if (m) return m as T[];
  const r = parse<T>(ls()?.getItem(key) ?? null);
  if (r.legacy) legacy.add(key);
  else legacy.delete(key);
  return r.items;
}
function write<T extends { id: string }>(key: ListKey, items: T[]) {
  try {
    const st = ls();
    if (!st) throw new Error('storage');
    st.setItem(key, JSON.stringify(legacy.has(key) ? items.map((x) => x.id).reverse() : { v: 1, items }));
    mem.delete(key);
  } catch {
    mem.set(key, items);
    try {
      document.documentElement.dataset.store = '0';
    } catch {
      // нет document
    }
  }
  changed(key);
}

/** Список `{v:1, items}` с пределом; новые — первыми */
export function storedList<T extends { id: string }>(key: ListKey, limit: number): StoredList<T> {
  const all = () => read<T>(key);
  const list: StoredList<T> = {
    all,
    has: (id) => all().some((x) => x.id === id),
    count: () => all().length,
    add(item) {
      const items = all();
      if (items.some((x) => x.id === item.id)) return 'exists';
      if (items.length >= limit) return 'full';
      write(key, [item, ...items]);
      return 'added';
    },
    remove: (id) =>
      write(
        key,
        all().filter((x) => x.id !== id),
      ),
    toggle(item) {
      if (list.has(item.id)) {
        list.remove(item.id);
        return false;
      }
      return list.add(item) === 'added';
    },
    clear: () => write(key, []),
  };
  return list;
}

export const fav = storedList<FavItem>('fav.v1', FAV_MAX);
export const cmp = storedList<CmpItem>('cmp.v1', CMP_MAX);

/** Подписка на ключ: `store:change` своей вкладки + `storage` других; возвращает отписку */
export function onStore(key: ListKey, cb: () => void): () => void {
  const own = (e: Event) => (e as CustomEvent<{ key?: string }>).detail?.key === key && cb();
  const other = (e: StorageEvent) => e.key === key && cb();
  addEventListener('store:change', own);
  addEventListener('storage', other);
  return () => {
    removeEventListener('store:change', own);
    removeEventListener('storage', other);
  };
}

/**
 * Снимок для ♡ по карточке (писателю — actions.ts core): id, цена из [data-price], планировка из src плана — только
 * своя `{zhk}-{plan}` (генплан `genplan-*`, локация `lokaciya-*`, чужой ЖК — мимо: ревью core r2 spec)
 */
export function favSnapshot(card: Element, id: string, now = Date.now()): FavItem {
  const price = Number(card.querySelector('[data-price]')?.textContent?.replace(/\D/g, '') ?? '');
  const plan = card.querySelector('img[src^="/plans/"], use[href^="/plans/"]');
  const fp = /\/plans\/(.+?)(?:-m)?\.svg(?:#plan)?$/.exec(plan?.getAttribute('src') ?? plan?.getAttribute('href') ?? '')?.[1];
  const own = fp?.startsWith(`${id.slice(0, 2)}-`) ? fp : undefined;
  return { id, t: now, ...(price > 0 ? { p: price } : {}), ...(own ? { fp: own } : {}) };
}
