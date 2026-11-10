// feedProd()/coordsAllowed() (ревью data r4, r1 10.11): матрица INDEXING_MODE × site.demo — координаты и проверка
// prod-ID только в рабочем prod; демо в режиме prod их не открывает (50 §50.6, D64).
import { INDEXING_MODE } from 'astro:env/server';
import { describe, expect, it } from 'vitest';
import { SITE_DEMO } from '../../../components/layout/chrome-data.ts';
import { coordsAllowed, feedProd } from './endpoint.ts';

describe('фиды: prod-ветка по режиму и демо', () => {
  it('матрица режим × демо: true — только prod вне демо', () => {
    const rows = (['closed', 'open', 'prod', undefined] as const).flatMap((mode) =>
      [true, false].map((demo) => [mode, demo, feedProd(mode, demo), coordsAllowed(mode, demo)]),
    );
    expect(rows).toEqual([
      ['closed', true, false, false],
      ['closed', false, false, false],
      ['open', true, false, false],
      ['open', false, false, false],
      ['prod', true, false, false], // демо в prod — координат нет (D64)
      ['prod', false, true, true],
      [undefined, true, false, false],
      [undefined, false, false, false],
    ]);
  });
  it('по умолчанию — env сборки и SITE_DEMO: демо-проект в prod координаты не открывает', () => {
    expect(SITE_DEMO).toBe(true);
    expect([feedProd(), coordsAllowed()]).toEqual([feedProd(INDEXING_MODE, SITE_DEMO), feedProd(INDEXING_MODE, SITE_DEMO)]);
    expect([feedProd('prod'), coordsAllowed('prod')]).toEqual([false, false]);
  });
});
