// Строка проданной в избранном (20 §20.21, D91 п. 5): ссылка на T07 — только для планировки из каталога ЖК лота;
// подборка ?ids= — только лоты ЖК каталога; снимок ♡ — с подписью `l` (80 §80.12).
import { describe, expect, it } from 'vitest';
import raw from '~/.generated/catalog.json';
import type { ClientCatalog } from '~/types/catalog';
import { known } from './fav-view';
import { planOf } from './fav-acts';
import { snapLabel } from './shared';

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

describe('подборка по ссылке и снимок', () => {
  it('?ids= — лоты ЖК, которого нет в каталоге, отброшены (грамматика пускает любые две буквы)', () => {
    expect(known(['zz-k1-1', 'tz-k4-118', 'ab-t1-2'], c)).toEqual(['tz-k4-118']);
    expect(known(['zz-k1-1'], c)).toEqual([]);
  });
  it('l снимка — «Кв. N, корп. K · ЖК», как пишет frame core; ЖК вне каталога — без имени', () => {
    const tz = c.dict.zk.find((z) => z[0] === 'tz')?.[3];
    expect(snapLabel('tz-k4-118', c)).toBe(`Кв. 118, корп. 4 · ${tz}`);
    expect(snapLabel('sg-t2-5', c)).toMatch(/^Таунхаус 5, блок 2 · /);
    expect(snapLabel('zz-k1-1', c)).toBe('Кв. 1, корп. 1');
  });
});
