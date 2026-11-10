// Клиентский каталог для движков выдачи, шахматки и T29 (D18, D91 п. 3): один fetch catalog.<hash>.json (L0 ставит
// preload при html.q, оболочка острова начинает запрос параллельно с import() движка), таймаут 8 с; 404 после деплоя
// (вкладка старше сборки) — один location.replace, флаг в sessionStorage.
import url from '~/.generated/catalog.json?url';
import { decode, type Item } from '~/lib/catalog/view';
import type { ClientCatalog } from '~/types/catalog';

export interface Loaded {
  c: ClientCatalog;
  items: Item[];
  promos: string[];
}

const RELOAD = 'catalog.reload';
let pending: Promise<Loaded> | undefined;

/** Запрос JSON (его же зовёт оболочка острова — ответ передаётся в load) */
export const request = (): Promise<Response> => fetch(url, { signal: AbortSignal.timeout(8000), credentials: 'same-origin' });

/** Каталог (мемо на страницу); `pre` — уже начатый запрос оболочки; ошибка — отклонённое обещание, повтор — load(true) */
export function load(again = false, pre?: Promise<Response>): Promise<Loaded> {
  if (pending && !again) return pending;
  pending = (again || !pre ? request() : pre)
    .then((r) => {
      if (r.status === 404) {
        try {
          if (!sessionStorage.getItem(RELOAD)) {
            sessionStorage.setItem(RELOAD, '1');
            location.replace(location.href);
          }
        } catch {
          // хранилище недоступно — без перезагрузки, покажем ошибку
        }
      }
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<ClientCatalog>;
    })
    .then((c) => ({ c, items: decode(c), promos: c.dict.pm.map((p) => p[0]) }));
  pending.catch(() => (pending = undefined));
  return pending;
}

/** Уступить главному потоку: выход шторки и ввод — раньше рендера (40 §40.7.1, INP) */
export const yieldToMain = (): Promise<void> =>
  (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler?.yield?.() ?? new Promise((r) => setTimeout(r, 0));

/** После ближайшей отрисовки: задача следующего кадра (rAF → setTimeout) — тяжёлое дело не делит кадр с прошлым */
export const afterPaint = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
