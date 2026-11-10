// Согласие на cookie (D42, 70 §70.11, 60 §60.13): consent.v1 = {v, analytics, ts}, v — версия cookie-документа
// `cookies@{version}`; новая редакция или 12 мес. — спросить снова. Решение → событие `consent` {analytics}; Метрику по
// нему грузит convert (lib/metrika.ts). Отказ после согласия — удалить _ym* и перезагрузить.
export const KEY = 'consent.v1';
export const TTL = 31_536e6; // 12 мес., мс — то же число в L0

export interface Consent {
  v: string;
  analytics: boolean;
  ts: string; // ISO
}

/** Действующее согласие текущей редакции или null */
export function readConsent(version: string, now = Date.now()): Consent | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Consent | null;
    return c && c.v === version && now - Date.parse(c.ts) < TTL ? c : null;
  } catch {
    return null;
  }
}

/** Было ли согласие на аналитику в любой редакции и в любой срок: тогда Метрика могла поставить _ym* */
export function hadAnalytics(): boolean {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? 'null') as Consent | null)?.analytics === true;
  } catch {
    return false;
  }
}

/**
 * Решение с баннера: прошлое согласие читается до записи нового (повторный выбор в той же сессии — через
 * «Настройки cookie»). true — отказ после согласия: нужен revokeAnalytics()
 */
export function commitConsent(version: string, analytics: boolean, now = Date.now()): boolean {
  const had = hadAnalytics();
  saveConsent(version, analytics, now);
  return had && !analytics;
}

export function saveConsent(version: string, analytics: boolean, now = Date.now()): Consent {
  const c: Consent = { v: version, analytics, ts: new Date(now).toISOString() };
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {}
  return c;
}

/** Отказ после согласия: cookie Метрики _ym* удалить (домен сайта и родительский), страницу — перезагрузить */
export function revokeAnalytics() {
  const names = document.cookie
    .split(';')
    .map((c) => c.trim().split('=')[0] ?? '')
    .filter((n) => n.startsWith('_ym'));
  const host = location.hostname;
  for (const n of names)
    for (const d of ['', host, `.${host.split('.').slice(-2).join('.')}`])
      document.cookie = `${n}=; Max-Age=0; path=/${d ? `; domain=${d}` : ''}`;
  location.reload();
}
