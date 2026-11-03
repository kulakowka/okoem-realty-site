// Версии юридических документов для каркаса и форм (D59, 70 §70.10.4, §70.11): `legalRef('soglasie-pd')` →
// `soglasie-pd@1` из frontmatter src/content/legal/{doc}.md — Base ставит `<html data-pd-ver data-ad-ver>`, баннер
// cookie — `consent.v1.v`. Синхронно (Vite eager glob, без astro:content): Base зовёт её в каждом рендере.
import { parse } from 'yaml';
import type { LegalDoc } from '../../lib/routes.ts';

const RAW = import.meta.glob<string>('../../content/legal/*.md', { eager: true, query: '?raw', import: 'default' });
const FRONT = /^---\r?\n([\s\S]*?)\r?\n---/;

const VERSIONS: ReadonlyMap<string, number> = new Map(
  Object.entries(RAW).map(([file, src]) => {
    const doc = /([a-z-]+)\.md$/.exec(file)?.[1] ?? file;
    const v = (parse(FRONT.exec(src)?.[1] ?? '') as { version?: unknown } | null)?.version;
    if (!Number.isInteger(v)) throw new Error(`[legal] legal/${doc}.md: нет целой version во frontmatter`);
    return [doc, v as number];
  }),
);

/** `{doc}@{version}` — версия документа, с которой пользователь согласился */
export function legalRef(doc: LegalDoc): string {
  const v = VERSIONS.get(doc);
  if (v === undefined) throw new Error(`[legal] нет src/content/legal/${doc}.md`);
  return `${doc}@${v}`;
}
