// Слоты клиента (slots.ts) = lotSlots() data на каждой строке catalog.json (D18, D109); шаблоны ссылок = url.* core.
import { describe, expect, it } from 'vitest';
import { lotSlots, slotLotOfRow } from '~/lib/catalog/status';
import { url } from '~/lib/routes';
import { CATALOG, HREFS } from './page';
import { fill, rowSlots } from './slots';

describe('слоты клиента', () => {
  it(`= lotSlots() на всех ${CATALOG.rows.length} строках catalog.json`, () => {
    for (let i = 0; i < CATALOG.rows.length; i++)
      expect(rowSlots(CATALOG, i, HREFS), String(i)).toEqual(lotSlots(slotLotOfRow(CATALOG, i)));
  });
  it('шаблоны ссылок = url.* на всех ЖК, планировках и акциях словаря', () => {
    expect(HREFS.a).toBe('/zhk/{z}/kvartira/k{k}-{n}/');
    expect(HREFS.t).toBe('/zhk/{z}/taunhaus/t{k}-{n}/');
    for (const z of CATALOG.dict.zk) expect(fill(HREFS.ps, { z: z[1] })).toBe(url.plans({ slug: z[1] }));
    for (const f of CATALOG.dict.fp) {
      const z = CATALOG.dict.zk.find((x) => f[0].startsWith(`${x[0]}-`));
      if (!z) continue;
      const slug = f[0].slice(z[0].length + 1);
      expect(fill(HREFS.p, { z: z[1], s: slug })).toBe(url.plan({ zhk: z[1], slug }));
    }
    for (const p of CATALOG.dict.pm) expect(fill(HREFS.o, { s: p[0] })).toBe(url.offer(p[0]));
  });
});
