// Записи коллекций с диска — для тестов и проверок вне Astro: тот же разбор frontmatter и те же zod-схемы, что у
// content.config.ts (glob- и file-лоадеры). Голый Node.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import type { z } from 'zod';
import { FaqEntry, GuideEntry, LegalEntry, NewsEntry, PageEntry, ZhkEntry } from './schema.ts';

const here = fileURLToPath(new URL('../../content/', import.meta.url));
/** src/content/ — от модуля, в бандле — от cwd site/ */
export const CONTENT_DIR = existsSync(here) ? here : join(process.env.OKOEM_SITE_DIR ?? process.cwd(), 'src', 'content');

export interface FsEntry<T> {
  /** id как у glob(): путь от папки коллекции без .md и без `/index` */
  id: string;
  file: string;
  data: T;
  body: string;
}

const FRONT = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

/** Markdown-записи папки коллекции с проверкой схемой */
export function readMd<S extends z.ZodType>(dir: string, schema: S): FsEntry<z.output<S>>[] {
  const root = join(CONTENT_DIR, dir);
  return walk(root)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((file) => {
      const src = readFileSync(file, 'utf8');
      const m = FRONT.exec(src);
      if (!m) throw new Error(`[content] ${file}: нет frontmatter`);
      const res = schema.safeParse(parse(m[1] as string) ?? {});
      if (!res.success) throw new Error(`[content] ${file}: ${res.error.message}`);
      const id = relative(root, file)
        .replace(/\\/g, '/')
        .replace(/\.md$/, '')
        .replace(/\/index$/, '');
      return { id, file, data: res.data, body: m[2] ?? '' };
    });
}

export const zhkEntries = () => readMd('zhk', ZhkEntry);
export const pageEntries = () => readMd('pages', PageEntry);
export const newsEntries = () => readMd('news', NewsEntry);
export const guideEntries = () => readMd('guides', GuideEntry);
export const legalEntries = () => readMd('legal', LegalEntry);

/** faq.yaml: массив записей с id */
export function faqEntries(): FaqEntry[] {
  const raw: unknown = parse(readFileSync(join(CONTENT_DIR, 'faq.yaml'), 'utf8'));
  if (!Array.isArray(raw)) throw new Error('[content] faq.yaml — массив записей');
  return raw.map((r, i) => {
    const res = FaqEntry.safeParse(r);
    if (!res.success) throw new Error(`[content] faq.yaml[${i}]: ${res.error.message}`);
    return res.data;
  });
}
