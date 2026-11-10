// Известные нарушения, переданные владельцам (храповик): scripts/qa/known.json =
//   { "<гейт>": { "<ключ>": { "zone": "<зона>", "n": <сколько> } } }   (строка "<зона>" — то же с n = 1).
// Ключ — текст ошибки гейта без номеров строк и хешей `_astro` (кадр `vl-EXT~m115.zqsO_Z6j.avif` → `vl-EXT…avif`).
// Совпавшая ошибка — предупреждение «известно (зона)», но не больше n раз: сверх n — снова ошибка (одна запись не глушит
// новые нарушения с тем же ключом); запись без совпадений или с меньшим числом — «убрать / уменьшить в known.json».
// Пополняет список только qa вместе с просьбой в docs/zones/qa.md → зоне-владельцу.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const KNOWN_FILE = fileURLToPath(new URL('known.json', import.meta.url));

/** @typedef {{ zone: string, n: number }} KnownEntry */
/** @typedef {Record<string, Record<string, KnownEntry | string>>} Known */

/** Ключ ошибки: без `:строка:` и `:строка:колонка` после пути; файлы `_astro` — по имени кадра или чанка, без хешей */
export const keyOf = (/** @type {string} */ e) =>
  e
    .replace(/(\.[a-z]+):\d+(?::\d+)?(?=[:\s])/g, '$1')
    .replace(/\/_astro\/([^/\s.~]+)[^/\s]*?\.(avif|jpe?g|png|webp|svg|js|css|woff2|json)\b/g, '/_astro/$1…$2')
    .replace(/\s+/g, ' ')
    .trim();

export const loadKnown = (file = KNOWN_FILE) => (existsSync(file) ? /** @type {Known} */ (JSON.parse(readFileSync(file, 'utf8'))) : {});

/** Запись known.json: строка — зона с n = 1 */
export const entryOf = (/** @type {KnownEntry | string} */ v) =>
  typeof v === 'string' ? { zone: v, n: 1 } : { zone: v.zone, n: v.n ?? 1 };

/**
 * Деление ошибок гейта: { errors, known: [{e, zone}], stale: [«ключ» | «ключ (n N → M)»] }
 * @param {string} gate
 * @param {string[]} errors
 * @param {Known} [known]
 */
export function applyKnown(gate, errors, known = loadKnown()) {
  const list = known[gate] ?? {};
  /** @type {Map<string, number>} */
  const used = new Map();
  const out = {
    errors: /** @type {string[]} */ ([]),
    known: /** @type {{ e: string, zone: string }[]} */ ([]),
    stale: /** @type {string[]} */ ([]),
  };
  for (const e of errors) {
    const k = keyOf(e);
    const v = list[k];
    if (!v) {
      out.errors.push(e);
      continue;
    }
    const { zone, n } = entryOf(v);
    const u = used.get(k) ?? 0;
    used.set(k, u + 1);
    if (u < n) out.known.push({ e, zone });
    else out.errors.push(`${e} (сверх known.json: известно ${n}, ${zone})`);
  }
  for (const [k, v] of Object.entries(list)) {
    const { n } = entryOf(v);
    const u = used.get(k) ?? 0;
    if (!u) out.stale.push(k);
    else if (u < n) out.stale.push(`${k} (n ${n} → ${u})`);
  }
  return out;
}

/** Всего записей (вхождений) в known.json — гейт интеграции: должно быть 0 (§6.9) */
export const knownCount = (/** @type {Known} */ known) =>
  Object.values(known).reduce((s, g) => s + Object.values(g).reduce((a, v) => a + entryOf(v).n, 0), 0);
