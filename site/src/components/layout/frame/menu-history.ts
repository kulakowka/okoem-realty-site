// M16 (40 §40.5, ревью r1 functional P1-2): #menu < 37.5em пишет запись истории, «назад» закрывает меню, а не уводит со
// страницы — как #filters, #quiz, #plan-viewer; #lead и #napisat — у convert (forms/frame.ts, тот же признак
// `history.state.sheet`). Запись меню — {sheet: 'menu'}: «назад» с записи шторки над меню (#lead из CTA меню) возвращает на
// запись меню — меню остаётся. Закрытие ✕, Esc, фоном — свой back(), только если мы ещё на записи меню.
export function initMenuHistory() {
  const narrow = matchMedia('(width < 37.5em)');
  const mine = () => (history.state as { sheet?: string } | null)?.sheet === 'menu';
  const menu = () => document.getElementById('menu') as HTMLDialogElement | null;
  let pushed = false;
  let own = false;
  const opened = () => {
    if (pushed || !menu()?.open || !narrow.matches) return;
    pushed = true;
    history.pushState({ ...(history.state as object), sheet: 'menu' }, '', location.href);
  };
  // toggle у <dialog> — не везде (WebKit до 26): страховка — кадр после клика
  document.addEventListener('toggle', opened, true);
  document.addEventListener('click', () => requestAnimationFrame(opened));
  document.addEventListener(
    'close',
    (e) => {
      if ((e.target as Element).id !== 'menu' || !pushed) return;
      pushed = false;
      if (mine()) {
        own = true;
        history.back();
      }
    },
    true,
  );
  addEventListener('popstate', () => {
    if (own) return void (own = false);
    if (pushed && !mine()) {
      pushed = false;
      menu()?.close();
    }
  });
}
