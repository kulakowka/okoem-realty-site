// Путь запроса → файл сборки для h2.mjs (как Firebase Hosting): каталог без слэша → 301, dot-сегменты → 404,
// регистр имён различается; битый %-код → 400, файл со слэшем (`/404.html/`) → 404; Range → 206 или 416. APFS и NTFS регистр не различают — existsSync('/KARTA-SAYTA/') там true, поэтому каждый
// сегмент сверяется со списком своего каталога (без realpath: симлинки сборки, /tmp → /private/tmp — не помеха).
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, normalize, sep } from 'node:path';

/** Путь внутри root существует с тем же регистром каждого сегмента */
export function existsExact(root, rel) {
  let dir = root;
  for (const seg of rel.split(/[\\/]+/).filter(Boolean)) {
    let names;
    try {
      names = readdirSync(dir);
    } catch {
      return false;
    }
    if (!names.includes(seg)) return false;
    dir = join(dir, seg);
  }
  return existsSync(dir);
}

/** %-декодирование пути; битый код (`/%`, `/%zz`) — null (ответ 400, а не 500) */
export function decodePath(/** @type {string} */ raw) {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

/**
 * @param {string} dist абсолютный путь сборки
 * @param {string} urlPath путь запроса (decodeURIComponent, без query)
 * @returns {{ status: 200, file: string } | { status: 301, location: string } | { status: 404 }}
 */
export function resolveFile(dist, urlPath) {
  if (urlPath.split('/').some((s) => s.startsWith('.'))) return { status: 404 };
  const p = normalize(join(dist, urlPath));
  if (p !== dist && !p.startsWith(dist + sep)) return { status: 404 };
  const rel = p.slice(dist.length);
  if (!existsExact(dist, rel)) return { status: 404 };
  let st;
  try {
    st = statSync(p.replace(/[\\/]+$/, '') || p);
  } catch {
    return { status: 404 }; // гонка с пересборкой
  }
  if (st.isDirectory()) {
    if (!urlPath.endsWith('/')) return { status: 301, location: `${urlPath}/` };
    return existsExact(dist, join(rel, 'index.html')) ? { status: 200, file: join(p, 'index.html') } : { status: 404 };
  }
  // файл со слэшем на конце (`/404.html/`) — Firebase отдаёт 404, statSync дал бы ENOTDIR
  if (urlPath.endsWith('/')) return { status: 404 };
  return { status: 200, file: p.replace(/[\\/]+$/, '') };
}

/**
 * Заголовок Range (один диапазон байтов, RFC 9110 §14): {start, end} — 206; 'unsatisfiable' — 416; null — без Range
 * (нераспознанный — отдаём файл целиком, как Firebase)
 * @param {string | undefined} header
 * @param {number} size
 * @returns {{ start: number, end: number } | 'unsatisfiable' | null}
 */
export function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!m || (!m[1] && !m[2])) return null;
  if (!m[1]) {
    // суффикс: последние N байт; bytes=-0 — пусто
    const n = Number(m[2]);
    return n > 0 && size > 0 ? { start: Math.max(0, size - n), end: size - 1 } : 'unsatisfiable';
  }
  const start = Number(m[1]);
  const end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start >= size || (m[2] && Number(m[2]) < start)) return 'unsatisfiable';
  return { start, end };
}
