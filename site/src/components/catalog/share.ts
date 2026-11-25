// Подборка по ссылке T29 (20 §20.21): ?ids= (QUERY_KEYS: `tz/k4-118`, ≤ 20) — разбор (вид избранного) и ссылка
// «Отправить близким» (fav-acts, по клику). Сравнению не нужна — не в его старте (D127 ≤ 14).
export const MAX_SHARE = 20;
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
