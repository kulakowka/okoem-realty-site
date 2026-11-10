// Транспорт заявки (80 §80.6.1, 60 §60.12): провайдер — PUBLIC_FORM_PROVIDER, его и адрес SSR кладёт в форму
// (скрытое поле `lead`, action) — остров не тянет astro:env (общий чанк env сделал бы чанки frame зависимыми).
// `stub` (демо, умолчание) — 0 запросов, пауза 400 мс (меньше окна hadRecentInput — CLS 0, D86 п. 4), событие
// `lead:stub` {code, payload} на document для e2e; в консоль и хранилища — ничего. `endpoint` — POST JSON
// (credentials omit, keepalive, таймаут 10 с, при сбое сети один повтор через 1,5 с): 2xx → ok, 422 → validation,
// иное → server. `mailto` — аварийный: в теме только код.
// Демо — только stub (D86 п. 4; LeadFormBody сверяет на сборке): `endpoint`, `mailto` и повтор за константой DEMO —
// в демо их нет в чанке send (ревью r2 perf P0-1: −0,3 КБ br).
import type { Submission } from '~/lib/lead';
import { DEMO } from './demo';

export type Provider = 'stub' | 'endpoint' | 'mailto';
export interface Transport {
  provider: Provider;
  /** https-адрес эндпоинта (action формы) */
  endpoint?: string;
  /** Почта отдела продаж для mailto */
  mailto?: string;
}

export type SubmitResult =
  | { ok: true; code: string; via: 'stub' | 'endpoint' | 'mailto' }
  | { ok: false; error: 'validation' | 'network' | 'server'; errors?: string[] };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function post(url: string, p: Submission, retry = true): Promise<SubmitResult> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(p),
      credentials: 'omit',
      keepalive: true,
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return { ok: true, code: p.code, via: 'endpoint' };
    if (res.status === 422) {
      const body = (await res.json().catch(() => ({}))) as { errors?: string[] };
      return { ok: false, error: 'validation', errors: body.errors };
    }
    return { ok: false, error: 'server' };
  } catch {
    if (!retry) return { ok: false, error: 'network' };
    await sleep(1500);
    return post(url, p, false);
  }
}

export async function submitLead(p: Submission, t: Transport = { provider: 'stub' }): Promise<SubmitResult> {
  if (!DEMO && t.provider === 'endpoint' && t.endpoint?.startsWith('https://')) return post(t.endpoint, p);
  if (!DEMO && t.provider === 'mailto' && t.mailto) {
    location.href = `mailto:${t.mailto}?subject=${encodeURIComponent(`Заявка с сайта ${p.code}`)}`;
    return { ok: true, code: p.code, via: 'mailto' };
  }
  await sleep(400);
  document.dispatchEvent(new CustomEvent('lead:stub', { detail: { code: p.code, payload: p } }));
  return { ok: true, code: p.code, via: 'stub' };
}
