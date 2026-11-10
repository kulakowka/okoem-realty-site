// Мессенджеры с кодом (80 §80.9, 70 §70.10.5): по клику по [data-msg] frame дописывает код обращения — MAX
// `?start={code}` (≤ 128 символов), ВКонтакте `?ref={code}`. Код — `msg:code` (session): его пишет lead-form на успехе
// заявки (80 §80.12, frame только читает); заявки не было — ссылка без кода. Только в проде: в демо ссылок с data-msg
// нет (D84), ветку frame вырезает DEMO (demo.ts). Адрес — абсолютный href ссылки.

/** Адрес мессенджера с кодом: прежние параметры сохраняются, старый код заменяется */
export function msgHref(href: string, channel: string, code: string): string {
  const u = new URL(href);
  u.searchParams.set(channel === 'vk' ? 'ref' : 'start', code.slice(0, 128));
  return u.href;
}
