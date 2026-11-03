#!/usr/bin/env node
// Порт сервера проверок по месту запуска (D78, 60 §60.18): в worktree зоны `.wt/<zone>/site` — порт зоны из zones.json,
// в main — 4400; `--dev` — порт `astro dev` (порт − 100). PORT в env важнее. Без него зона больше не попадает
// на чужой сервер: npm-скрипты, verify и Playwright (reuseExistingServer) берут порт отсюда.
//   node scripts/qa/port.mjs [--dev]   → печатает число
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const MAIN_PORT = 4400;
const ZONES = fileURLToPath(new URL('../zones.json', import.meta.url));

/** Зона worktree по пути site/: `…/.wt/<zone>/site/…` → zone; main — null */
export function zoneOf(path = fileURLToPath(import.meta.url)) {
  return /[\\/]\.wt[\\/]([a-z-]+)[\\/]site(?:[\\/]|$)/.exec(path)?.[1] ?? null;
}

/**
 * Порт h2.mjs (или astro dev при dev = true)
 * @param {{ env?: Record<string, string | undefined>, path?: string, dev?: boolean, zones?: Record<string, { port?: number }> }} [o]
 */
export function portOf({ env = process.env, path, dev = false, zones } = {}) {
  const fixed = dev ? env.DEV_PORT : env.PORT;
  if (fixed) return Number(fixed);
  const zone = zoneOf(path);
  const list = zones ?? JSON.parse(readFileSync(ZONES, 'utf8'));
  const port = zone && typeof list[zone]?.port === 'number' ? list[zone].port : MAIN_PORT;
  return dev ? port - 100 : port;
}

if (import.meta.main) console.log(portOf({ dev: process.argv.includes('--dev') }));
