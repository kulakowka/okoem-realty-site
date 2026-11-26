import { describe, expect, it } from 'vitest';
import { AD_KEYS, GRAMMAR, HASH, QUERY_KEYS, QUERY_RE, cleanParam, normalize, parse } from './query.ts';

describe('query: ключи', () => {
  it('у каждого ключа есть грамматика; euro и ids — в QUERY_KEYS', () => {
    expect(Object.keys(GRAMMAR).sort()).toEqual([...QUERY_KEYS].sort());
    expect(QUERY_KEYS).toContain('euro');
    expect(QUERY_KEYS).toContain('ids');
  });
  it('рекламные и фильтровые ключи не пересекаются', () => {
    expect(QUERY_KEYS.filter((k) => (AD_KEYS as readonly string[]).includes(k))).toEqual([]);
  });
  it('Clean-param: две строки ≤ 500 знаков, ровно ключи QUERY_KEYS ∪ AD_KEYS', () => {
    const lines = cleanParam();
    expect(lines).toHaveLength(2);
    for (const l of lines) expect(l.length).toBeLessThanOrEqual(500);
    const keys = lines.flatMap((l) => l.replace('Clean-param: ', '').split('&'));
    expect(new Set(keys)).toEqual(new Set([...AD_KEYS, ...QUERY_KEYS]));
  });
});

describe('query: parse()', () => {
  it('отбрасывает неизвестное, невалидное и AD_KEYS', () => {
    expect(parse('?zhk=tz&rooms=2&utm_source=ya&foo=1&price=abc')).toEqual({ zhk: 'tz', rooms: '2' });
  });
  it.each([
    ['price', '15.5-30', true],
    ['price', '40-', true],
    ['price', '-25.8', true],
    ['price', '-18.75', true], // D139 п. 1: два знака
    ['price', '-18.755', false],
    ['price', '1000-2000', false],
    ['area', '36-80', true],
    ['term', '30', true],
    ['term', '31', false],
    ['down', '0', false],
    ['etazh', '2-5,not-first', true],
    ['ready', 'built,2027', true],
    ['view', 'far', true],
    ['ids', 'tz/k4-118,sg/t3-2', true],
    ['ids', 'tz/k4-118,TZ/k1-1', false],
    ['note', 'a<b', false],
    ['sort', 'etazh-desc', true],
    ['sort', 'plan', false], // P1
    ['prog', 'it', false], // P1 (D50)
  ])('%s=%s → %s', (k, v, ok) => {
    expect(parse(`${k}=${encodeURIComponent(v)}`)).toEqual(ok ? { [k]: v } : {});
  });
  it('ids — не больше 20', () => {
    const ids = Array.from({ length: 21 }, (_, i) => `tz/k1-${i + 1}`).join(',');
    expect(parse(`ids=${ids}`)).toEqual({});
  });
});

describe('query: normalize()', () => {
  it('порядок QUERY_KEYS, списки без дублей, числа по возрастанию', () => {
    expect(normalize({ rooms: '3,1,1', zhk: 'tz,oy' })).toBe('zhk=oy,tz&rooms=1,3');
    expect(normalize({ etazh: 'not-first,2-5' })).toBe('etazh=2-5,not-first');
    expect(normalize({ ready: '2028,built,2027' })).toBe('ready=2027,2028,built');
  });
  it('выбрасывает умолчания, сортировку страницы и пресет посадочной', () => {
    expect(normalize({ kind: 'flat', mode: 'tile', cell: 'price', rooms: '2' })).toBe('rooms=2');
    expect(normalize({ sort: 'price-asc' }, { sort: 'price-asc' })).toBe('');
    expect(normalize({ zhk: 'tz', rooms: '2', price: '-20' }, { preset: { zhk: 'tz', rooms: '2' } })).toBe('price=-20');
  });
  it('идемпотентна', () => {
    for (const q of [{ rooms: '2,1', zhk: 'tz', ids: 'tz/k4-118,sg/t3-2' }, { price: '15.5-30', view: 'far,water' }, {}]) {
      const once = normalize(q);
      expect(normalize(parse(once))).toBe(once);
    }
  });
  it('невалидное значение после нормализации — отброшено', () => {
    expect(normalize({ rooms: '9', zhk: 'tz' })).toBe('zhk=tz');
  });
});

describe('query: hash и регулярка L0', () => {
  it('генплан #k2-e7', () => {
    expect(HASH.genplan.exec('k2-e7')?.slice(1)).toEqual(['2', '7']);
    expect(HASH.genplan.test('k2')).toBe(true);
    expect(HASH.genplan.test('k')).toBe(false);
  });
  it('QUERY_RE ловит фильтры, но не рекламные метки', () => {
    expect(QUERY_RE.test('?zhk=tz&rooms=2')).toBe(true);
    expect(QUERY_RE.test('?utm_source=ya')).toBe(false);
    expect(QUERY_RE.test('?utm_source=ya&rooms=2')).toBe(true);
  });
});
