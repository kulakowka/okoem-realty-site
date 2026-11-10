// Карта островов L1 (boot.ts) = ISLANDS §7.3 Ж = файлы components/<dir>/islands/<tag>.ts (тег = имя файла, D121)
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ISLANDS } from '~/types/contracts';

const here = new URL('.', import.meta.url).pathname;
const root = join(here, '..');
const src = readFileSync(join(here, 'boot.ts'), 'utf8');
/** [тег, путь импорта] из записей `'tag': () => import('…')` */
const map = [...src.matchAll(/^\s*'([a-z-]+)': \(\) => import\('([^']+)'\),$/gm)].map((m) => [m[1]!, m[2]!] as const);
const files = readdirSync(root, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .flatMap((d) => {
    try {
      return readdirSync(join(root, d.name, 'islands'))
        .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
        .map((f) => `${d.name}/${f.slice(0, -3)}`);
    } catch {
      return [];
    }
  });

describe('boot: карта островов', () => {
  it('14 записей — ровно теги ISLANDS', () => {
    expect(map.map(([t]) => t).sort()).toEqual(Object.keys(ISLANDS).sort());
  });
  it('путь — components/<dir>/islands/<tag> из ISLANDS', () => {
    for (const [tag, path] of map) {
      const dir = ISLANDS[tag as keyof typeof ISLANDS].dir;
      expect(path, tag).toBe(dir === 'layout' ? `./islands/${tag}` : `../${dir}/islands/${tag}`);
    }
  });
  it('каждый файл islands/*.ts — в карте (новый остров без записи не грузится)', () => {
    expect(files.sort()).toEqual(map.map(([tag]) => `${ISLANDS[tag as keyof typeof ISLANDS].dir}/${tag}`).sort());
  });
});
