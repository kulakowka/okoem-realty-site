// Мессенджеры с кодом (80 §80.9, 70 §70.10.5): MAX `?start={code}` (≤ 128 символов), ВКонтакте `?ref={code}`. Код —
// `msg:code` (session) — код последней заявки вкладки: его пишет lead-form на успехе (80 §80.12). Только прод: в демо
// ссылок с data-msg нет (D84). Чанк без зависимостей (ревью r2 perf P2-1: не в L2 frame) — frame грузит его в idle,
// если код в вкладке есть, а send.ts — сразу после успеха: адреса ссылок страницы (и шаблонов — #napisat, успех)
// переписываются заранее, клик по ним — обычный переход (window.open из асинхронного кода Safari блокирует).

/** Адрес мессенджера с кодом: прежние параметры сохраняются, старый код заменяется */
export function msgHref(href: string, channel: string, code: string): string {
  const u = new URL(href);
  u.searchParams.set(channel === 'vk' ? 'ref' : 'start', code.slice(0, 128));
  return u.href;
}

/** Код обращения во все a[data-msg] — в документе и в содержимом <template> */
export function codeLinks(code: string, root: ParentNode = document): void {
  for (const a of root.querySelectorAll<HTMLAnchorElement>('a[data-msg]'))
    a.setAttribute('href', msgHref(a.getAttribute('href')!, a.dataset.msg!, code));
  for (const t of root.querySelectorAll('template')) codeLinks(code, t.content);
}
