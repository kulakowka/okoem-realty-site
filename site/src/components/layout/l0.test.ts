import { describe, expect, it } from 'vitest';
import { P, l0 } from './l0.ts';

/** Выполняет текст L0 на заглушке document/location; «сейчас» — UTC-момент, L0 сдвигает его в МСК */
function run(code: string, o: { start?: string; end?: string; search?: string; path?: string; now: string }) {
  const classes = new Set<string>();
  const html = { classList: { add: (c: string) => classes.add(c) }, dataset: { start: o.start, end: o.end } };
  const document = { documentElement: html, head: { append: () => {} }, createElement: () => ({}) };
  const location = { search: o.search ?? '', pathname: o.path ?? '/' };
  const RealDate = Date;
  const T = new RealDate(o.now).getTime();
  class FakeDate extends RealDate {
    constructor(v?: number) {
      super(v ?? T);
    }
    static override now = () => T;
  }
  new Function('document', 'location', 'Date', 'localStorage', 'addEventListener', code)(document, location, FakeDate, undefined, () => {});
  return classes;
}

describe('L0: предохранитель дат (D83)', () => {
  const code = l0();
  it('start ≤ сегодня (МСК) → started-, end < сегодня → ended-; в день end акция идёт', () => {
    const c = run(code, { start: '2026-11-14', end: '2026-12-15', now: '2026-11-13T21:00:00Z' }); // 14.11 00:00 МСК
    expect(c.has('js')).toBe(true);
    expect(c.has('started-20261114')).toBe(true);
    expect(run(code, { start: '2026-11-14', now: '2026-11-13T20:59:00Z' }).has('started-20261114')).toBe(false);
    expect(run(code, { end: '2026-12-15', now: '2026-12-15T12:00:00Z' }).has('ended-20261215')).toBe(false);
    expect(run(code, { end: '2026-12-15', now: '2026-12-15T21:00:00Z' }).has('ended-20261215')).toBe(true);
  });
  it('html.q — только с фильтром в query на выборщике и шахматке', () => {
    expect(run(code, { search: '?zhk=tz&rooms=2', path: '/kvartiry/', now: '2026-11-01T00:00:00Z' }).has('q')).toBe(true);
    expect(run(code, { search: '?utm_source=ya', path: '/kvartiry/', now: '2026-11-01T00:00:00Z' }).has('q')).toBe(false);
    expect(run(code, { search: '?rooms=2', path: '/o-kompanii/', now: '2026-11-01T00:00:00Z' }).has('q')).toBe(false);
  });
  it('P покрывает T04, T05, T09, T09k, T15, T16, /taunhausy/ и не задевает лот', () => {
    for (const p of [
      '/zhk/tihiy-zaton/kvartiry/',
      '/zhk/tihiy-zaton/kvartiry/studii/',
      '/zhk/tihiy-zaton/shahmatka/k4/',
      '/kvartiry/',
      '/kvartiry/gotovye/',
      '/taunhausy/',
    ])
      expect(P.test(p), p).toBe(true);
    for (const p of ['/zhk/tihiy-zaton/kvartira/k4-118/', '/zhk/tihiy-zaton/', '/']) expect(P.test(p), p).toBe(false);
  });
  it('один текст на все страницы и consent-set только при версии cookie', () => {
    expect(l0()).toBe(l0());
    expect(l0()).not.toContain('consent');
    expect(l0({ consentVersion: 'cookies@1' })).toContain("'consent-set'");
  });
});
