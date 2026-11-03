import { afterEach, describe, expect, it, vi } from 'vitest';
import { ATTR_KEYS, ATTR_TTL, attrForLead, captureAttr, mergeAttr, touchOf, type AttrState } from './attr';
import { AD_KEYS } from './query';
import { attrOf } from '../components/forms/payload';

const T = Date.parse('2026-11-03T12:00:00Z');
const SITE = 'https://okoem.example';

describe('touchOf: 10 каналов (80 §80.13)', () => {
  const cases: [string, string, Partial<ReturnType<typeof touchOf> & object> | null][] = [
    [`${SITE}/?utm_source=yandex&utm_medium=cpc&utm_campaign=tz`, '', { src: 'yandex', med: 'cpc', cmp: 'tz' }],
    [
      `${SITE}/zhk/?utm_source=vk&utm_medium=social&utm_content=a&utm_term=b&erid=2Vtzq`,
      '',
      { src: 'vk', cnt: 'a', trm: 'b', erid: '2Vtzq' },
    ],
    [`${SITE}/?yclid=123`, '', { src: 'yandex', med: 'cpc' }],
    [`${SITE}/`, 'https://yandex.ru/search/?text=x', { src: 'yandex.ru', med: 'organic', ref: 'yandex.ru' }],
    [`${SITE}/`, 'https://www.google.com/', { src: 'google.com', med: 'organic' }],
    [`${SITE}/`, 'https://ya.ru/', { med: 'organic' }],
    [`${SITE}/`, 'https://vk.com/wall', { src: 'vk.com', med: 'social' }],
    [`${SITE}/`, 'https://t.me/okoem', { med: 'social' }],
    [`${SITE}/`, 'https://cian.ru/x', { src: 'cian.ru', med: 'referral' }],
    [`${SITE}/kvartiry/`, '', { src: '(direct)', med: '(none)', landing: '/kvartiry/' }],
  ];
  it.each(cases)('%s ← %s', (href, ref, want) => {
    expect(touchOf(href, ref, T)).toMatchObject(want!);
  });
  it('переход внутри сайта — не касание; gclid и rb_clickid не читаем; ≤ 100 знаков', () => {
    expect(touchOf(`${SITE}/zhk/`, `${SITE}/`, T)).toBeNull();
    const c = touchOf(`${SITE}/?gclid=x&rb_clickid=y&utm_campaign=${'a'.repeat(300)}`, '', T)!;
    expect(JSON.stringify(c)).not.toMatch(/gclid|rb_clickid|"x"|"y"/);
    expect(c.cmp).toHaveLength(100);
  });
  it('читаемые ключи ⊂ AD_KEYS', () => {
    for (const k of [...Object.keys(ATTR_KEYS), 'yclid']) expect(AD_KEYS).toContain(k);
  });
});

describe('mergeAttr: first не перезаписывается, last — не прямой, TTL 90 дней', () => {
  const utm = touchOf(`${SITE}/?utm_source=a&utm_medium=b`, '', T)!;
  const direct = touchOf(`${SITE}/`, '', T + 1000)!;
  const ref = touchOf(`${SITE}/`, 'https://cian.ru/', T + 2000)!;
  it('первое касание и последующие', () => {
    const s1 = mergeAttr(null, utm, T)!;
    expect(s1).toEqual({ v: 1, first: utm });
    const s2 = mergeAttr(s1, direct, T + 1000)!;
    expect(s2).toBe(s1);
    const s3 = mergeAttr(s2, ref, T + 2000)!;
    expect(s3.first).toEqual(utm);
    expect(s3.last).toEqual(ref);
    expect(mergeAttr(s3, null, T + 3000)).toBe(s3);
  });
  it('TTL — от (last ?? first).ts', () => {
    const s: AttrState = { v: 1, first: utm, last: ref };
    expect(mergeAttr(s, null, T + ATTR_TTL)).toBe(s); // last на 2 с моложе
    expect(mergeAttr(s, null, T + 2000 + ATTR_TTL)).toBeNull();
    expect(mergeAttr(s, direct, T + 2000 + ATTR_TTL)).toEqual({ v: 1, first: direct });
  });
});

describe('captureAttr и attrForLead — через localStorage attr.v1', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('пишет касание и отдаёт его только для заявки', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    });
    vi.stubGlobal('location', { href: `${SITE}/zhk/?utm_source=dzen` });
    vi.stubGlobal('document', { referrer: '' });
    captureAttr(T);
    expect(JSON.parse(store.get('attr.v1')!)).toMatchObject({ v: 1, first: { src: 'dzen', landing: '/zhk/' } });
    expect(attrForLead(T)).toMatchObject({ first: { src: 'dzen' } });
    expect(attrForLead(T + ATTR_TTL + 1)).toEqual({});
  });
});

describe('payload.attrOf = attrForLead (одно правило TTL в острове и в attr.ts)', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('совпадает на свежем, просроченном, без last и битом состоянии', () => {
    const utm = touchOf(`${SITE}/?utm_source=a`, '', T)!;
    const ref = touchOf(`${SITE}/`, 'https://cian.ru/', T + 5000)!;
    const states: unknown[] = [{ v: 1, first: utm }, { v: 1, first: utm, last: ref }, { v: 2, first: utm }, null, { v: 1 }];
    for (const st of states)
      for (const now of [T + 1, T + ATTR_TTL - 1, T + ATTR_TTL + 4000, T + ATTR_TTL + 6000]) {
        vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(st) });
        expect(attrOf(st as never, now)).toEqual(attrForLead(now));
      }
  });
});
