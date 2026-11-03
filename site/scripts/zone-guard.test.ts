import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { checkDiff, fromRepo, loadGenerated, loadZones, ownersOf, parseRaw, selfTest, ZONE_NAMES } from './zone-guard.mjs';
import { loadTemplates, selectTemplates } from './qa/templates.mjs';

const zones = loadZones();
const owner = (p: string) => ownersOf(p, zones);

describe('zones.json', () => {
  it('12 зон ядра §7.2 с портами 4401–4412', () => {
    expect(Object.keys(zones).sort()).toEqual([...ZONE_NAMES].sort());
    expect(new Set(Object.values(zones).map((z) => z.port)).size).toBe(12);
    expect(zones.lot.port).toBe(4411);
    expect(zones['qa-gates'].port).toBe(4412);
  });
  it('эталоны сдачи зон есть в templates.json', () => {
    const all = loadTemplates();
    for (const z of Object.values(zones)) expect(() => selectTemplates(all, z.templates)).not.toThrow();
  });
  it('префиксы CSS не повторяются между зонами', () => {
    const all = Object.values(zones).flatMap((z) => z.css);
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('ownersOf', () => {
  it.each([
    ['astro.config.mjs', 'core'],
    ['../.gitattributes', 'core'],
    ['src/styles/ui.css', 'core'],
    ['src/lib/catalog/indexes.ts', 'data'],
    ['src/lib/catalog/filter.ts', 'catalog'],
    ['src/lib/catalog/seo.test.ts', 'data'],
    ['src/pages/zhk/[zhk]/kvartiry/index.astro', 'catalog'],
    ['src/pages/zhk/[zhk]/kvartira/[lot].astro', 'lot'],
    ['src/pages/zhk/[zhk]/genplan.astro', 'lot'],
    ['src/pages/zhk/[zhk]/index.astro', 'complex'],
    ['src/pages/zhk/[zhk]/hod-stroitelstva/index.astro', 'complex'],
    ['src/styles/plans/critical/plan.css', 'plans'],
    ['../media/raw/vl-EXT.png', 'media'],
    ['public/favicon.svg', 'media'],
    ['public/fonts/onest-400-600.8b376cea.woff2', 'core'],
    ['scripts/qa/lh.mjs', 'qa'],
    ['scripts/qa/iptc-check.mjs', 'qa-gates'],
    ['e2e/catalog.spec.ts', 'qa'],
    ['e2e/legal/consent.spec.ts', 'qa-gates'],
    ['seo/landings.json', 'data'], // D108: владелец — генератор
    ['seo/lifecycle.json', 'core'],
    ['seo/fixtures/yml-sample.xml', 'qa-gates'],
    ['src/dev/lot.astro', 'lot'],
    ['src/dev/spike-t01.astro', 'core'],
    ['../docs/zones/qa.md', 'qa'],
    ['scripts/zone-guard.test.ts', 'qa'],
    ['src/lib/routes.test.ts', 'core'],
    ['src/lib/plan/render.test.ts', 'plans'],
  ])('%s → %s', (path, zone) => expect(owner(path)).toEqual([zone]));

  it('спека и чужие пути без владельца', () => {
    expect(owner('../docs/spec/SPEC.md')).toEqual([]);
    expect(owner('../docs/zones/nobody.md')).toEqual([]);
  });
  it('fromRepo: site/ → от site, прочее — ../', () => {
    expect(fromRepo('site/src/a.ts')).toBe('src/a.ts');
    expect(fromRepo('docs/zones/qa.md')).toBe('../docs/zones/qa.md');
  });
});

describe('checkDiff', () => {
  const raw = [
    ':000000 100644 0000000 1111111 A\tsite/scripts/verify.mjs',
    ':100644 100644 2222222 3333333 M\tdocs/zones/qa.md',
    ':100644 100644 4444444 5555555 M\tsite/src/styles/ui.css',
    ':100644 000000 6666666 0000000 D\tsite/src/data/market.json',
    ':100755 120000 7777777 8888888 T\tsite/scripts/qa/cert.sh',
    ':000000 120000 0000000 9999999 A\tsite/scripts/qa/link.mjs',
    ':100644 100644 aaaaaaa bbbbbbb M\tdocs/spec/SPEC.md',
  ].join('\n');
  const entries = parseRaw(raw);

  it('parseRaw читает статус, путь и режимы', () => {
    expect(entries[0]).toEqual({ status: 'A', path: 'site/scripts/verify.mjs', srcMode: '000000', dstMode: '100644' });
    expect(entries).toHaveLength(7);
  });
  it('чужие файлы, смена типа и симлинки — ошибки; свои файлы и docs/zones/qa.md — нет', () => {
    const { errors } = checkDiff('qa', entries, zones);
    expect(errors).toEqual([
      '[own] site/src/styles/ui.css: владелец — core (статус M)',
      '[own] site/src/data/market.json: владелец — data (статус D)',
      '[type] site/scripts/qa/cert.sh: смена типа файла (100755 → 120000)',
      '[type] site/scripts/qa/link.mjs: симлинк в диффе',
      '[own] docs/spec/SPEC.md: владельца нет (статус M)',
    ]);
  });
  it('неизвестная зона — исключение', () => expect(() => checkDiff('nope', [], zones)).toThrow(/нет зоны/));
  it('генерируемые выходы (D108): чужие можно менять, удалять — нет; прочие чужие — ошибка', () => {
    const gen = loadGenerated();
    const plans = parseRaw(
      [
        ':100644 100644 1111111 2222222 M\tsite/src/data/plans/derived.json',
        ':100644 100644 1111111 2222222 M\tsite/src/data/catalog/tz.json',
        ':100644 100644 1111111 2222222 M\tsite/seo/landings.json',
        ':100644 000000 1111111 0000000 D\tsite/src/data/catalog/oy.json',
        ':100644 100644 1111111 2222222 M\tsite/src/data/catalog.config.ts',
      ].join('\n'),
    );
    const r = checkDiff('plans', plans, zones, gen);
    expect(r.generated).toEqual(['site/src/data/catalog/tz.json', 'site/seo/landings.json']);
    expect(r.errors).toEqual([
      '[own] site/src/data/catalog/oy.json: владелец — data (статус D)',
      '[own] site/src/data/catalog.config.ts: владелец — data (статус M)',
    ]);
  });
});

describe('selfTest', () => {
  it('у каждого файла репозитория ровно один владелец', () => {
    const files = execFileSync('git', ['ls-files', '--full-name', ':/'], { encoding: 'utf8' }).split('\n').filter(Boolean);
    expect(selfTest(files, zones).errors).toEqual([]);
  });
  it('ловит файл без владельца и двойное владение', () => {
    const twice = { ...zones, extra: { ...zones.qa, port: 4410 } };
    const r = selfTest(['site/nowhere.txt', 'site/scripts/verify.mjs'], twice);
    expect(r.errors).toContain('[owner] site/nowhere.txt: владельца нет');
    expect(r.errors).toContain('[owner] site/scripts/verify.mjs: qa + extra');
    expect(r.errors.some((e) => e.startsWith('[zones]'))).toBe(true);
  });
});
