import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CMP_MAX, FAV_MAX, QUIZ_TTL, STORAGE, cmp, fav, lsGet, lsSet, readQuiz, ssGet, ssSet } from './storage';

const mk = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    m,
  };
};

describe('storage (80 §80.12, 70 §70.10.6)', () => {
  let ls: ReturnType<typeof mk>;
  beforeEach(() => {
    ls = mk();
    vi.stubGlobal('localStorage', ls);
    vi.stubGlobal('sessionStorage', mk());
    vi.stubGlobal('document', { documentElement: { dataset: {} as Record<string, string> } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('пределы: избранное 50, сравнение 4; новые — первыми', () => {
    for (let i = 0; i < FAV_MAX; i++) expect(fav.add({ id: `l${i}`, t: i })).toBe('added');
    expect(fav.add({ id: 'x', t: 0 })).toBe('full');
    expect(fav.add({ id: 'l3', t: 0 })).toBe('exists');
    expect(fav.all()[0]!.id).toBe(`l${FAV_MAX - 1}`);
    for (let i = 0; i < CMP_MAX; i++) cmp.add({ id: `c${i}`, t: i });
    expect(cmp.count()).toBe(4);
    expect(cmp.toggle({ id: 'c9', t: 0 })).toBe(false); // полон
    expect(cmp.toggle({ id: 'c0', t: 0 })).toBe(false); // убран
    expect(cmp.toggle({ id: 'c9', t: 0 })).toBe(true);
    const saved = JSON.parse(ls.m.get('cmp.v1')!);
    expect(saved.v).toBe(1);
    expect(saved.items.map((x: { id: string }) => x.id)).toEqual(['c9', 'c3', 'c2', 'c1']);
  });
  it('битый JSON и чужая версия — пусто', () => {
    ls.m.set('fav.v1', '{oops');
    expect(fav.all()).toEqual([]);
    ls.m.set('fav.v1', JSON.stringify(['tz-k1-2']));
    expect(fav.count()).toBe(0);
    ls.m.set('fav.v1', JSON.stringify({ v: 2, items: [{ id: 'a' }] }));
    expect(fav.has('a')).toBe(false);
  });
  it('хранилище недоступно — память вкладки и <html data-store="0">', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceeded');
      },
      removeItem: () => {},
    });
    lsSet('quiz.v1', { a: 1 });
    expect(lsGet('quiz.v1', null)).toEqual({ a: 1 });
    expect(document.documentElement.dataset.store).toBe('0');
    lsSet('quiz.v1', null);
  });
  it('квиз — 30 дней; session-ключи', () => {
    const now = Date.now();
    lsSet('quiz.v1', { v: 1, ts: now - QUIZ_TTL + 1000, step: 2, answers: { who: 'family' }, done: false });
    expect(readQuiz(now)?.step).toBe(2);
    expect(readQuiz(now + 2000)).toBeNull();
    ssSet('form:contact', { name: 'Анна' });
    expect(ssGet('form:contact')).toEqual({ name: 'Анна' });
  });
  it('[storage-registry]: каждый ключ setItem и lsSet/ssSet в src — в STORAGE', () => {
    const src = fileURLToPath(new URL('..', import.meta.url));
    const walk = (d: string): string[] =>
      readdirSync(d, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(join(d, e.name)) : /\.(ts|astro)$/.test(e.name) && !/\.test\./.test(e.name) ? [join(d, e.name)] : [],
      );
    const keys = new Set(STORAGE.map((s) => s.key));
    const used = new Set<string>();
    for (const f of walk(src))
      for (const m of readFileSync(f, 'utf8').matchAll(/(?:setItem|lsSet|ssSet|ssDel|lsGet|ssGet)(?:<[^>]*>)?\(\s*['"]([^'"]+)['"]/g))
        used.add(m[1]!);
    expect([...used].filter((k) => !keys.has(k))).toEqual([]);
    expect(STORAGE.find((s) => s.key === 'attr.v1')?.necessary).toBe(false);
  });
});
