// Яндекс Метрика по согласию (D42, 60 §60.13, 80 §80.14; порт metrika.ts «Сажени»), ≤ 1 КБ br. Только при
// PUBLIC_YM_ID: `demo` — пусто (frame её не грузит), `test` (audit-ym) — очередь ym.a без tag.js, цифры — prod.
// loadMetrika(ID) зовёт frame форм: после «Принять» (событие `consent` core) и в idle при html.consent-set и разрешённой
// аналитике (consent.v1; ревью r3 perf P2-1 — отказавшимся чанк не грузится); здесь решение сверяется ещё раз.
// init — первым в очереди, webvisor выключен;
// tag.js — по первому вводу или через 3 с, в idle; при prerender — после prerenderingchange.
// Цели и параметры — DOM-события `goal` {name, params} и `param` {name, value}: их шлют каркас (core frame/goal.ts),
// острова и goal()/param() ниже; до согласия их никто не слушает — no-op без сети. Модуль без импортов: frame грузит
// его import() без обёртки __vitePreload.
import type { GoalName, ParamName } from '~/data/goals';

type Ym = ((...a: unknown[]) => void) & { a?: unknown[][]; l?: number };
const w = window as unknown as { ym?: Ym };
let on = false;

/** Аналитика разрешена в сохранённом решении (consent.v1 {v, analytics, ts}; версию сверил L0 — html.consent-set) */
function analytics(): boolean {
  try {
    return !!(JSON.parse(localStorage.getItem('consent.v1') ?? '{}') as { analytics?: boolean }).analytics;
  } catch {
    return false;
  }
}

export function loadMetrika(ID: string, yes = analytics()): void {
  if (on || !ID || !yes) return;
  on = true;
  const ym = (w.ym ??= Object.assign((...a: unknown[]) => void (ym.a ??= []).push(a), {}) as Ym);
  ym.l = Date.now();
  ym(ID, 'init', { clickmap: true, trackLinks: true, accurateTrackBounce: true, webvisor: false });
  document.addEventListener('goal', (e) => {
    const d = (e as CustomEvent<{ name: string; params?: Record<string, unknown> }>).detail;
    if (d?.name) ym(ID, 'reachGoal', d.name, d.params);
  });
  document.addEventListener('param', (e) => {
    const d = (e as CustomEvent<{ name: string; value: unknown }>).detail;
    if (d?.name) ym(ID, 'params', { [d.name]: d.value });
  });
  if (ID === 'test') return; // audit-ym: очередь без tag.js и без сети (D42)
  const inject = () => {
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://mc.yandex.ru/metrika/tag.js?id=${ID}`;
    document.head.append(s);
  };
  const evs = ['pointerdown', 'keydown', 'scroll'] as const;
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    evs.forEach((e) => removeEventListener(e, go));
    if ('requestIdleCallback' in window) requestIdleCallback(inject, { timeout: 2000 });
    else setTimeout(inject, 300);
  };
  const arm = () => {
    setTimeout(go, 3000);
    evs.forEach((e) => addEventListener(e, go, { once: true, passive: true }));
  };
  if ((document as Document & { prerendering?: boolean }).prerendering)
    document.addEventListener('prerenderingchange', arm, { once: true });
  else arm();
}

/** Цель (goals.ts) событием `goal` */
export function goal(name: GoalName, params?: Record<string, unknown>): void {
  document.dispatchEvent(new CustomEvent('goal', { detail: { name, params } }));
}

/** Параметр визита (80 §80.14) событием `param` */
export function param(name: ParamName, value: unknown): void {
  document.dispatchEvent(new CustomEvent('param', { detail: { name, value } }));
}
