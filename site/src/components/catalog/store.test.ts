// Списки ♡ ⇄ T29 — тот же формат и поведение, что lib/storage.ts (convert) и frame core: `{v:1, items}`, новые первыми,
// предел, сбой записи — память вкладки и data-store="0", store:change. Перекрёстно: пишет один — читает другой.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class MemStorage {
  m = new Map<string, string>();
  broken = false;
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    if (this.broken) throw new DOMException('quota', 'QuotaExceededError');
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}

let ls: MemStorage;
let events: string[];
let dataset: Record<string, string>;
const bus = new EventTarget();

beforeEach(() => {
  vi.resetModules();
  ls = new MemStorage();
  events = [];
  dataset = {};
  vi.stubGlobal('localStorage', ls);
  vi.stubGlobal('sessionStorage', new MemStorage());
  vi.stubGlobal('document', { documentElement: { dataset } });
  vi.stubGlobal('addEventListener', bus.addEventListener.bind(bus));
  vi.stubGlobal('removeEventListener', bus.removeEventListener.bind(bus));
  vi.stubGlobal('dispatchEvent', (e: Event) => {
    events.push((e as CustomEvent<{ key: string }>).detail.key);
    return bus.dispatchEvent(e);
  });
});
afterEach(() => vi.unstubAllGlobals());

const load = () => import('./store.ts');

describe('fav / cmp', () => {
  it('добавление, повтор, предел 4, снятие; запись {v:1}, новые первыми, store:change', async () => {
    const { cmp } = await load();
    for (let k = 1; k <= 4; k++) expect(cmp.add({ id: `tz-k1-${k}`, t: k })).toBe('added');
    expect(cmp.add({ id: 'tz-k1-1', t: 9 })).toBe('exists');
    expect(cmp.add({ id: 'tz-k1-5', t: 9 })).toBe('full');
    cmp.remove('tz-k1-2');
    expect(JSON.parse(ls.getItem('cmp.v1') ?? '')).toEqual({
      v: 1,
      items: [
        { id: 'tz-k1-4', t: 4 },
        { id: 'tz-k1-3', t: 3 },
        { id: 'tz-k1-1', t: 1 },
      ],
    });
    expect(events.every((k) => k === 'cmp.v1')).toBe(true);
  });
  it('битый JSON, чужая v и массив id — пусто (как lib/storage)', async () => {
    const { fav } = await load();
    for (const bad of ['{', '{"v":2,"items":[]}', '["a"]', 'null']) {
      ls.setItem('fav.v1', bad);
      expect(fav.all()).toEqual([]);
    }
  });
  it('сбой записи — память вкладки, data-store="0", storeOk() = false', async () => {
    const { fav, storeOk } = await load();
    expect(storeOk()).toBe(true);
    ls.broken = true;
    fav.add({ id: 'tz-k4-118', t: 1 });
    expect(fav.all().map((x) => x.id)).toEqual(['tz-k4-118']);
    expect(dataset.store).toBe('0');
    expect(storeOk()).toBe(false);
  });
  it('перекрёстно с lib/storage: формат один, пишет один — читает другой', async () => {
    const own = await load();
    const lib = await import('~/lib/storage');
    own.fav.add({ id: 'tz-k4-118', t: 2, p: 1, l: 'Кв. 118, корп. 4 · Тихий затон', fp: 'tz-2e-65m' });
    lib.fav.add({ id: 'oy-k1-26', t: 3 });
    expect(own.fav.all().map((x) => x.id)).toEqual(['oy-k1-26', 'tz-k4-118']);
    expect(lib.fav.all()).toEqual(own.fav.all());
    lib.cmp.add({ id: 'tz-k4-9', t: 1 });
    expect(own.cmp.has('tz-k4-9')).toBe(true);
  });
  it('onStore: своя вкладка (store:change) и другая (storage); отписка', async () => {
    const { onStore } = await load();
    const cb = vi.fn();
    const off = onStore('fav.v1', cb);
    bus.dispatchEvent(new CustomEvent('store:change', { detail: { key: 'fav.v1' } }));
    bus.dispatchEvent(new CustomEvent('store:change', { detail: { key: 'cmp.v1' } }));
    expect(cb).toHaveBeenCalledTimes(1);
    off();
    bus.dispatchEvent(new CustomEvent('store:change', { detail: { key: 'fav.v1' } }));
    expect(cb).toHaveBeenCalledTimes(1);
  });
});
