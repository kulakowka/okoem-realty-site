// Подборка по ссылке ?ids= (20 §20.21, QUERY_KEYS ids ≤ 20) и подпись лота по id.
import { describe, expect, it } from 'vitest';
import { GRAMMAR } from '~/lib/query';
import { lotLabel } from './shared';
import { MAX_SHARE, fromShareId, sharePath, sharedIds, toShareId } from './share';

describe('ids', () => {
  it('id лота ↔ значение ids по грамматике query.ts', () => {
    for (const id of ['tz-k4-118', 'sg-t2-5', 'oy-k12-1003']) {
      expect(fromShareId(toShareId(id))).toBe(id);
      expect(GRAMMAR.ids.test(toShareId(id))).toBe(true);
    }
    expect(fromShareId('tz/k4')).toBeNull();
    expect(fromShareId('../k4-1')).toBeNull();
  });
  it('разбор: порядок ссылки, без повторов и мусора, ≤ 20; пусто — null', () => {
    expect(sharedIds('?ids=tz/k4-118,oy/k1-26,tz/k4-118,bad')).toEqual(['tz-k4-118', 'oy-k1-26']);
    expect(sharedIds('?ids=')).toBeNull();
    expect(sharedIds('?ids=x,y')).toBeNull();
    expect(sharedIds('?zhk=tz')).toBeNull();
    const many = Array.from({ length: 30 }, (_, k) => `tz/k1-${k + 1}`).join(',');
    expect(sharedIds(`?ids=${many}`)).toHaveLength(MAX_SHARE);
  });
  it('путь подборки — первые 20, читаемые запятые и слэши', () => {
    expect(sharePath('/izbrannoe/', ['tz-k4-118', 'sg-t2-5'])).toBe('/izbrannoe/?ids=tz/k4-118,sg/t2-5');
    const ids = Array.from({ length: 25 }, (_, k) => `tz-k1-${k + 1}`);
    expect(sharedIds(sharePath('/izbrannoe/', ids).slice('/izbrannoe/'.length))).toHaveLength(MAX_SHARE);
  });
});

describe('lotLabel', () => {
  it('квартира и таунхаус; чужой id — как есть', () => {
    expect(lotLabel('tz-k4-118')).toBe('Кв. 118, корп. 4');
    expect(lotLabel('sg-t2-5')).toBe('Таунхаус 5, блок 2');
    expect(lotLabel('tz-k1-p3')).toBe('tz-k1-p3');
  });
});
