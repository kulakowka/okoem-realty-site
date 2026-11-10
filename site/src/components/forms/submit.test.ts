// Транспорт заявки (80 §80.6.1, §80.18: «endpoint проверен мок-сервером — 200, 422, 500, таймаут»): fetch-мок, повтор
// при сбое сети — тот же код, stub — 0 запросов и событие lead:stub, mailto — в теме только код.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Submission } from '~/lib/lead';
import { submitLead } from './submit';

// транспорт прода: в демо (DEMO = true) endpoint и mailto вырезаны — здесь проверяется прод-ветка
vi.mock('./demo', () => ({ DEMO: false }));

const URL_ = 'https://forms.example.test/lead';
const p = { kind: 'lead', v: 1, form: 'callback', code: 'K4F2Q7', phone: '+74950000000' } as unknown as Submission;
const res = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status });

describe('submitLead · endpoint', () => {
  let fetch: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const send = () => submitLead(p, { provider: 'endpoint', endpoint: URL_ });

  it('200 → ok; POST JSON без cookie, keepalive, с таймаутом', async () => {
    fetch.mockResolvedValue(res(200));
    await expect(send()).resolves.toEqual({ ok: true, code: 'K4F2Q7', via: 'endpoint' });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe(URL_);
    expect(init).toMatchObject({ method: 'POST', credentials: 'omit', keepalive: true, headers: { 'content-type': 'application/json' } });
    expect(JSON.parse(init.body)).toEqual(p);
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
  it('422 → validation с errors[] сервера, без повтора', async () => {
    fetch.mockResolvedValue(res(422, { errors: ['phone'] }));
    await expect(send()).resolves.toEqual({ ok: false, error: 'validation', errors: ['phone'] });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('500 → server, без повтора (повтор — кнопкой, тем же кодом)', async () => {
    fetch.mockResolvedValue(res(500));
    await expect(send()).resolves.toEqual({ ok: false, error: 'server' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('таймаут или сбой сети → один повтор через 1,5 с с тем же телом и кодом', async () => {
    fetch.mockRejectedValueOnce(new DOMException('The operation timed out.', 'TimeoutError')).mockResolvedValueOnce(res(200));
    const r = send();
    await vi.advanceTimersByTimeAsync(1499);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(r).resolves.toMatchObject({ ok: true, code: 'K4F2Q7' });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1]![1].body).toBe(fetch.mock.calls[0]![1].body);
  });
  it('два сбоя подряд → network', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'));
    const r = send();
    await vi.advanceTimersByTimeAsync(1500);
    await expect(r).resolves.toEqual({ ok: false, error: 'network' });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('[Повторить] после ошибки — тот же code в теле', async () => {
    fetch.mockResolvedValueOnce(res(500)).mockResolvedValueOnce(res(200));
    await send();
    await send();
    expect(fetch.mock.calls.map(([, i]) => JSON.parse(i.body).code)).toEqual(['K4F2Q7', 'K4F2Q7']);
  });
  it('не https — не уходит в сеть (stub)', async () => {
    vi.stubGlobal('document', new EventTarget());
    const r = submitLead(p, { provider: 'endpoint', endpoint: 'http://forms.example.test/lead' });
    await vi.advanceTimersByTimeAsync(400);
    await expect(r).resolves.toMatchObject({ via: 'stub' });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('submitLead · stub и mailto', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  it('stub: 400 мс, 0 запросов, lead:stub {code, payload}', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn();
    const doc = new EventTarget();
    const seen: unknown[] = [];
    doc.addEventListener('lead:stub', (e) => seen.push((e as CustomEvent).detail));
    vi.stubGlobal('fetch', fetch);
    vi.stubGlobal('document', doc);
    const r = submitLead(p);
    await vi.advanceTimersByTimeAsync(399);
    expect(seen).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    await expect(r).resolves.toEqual({ ok: true, code: 'K4F2Q7', via: 'stub' });
    expect(seen).toEqual([{ code: 'K4F2Q7', payload: p }]);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('mailto: в теме только код, без ПДн', async () => {
    const loc = { href: '' };
    vi.stubGlobal('location', loc);
    await expect(submitLead(p, { provider: 'mailto', mailto: 'sales@example.test' })).resolves.toMatchObject({ via: 'mailto' });
    expect(decodeURIComponent(loc.href)).toBe('mailto:sales@example.test?subject=Заявка с сайта K4F2Q7');
    expect(loc.href).not.toContain('74950000000');
  });
});

describe('submitLead · демо (DEMO = true)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.doUnmock('./demo');
    vi.resetModules();
  });
  it('endpoint и mailto вырезаны: любой провайдер — stub, 0 запросов', async () => {
    vi.resetModules();
    vi.doMock('./demo', () => ({ DEMO: true }));
    const { submitLead: demo } = await import('./submit');
    vi.useFakeTimers();
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    vi.stubGlobal('document', new EventTarget());
    const loc = { href: '' };
    vi.stubGlobal('location', loc);
    const a = demo(p, { provider: 'endpoint', endpoint: URL_ });
    const b = demo(p, { provider: 'mailto', mailto: 'sales@example.test' });
    await vi.advanceTimersByTimeAsync(400);
    await expect(a).resolves.toMatchObject({ via: 'stub' });
    await expect(b).resolves.toMatchObject({ via: 'stub' });
    expect(fetch).not.toHaveBeenCalled();
    expect(loc.href).toBe('');
  });
});
