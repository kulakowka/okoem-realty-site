import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KEY, TTL, commitConsent, hadAnalytics, readConsent, revokeAnalytics } from './consent';

/** localStorage и document.cookie в памяти: окружение vitest — node */
function stubBrowser(host = 'demo.okoem.example') {
  const store = new Map<string, string>();
  const jar = new Map<string, string>();
  const reload = vi.fn();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  vi.stubGlobal('location', { hostname: host, reload });
  vi.stubGlobal('document', {
    get cookie() {
      return [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    },
    set cookie(s: string) {
      const [pair = '', ...attrs] = s.split(';');
      const [k = '', v = ''] = pair.split('=');
      if (attrs.some((a) => /max-age=0/i.test(a))) jar.delete(k.trim());
      else jar.set(k.trim(), v);
    },
  });
  return { store, jar, reload };
}

describe('consent (70 §70.11)', () => {
  let b: ReturnType<typeof stubBrowser>;
  beforeEach(() => (b = stubBrowser()));
  afterEach(() => vi.unstubAllGlobals());

  it('«Принять» → «Настройки cookie» → «Отклонить» в той же сессии — отказ после согласия', () => {
    expect(commitConsent('cookies@1', true)).toBe(false);
    expect(readConsent('cookies@1')?.analytics).toBe(true);
    expect(commitConsent('cookies@1', false)).toBe(true);
    expect(readConsent('cookies@1')?.analytics).toBe(false);
    expect(commitConsent('cookies@1', false)).toBe(false); // повторный отказ — без перезагрузки
  });

  it('отказ без прошлого согласия — Метрику не трогаем', () => {
    expect(commitConsent('cookies@1', false)).toBe(false);
  });

  it('согласие прошлой редакции или старше 12 мес. — тоже повод удалить _ym*', () => {
    const old = Date.now() - TTL - 1;
    b.store.set(KEY, JSON.stringify({ v: 'cookies@0', analytics: true, ts: new Date(old).toISOString() }));
    expect(readConsent('cookies@1')).toBeNull();
    expect(hadAnalytics()).toBe(true);
    expect(commitConsent('cookies@1', false)).toBe(true);
  });

  it('битое хранилище — нет согласия', () => {
    b.store.set(KEY, '{');
    expect(hadAnalytics()).toBe(false);
    expect(readConsent('cookies@1')).toBeNull();
  });

  it('revokeAnalytics() удаляет только _ym* и перезагружает страницу', () => {
    document.cookie = '_ym_uid=1; path=/';
    document.cookie = '_ym_d=1; path=/';
    document.cookie = 'other=1; path=/';
    revokeAnalytics();
    expect(document.cookie).toBe('other=1');
    expect(b.reload).toHaveBeenCalledOnce();
  });
});
