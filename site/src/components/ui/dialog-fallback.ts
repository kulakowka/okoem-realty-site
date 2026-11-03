// Фолбэк Invoker Commands и closedby (§3 п. 12, 60 §60.8.1; порт menu-fallback «Сажени»), ≤ 0,5 КБ:
// грузится L1 только без нативной поддержки. Делегированный click → showModal()/close(); клик по фону — close().
if (!('command' in HTMLButtonElement.prototype)) {
  document.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest?.<HTMLButtonElement>('button[commandfor]');
    const d = document.getElementById(btn?.getAttribute('commandfor') ?? '');
    if (!btn || !(d instanceof HTMLDialogElement)) return;
    const cmd = btn.getAttribute('command');
    if (cmd === 'show-modal' && !d.open) d.showModal();
    else if ((cmd === 'close' || cmd === 'request-close') && d.open) d.close();
  });
}
if (!('closedBy' in HTMLDialogElement.prototype)) {
  document.addEventListener('click', (e) => {
    const d = e.target;
    if (!(d instanceof HTMLDialogElement) || !d.open || d.getAttribute('closedby') !== 'any') return;
    const r = d.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
  });
}

export {};
