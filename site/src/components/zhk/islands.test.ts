// Острова зоны не тянут модули каркаса: общий с frame.ts модуль Rollup выносит в отдельный чанк, и граф L2 frame
// растёт сверх D107 лишним запросом на каждой странице (ревью r3 perf P0-1). Цели — событием `goal` (frame/goal.ts).
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// тест — рядом с папкой: в islands/ только файлы островов (§7.3 Ж, D121, гейт [contract])
const DIR = fileURLToPath(new URL('./islands/', import.meta.url));
const files = readdirSync(DIR).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));

describe('острова zhk', () => {
  it('файлы есть', () => expect(files).toEqual(expect.arrayContaining(['gallery-view.ts', 'hero-video.ts'])));

  it.each(files)('%s — без импортов из layout/frame', (f) => {
    const src = readFileSync(DIR + f, 'utf8');
    const from = [...src.matchAll(/\b(?:import|export)\b[^;'"]*?\bfrom\s*['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]/g)].map(
      (m) => m[1] ?? m[2],
    );
    expect(from.filter((p) => /layout\/frame(\/|$)/.test(p))).toEqual([]);
  });

  it('hero-video шлёт цель video_play событием goal', () => {
    const src = readFileSync(DIR + 'hero-video.ts', 'utf8');
    expect(src).toMatch(/new CustomEvent\('goal', \{ detail: \{ name: 'video_play', params: \{ id: 'V1' \} \} \}\)/);
  });
});
