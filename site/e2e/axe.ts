// axe для e2e (SPEC §6.2): теги, область, вердикт по эталону (pending — предупреждение, сданный — ошибка).
import AxeBuilder from '@axe-core/playwright';
import type { Page, TestInfo } from '@playwright/test';
import { expect } from './fixtures.ts';
import { settle, type Template } from './helpers.ts';

export const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

/** Нарушения axe строками `id: n узлов (цели)`; область — селектор или вся страница */
export async function axe(page: Page, include?: string): Promise<string[]> {
  await settle(page);
  let b = new AxeBuilder({ page }).withTags(TAGS);
  if (include) b = b.include(include);
  const { violations } = await b.analyze();
  return violations.map(
    (v) =>
      `${v.id}: ${v.nodes.length} (${v.nodes
        .slice(0, 3)
        .map((n) => n.target.join(' '))
        .join(', ')})`,
  );
}

/** pending-эталон: предупреждение в отчёте; сданный — ошибка */
export function verdict(info: TestInfo, e: Template | null, found: string[]) {
  if (e?.pending) {
    for (const f of found) info.annotations.push({ type: 'warning', description: `${e.key} pending: ${f}` });
    return;
  }
  expect(found).toEqual([]);
}
