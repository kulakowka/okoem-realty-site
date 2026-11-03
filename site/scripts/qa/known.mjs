// Известные нарушения, переданные владельцам (храповик): scripts/qa/known.json = { "<гейт>": { "<ключ>": "<зона>" } }.
// Ключ — текст ошибки гейта без номеров строк. Совпавшая ошибка становится предупреждением «известно (зона)»,
// новая остаётся ошибкой; запись без совпадения — «исправлено, убрать из known.json». Пополняет список только qa
// вместе с просьбой в docs/zones/qa.md → зоне-владельцу.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const KNOWN_FILE = fileURLToPath(new URL('known.json', import.meta.url));

/** Ключ ошибки: без `:строка:` и `:строка:колонка` после пути */
export const keyOf = (e) =>
  e
    .replace(/(\.[a-z]+):\d+(?::\d+)?(?=[:\s])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

export const loadKnown = (file = KNOWN_FILE) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {});

/** Деление ошибок гейта: { errors, known: [{e, zone}], stale: [key] } */
export function applyKnown(gate, errors, known = loadKnown()) {
  const list = known[gate] ?? {};
  const hit = new Set();
  const out = { errors: [], known: [], stale: [] };
  for (const e of errors) {
    const k = keyOf(e);
    if (list[k]) {
      hit.add(k);
      out.known.push({ e, zone: list[k] });
    } else out.errors.push(e);
  }
  out.stale = Object.keys(list).filter((k) => !hit.has(k));
  return out;
}
