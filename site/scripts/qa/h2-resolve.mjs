// Путь запроса → файл сборки для h2.mjs (как Firebase Hosting): каталог без слэша → 301, dot-сегменты → 404,
// регистр имён различается. APFS и NTFS регистр не различают — existsSync('/KARTA-SAYTA/') там true, поэтому каждый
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
  if (statSync(p).isDirectory()) {
    if (!urlPath.endsWith('/')) return { status: 301, location: `${urlPath}/` };
    return existsExact(dist, join(rel, 'index.html')) ? { status: 200, file: join(p, 'index.html') } : { status: 404 };
  }
  return { status: 200, file: p };
}
