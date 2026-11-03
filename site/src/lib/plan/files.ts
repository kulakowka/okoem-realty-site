// Файлы зоны plans (10 §10.1): src/data/plans/{id}.json — геометрия (источник правды площадей, D75),
// plans/overrides/{id}.json — оверрайды черновика, plans/derived.json — площади для генератора каталога.
// Пути — от import.meta.url; в бандле Astro (там он указывает на чанк) — от cwd site/, как lib/catalog/load.ts.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Derived, PlanFile } from '../../types/catalog.ts';
import type { PlanOverride } from './spec.ts';

const here = fileURLToPath(new URL('../../data/', import.meta.url));
export const DATA_DIR = existsSync(join(here, 'tokens.json')) ? here : join(process.env.OKOEM_SITE_DIR ?? process.cwd(), 'src', 'data');
export const PLANS_DIR = join(DATA_DIR, 'plans');
export const OVERRIDES_DIR = join(PLANS_DIR, 'overrides');
export const DERIVED_FILE = join(PLANS_DIR, 'derived.json');

const ID_RE = /^[LT]\d{2}$/;
const ids = (dir: string) =>
  existsSync(dir)
    ? readdirSync(dir)
        .map((f) => f.replace(/\.json$/, ''))
        .filter((f) => ID_RE.test(f))
        .sort()
    : [];

/** Планировки с геометрией (готовые к рендеру) */
export const planIds = () => ids(PLANS_DIR);
export const overrideIds = () => ids(OVERRIDES_DIR);

// кеш по времени изменения: astro dev подхватывает правку JSON без перезапуска, сборка читает файл один раз
const cache = new Map<string, { mtime: number; file: PlanFile }>();
/** Геометрия планировки (zod .strict()); нет файла — null */
export function readPlan(id: string): PlanFile | null {
  const path = join(PLANS_DIR, `${id}.json`);
  if (!existsSync(path)) return null;
  const mtime = statSync(path).mtimeMs;
  const hit = cache.get(id);
  if (hit && hit.mtime === mtime) return hit.file;
  const file = PlanFile.parse(JSON.parse(readFileSync(path, 'utf8')));
  if (file.layoutId !== id) throw new Error(`plans/${id}.json: layoutId = ${file.layoutId}`);
  cache.set(id, { mtime, file });
  return file;
}
export function readOverride(id: string): PlanOverride | null {
  const path = join(OVERRIDES_DIR, `${id}.json`);
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as PlanOverride) : null;
}
export function readDerived(): Derived | null {
  return existsSync(DERIVED_FILE) ? Derived.parse(JSON.parse(readFileSync(DERIVED_FILE, 'utf8'))) : null;
}

interface Tokens {
  color: Record<string, string>;
}
let tokens: Tokens | undefined;
/** Цвета для файлов SVG и PNG — атрибутами из tokens.json (30 §30.2: HEX вне токенов в CSS запрещён) */
export function color(name: string): string {
  tokens ??= JSON.parse(readFileSync(join(DATA_DIR, 'tokens.json'), 'utf8')) as Tokens;
  const c = tokens.color[name];
  if (!c) throw new Error(`plan: нет цвета ${name} в tokens.json`);
  return c;
}
