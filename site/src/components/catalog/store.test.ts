// Списки ♡ ⇄ (80 §80.12, 20 §20.21): формат {v:1, items}, предел, новые — первыми, массив id заглушки core,
// нет хранилища — память вкладки и data-store="0", store:change.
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
const bus = new EventTarget();

beforeEach(() => {
  vi.resetModules();
  ls = new MemStorage();
  events = [];
  vi.stubGlobal('localStorage', ls);
  vi.stubGlobal('document', { documentElement: { dataset: {} as Record<string, string> } });
  vi.stubGlobal('addEventListener', bus.addEventListener.bind(bus));
  vi.stubGlobal('removeEventListener', bus.removeEventListener.bind(bus));
  vi.stubGlobal('dispatchEvent', (e: Event) => {
    events.push((e as CustomEvent<{ key: string }>).detail.key);
    return bus.dispatchEvent(e);
  });
});
afterEach(() => vi.unstubAllGlobals());

const load = () => import('./store.ts');

describe('parse', () => {
  it('v1, массив id заглушки core (новые — первыми), мусор', async () => {
    const { parse } = await load();
    expect(parse('{"v":1,"items":[{"id":"a","t":2},{"x":1},{"id":3}]}')).toEqual({ items: [{ id: 'a', t: 2 }], legacy: false });
    expect(parse('["a","b",3]')).toEqual({
      items: [
        { id: 'b', t: 0 },
        { id: 'a', t: 0 },
      ],
      legacy: true,
    });
    for (const bad of [null, '', '{', '{"v":2,"items":[]}', '{"v":1}', 'null', '5'])
      expect(parse(bad)).toEqual({ items: [], legacy: false });
  });
});

describe('fav / cmp', () => {
  it('добавление, повтор, предел, снятие; запись {v:1}', async () => {
    const { cmp, CMP_MAX } = await load();
    for (let k = 1; k <= CMP_MAX; k++) expect(cmp.add({ id: `tz-k1-${k}`, t: k })).toBe('added');
    expect(cmp.add({ id: 'tz-k1-1', t: 9 })).toBe('exists');
    expect(cmp.add({ id: 'tz-k1-9', t: 9 })).toBe('full');
    expect(cmp.all().map((x) => x.id)).toEqual(['tz-k1-4', 'tz-k1-3', 'tz-k1-2', 'tz-k1-1']);
    expect(cmp.toggle({ id: 'tz-k1-2', t: 0 })).toBe(false);
    expect(cmp.count()).toBe(3);
    expect(JSON.parse(ls.getItem('cmp.v1') ?? '')).toMatchObject({
      v: 1,
      items: [{ id: 'tz-k1-4' }, { id: 'tz-k1-3' }, { id: 'tz-k1-1' }],
    });
    expect(events.every((k) => k === 'cmp.v1')).toBe(true);
  });
  it('массив id заглушки core пишется тем же видом — отметки выдачи не теряются', async () => {
    ls.setItem('fav.v1', '["oy-k1-26","tz-k4-118"]');
    const { fav } = await load();
    expect(fav.has('oy-k1-26')).toBe(true);
    fav.remove('oy-k1-26');
    expect(ls.getItem('fav.v1')).toBe('["tz-k4-118"]');
    fav.add({ id: 'sg-t2-5', t: 1, p: 1 });
    expect(ls.getItem('fav.v1')).toBe('["tz-k4-118","sg-t2-5"]');
  });
  it('нет записи — память вкладки и data-store="0"', async () => {
    ls.broken = true;
    const { fav, storeOk } = await load();
    expect(storeOk()).toBe(true);
    fav.add({ id: 'tz-k4-118', t: 1 });
    expect(fav.all()).toEqual([{ id: 'tz-k4-118', t: 1 }]);
    expect((document.documentElement as unknown as { dataset: Record<string, string> }).dataset.store).toBe('0');
    expect(storeOk()).toBe(false);
  });
  it('onStore: своя вкладка — store:change, чужая — storage; отписка', async () => {
    const { fav, onStore } = await load();
    const cb = vi.fn();
    const off = onStore('fav.v1', cb);
    fav.add({ id: 'a', t: 1 });
    bus.dispatchEvent(Object.assign(new Event('storage'), { key: 'fav.v1' }));
    bus.dispatchEvent(Object.assign(new Event('storage'), { key: 'cmp.v1' }));
    expect(cb).toHaveBeenCalledTimes(2);
    off();
    fav.add({ id: 'b', t: 1 });
    expect(cb).toHaveBeenCalledTimes(2);
  });
});

describe('favSnapshot', () => {
  it('цена из [data-price], планировка из src плана (без зеркала -m)', async () => {
    const { favSnapshot } = await load();
    const card = (price: string, src: string) =>
      ({
        querySelector: (sel: string) =>
          sel === '[data-price]' ? { textContent: price } : { getAttribute: (a: string) => (a === 'src' ? src : null) },
      }) as unknown as Element;
    expect(favSnapshot(card('24 512 000 ₽', '/plans/tz-2e-64m-m.svg'), 'tz-k4-118', 7)).toEqual({
      id: 'tz-k4-118',
      t: 7,
      p: 24_512_000,
      fp: 'tz-2e-64m',
    });
    expect(favSnapshot(card('', ''), 'x', 1)).toEqual({ id: 'x', t: 1 });
  });
  it('генплан, локация и чужой ЖК — без fp (ссылка проданной не ведёт на 404)', async () => {
    const { favSnapshot } = await load();
    const card = (src: string) =>
      ({
        querySelector: (sel: string) =>
          sel === '[data-price]' ? { textContent: '1 ₽' } : { getAttribute: (a: string) => (a === 'src' ? src : null) },
      }) as unknown as Element;
    for (const src of ['/plans/genplan-tz-k1.svg', '/plans/lokaciya-tz.svg', '/plans/sg-2e-64m.svg'])
      expect(favSnapshot(card(src), 'tz-k4-118', 1)).toEqual({ id: 'tz-k4-118', t: 1, p: 1 });
  });
});
