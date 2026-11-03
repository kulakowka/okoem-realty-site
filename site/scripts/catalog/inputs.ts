// Входы генератора с диска (пути — от этого файла): projects.yaml, offers.yaml, catalog.config.ts,
// plans/derived.json (зона plans; нет файла — номинал и цели). Разбор — zod без сдвига дат: каталог хранится от anchor.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { Derived, IDENTITY, Offers, Root, withLegend } from '../../src/types/catalog.ts';
import type { GenInput } from './generator.ts';

export const DATA = fileURLToPath(new URL('../../src/data/', import.meta.url));
export const CATALOG_DIR = `${DATA}catalog/`;
const SOURCES = ['projects.yaml', 'offers.yaml', 'catalog.config.ts', 'plans/derived.json'] as const;

const read = (name: string) => (existsSync(DATA + name) ? readFileSync(DATA + name, 'utf8') : undefined);

/** sha256 входных файлов по порядку (отсутствующий derived.json — пустая строка) */
export function configSha256(): string {
  const h = createHash('sha256');
  for (const name of SOURCES) h.update(`${name}\0${read(name) ?? ''}\0`);
  return h.digest('hex');
}

export function loadInputs(): GenInput {
  const yaml = (name: string) => parse(read(name) ?? fail(name)) as unknown;
  const derived = read('plans/derived.json');
  return withLegend(IDENTITY, () => ({
    root: Root.parse(yaml('projects.yaml')),
    offers: Offers.parse(yaml('offers.yaml')),
    ...(derived ? { derived: Derived.parse(JSON.parse(derived)) } : {}),
    configSha256: configSha256(),
  }));
}
function fail(name: string): never {
  throw new Error(`нет src/data/${name}`);
}
