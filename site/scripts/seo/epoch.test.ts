import { describe, expect, it } from 'vitest';
import { ANCHOR, epochErrors, pathsAt, reanchorRedirects, sdachaRedirects, todayMsk } from './epoch.mjs';

describe('seo/epoch.lock (D7, §7.3 А7)', () => {
  it('эпоха — реальная ISO-дата не раньше ANCHOR и не в будущем', () => {
    expect(epochErrors(ANCHOR, '2026-11-03')).toEqual([]);
    expect(epochErrors('2026-11-03', '2026-11-03')).toEqual([]);
    expect(epochErrors('2026-11-04', '2026-11-03')[0]).toMatch(/в будущем/);
    expect(epochErrors('2026-10-31', '2026-11-03')[0]).toMatch(/раньше ANCHOR/);
    expect(epochErrors('2026-02-30', '2026-11-03')[0]).toMatch(/нет такой даты/);
    expect(epochErrors('03.11.2026')[0]).toMatch(/YYYY-MM-DD/);
  });
  it('сегодня — по Москве', () => {
    expect(todayMsk(Date.parse('2026-11-03T21:30:00Z'))).toBe('2026-11-04');
    expect(todayMsk(Date.parse('2026-11-03T20:30:00Z'))).toBe('2026-11-03');
  });
  it('re-anchor: 301 только для исчезнувших sdacha-* на /kvartiry/', () => {
    const before = new Map([
      ['/kvartiry/sdacha-2027/', 'T16'],
      ['/kvartiry/sdacha-2028/', 'T16'],
      ['/kvartiry/gotovye/', 'T16'],
      ['/zhk/tihiy-zaton/', 'T03'],
    ]);
    const after = new Map([['/kvartiry/sdacha-2028/', 'T16']]);
    expect(sdachaRedirects(before, after, '2027-03-01')).toEqual([
      { from: '/kvartiry/sdacha-2027/', to: '/kvartiry/', since: '2027-03-01', why: 're-anchor' },
    ]);
  });
});

// Сквозная проверка на данных (отдельные процессы published(), ≈ 2–4 с каждый)
describe('re-anchor на данных: 2026-11-01 → 2027-11-01', () => {
  it('published() снимает посадочную без лотов на asOf (гейт landing, 50 §50.3)', () => {
    const at = pathsAt('2027-11-01');
    expect(at.has('/kvartiry/sdacha-2027/')).toBe(false);
    expect(at.get('/kvartiry/studii/')).toBe('T16');
    expect(pathsAt(ANCHOR).get('/kvartiry/sdacha-2027/')).toBe('T16');
  }, 60_000);
  it('301 /kvartiry/sdacha-2027/ → /kvartiry/ (50 §50.5); sdacha-2028 — новая, без 301', () => {
    expect(reanchorRedirects(ANCHOR, '2027-11-01')).toEqual([
      { from: '/kvartiry/sdacha-2027/', to: '/kvartiry/', since: '2027-11-01', why: 're-anchor' },
    ]);
    expect(pathsAt('2027-11-01', { fresh: true }).get('/kvartiry/sdacha-2028/')).toBe('T16');
  }, 60_000);
});
