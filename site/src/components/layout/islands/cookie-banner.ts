// <cookie-banner> (§7.3 Ж, core, idle, ≤ 0,85 КБ br; 60 §60.13). Кнопка → consent.v1 → событие `consent` →
// баннер прячется (fade 150 мс, слот — бару), --cookie-h = 0; фокус с его кнопки — на <main> (иначе уходит в <body>).
// «Настройки cookie» в футере открывают выбор снова; отказ после согласия (и в той же сессии) — revokeAnalytics().
import { commitConsent, revokeAnalytics } from '../consent';

const root = document.documentElement;
class CookieBanner extends HTMLElement {
  connectedCallback() {
    const v = this.getAttribute('version') ?? '';
    const set = (h: number) => root.style.setProperty('--cookie-h', `${h}px`);
    if (!root.classList.contains('consent-set')) set(this.offsetHeight);
    this.addEventListener('click', (e) => {
      const b = (e.target as Element).closest('button');
      if (!b) return;
      const analytics = b.value === '1';
      if (this.contains(document.activeElement)) document.getElementById('main')?.focus({ preventScroll: true });
      const revoke = commitConsent(v, analytics);
      root.classList.add('consent-set');
      set(0);
      document.dispatchEvent(new CustomEvent('consent', { detail: { analytics } }));
      if (revoke) revokeAnalytics();
    });
    document.addEventListener('click', (e) => {
      if (!(e.target as Element).closest?.('.ftr__cookie')) return;
      root.classList.remove('consent-set');
      set(this.offsetHeight);
      this.querySelector('button')?.focus();
    });
  }
}
customElements.define('cookie-banner', CookieBanner);
