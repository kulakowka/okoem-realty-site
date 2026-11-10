// Строка проданной в избранном (20 §20.21, D91 п. 5): ссылка на T07 — только для планировки из каталога ЖК лота.
import { describe, expect, it } from 'vitest';
import raw from '~/.generated/catalog.json';
import type { ClientCatalog } from '~/types/catalog';
import { planOf } from './fav-view';

const c = raw as unknown as ClientCatalog;
const real = c.dict.fp.map((f) => f[0]).find((f) => f.startsWith('tz-')) as string;

describe('planOf (ссылка «больше не продаётся»)', () => {
  it('планировка ЖК лота из dict.fp — её слаг; зеркальная — тот же слаг', () => {
    expect(real).toBeTruthy();
    expect(planOf(c, { id: 'tz-k4-118', fp: real })).toBe(real.slice(3));
    expect(planOf(c, { id: 'tz-k4-118', fp: `${real}-m` })).toBe(real.slice(3));
  });
  it('генплан, локация, чужой ЖК, похожий на настоящий слаг и пусто — null (фолбэк на T06)', () => {
    for (const fp of ['genplan-tz-k1', 'lokaciya-tz', real.replace('tz-', 'sg-'), 'tz-2e-999m', undefined])
      expect(planOf(c, { id: 'tz-k4-118', fp })).toBeNull();
  });
});
