// Списки ♡ ⇄ T29 (80 §80.12, 20 §20.21): fav.v1 ≤ 50, cmp.v1 ≤ 4 — формат и поведение lib/storage.ts (convert):
// `{v:1, items}`, новые первыми, сбой записи — память вкладки и <html data-store="0">, запись шлёт `store:change`;
// ♡ ⇄ на карточках пишет frame core (actions.ts) тем же форматом. Своим кодом, без чанка lib/storage: тот везёт
// sessionStorage, квиз и реестр ключей — +0,4 КБ к старту T29 у потолка 15 (§6.1, ревью r3 perf P0-1); так же поступают
// lead-form convert и hash.ts buy. Совместимость с lib/storage — тест store.test.ts.
import type { FavItem, StoredList } from '~/lib/storage';

export type { FavItem, StoredList };
export interface CmpItem {
  id: string;
  t: number;
}
export type ListKey = 'fav.v1' | 'cmp.v1';

const mem = new Map<ListKey, unknown[]>();

/** Хранилище доступно: чтение не бросает и прошлая запись удалась (иначе <html data-store="0">) */
export function storeOk(): boolean {
  try {
    return !!localStorage && document.documentElement.dataset.store !== '0';
  } catch {
    return false;
  }
}

function read<T extends { id: string }>(key: ListKey): T[] {
  const m = mem.get(key);
  if (m) return m as T[];
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null') as { v?: number; items?: unknown } | null;
    return v?.v === 1 && Array.isArray(v.items) ? (v.items.filter((x) => typeof (x as T | null)?.id === 'string') as T[]) : [];
  } catch {
    return [];
  }
}
function write(key: ListKey, items: unknown[]) {
  try {
    localStorage.setItem(key, JSON.stringify({ v: 1, items }));
    mem.delete(key);
  } catch {
    mem.set(key, items);
    try {
      document.documentElement.dataset.store = '0';
    } catch {
      // нет document
    }
  }
  try {
    dispatchEvent(new CustomEvent('store:change', { detail: { key } }));
  } catch {
    // нет window
  }
}

/** Что зовёт T29 из списка (StoredList lib/storage): переключает ♡ ⇄ и чистит frame core — toggle и clear не нужны */
export type T29List<T extends { id: string }> = Pick<StoredList<T>, 'all' | 'has' | 'count' | 'add' | 'remove'>;

/** Список с пределом (подмножество StoredList lib/storage) */
export function storedList<T extends { id: string }>(key: ListKey, limit: number): T29List<T> {
  const all = () => read<T>(key);
  return {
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
  };
}

export const fav = storedList<FavItem>('fav.v1', 50);
export const cmp = storedList<CmpItem>('cmp.v1', 4);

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
