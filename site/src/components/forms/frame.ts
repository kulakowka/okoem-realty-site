// Часть frame L2 зоны convert (§7.3 Ж, ≤ 0,8 КБ br, 80 §80.2.2–80.2.3, §80.9): command у #lead и ссылки #zayavka →
// open.ts (по требованию; загрузка начинается уже на pointerdown по кнопке), submit до острова (ждём его → requestSubmit()), кнопки без JS снимаем
// с disabled, tel: (копия на десктопе) и почта — цели, #napisat — строки из <template> и «Сейчас на связи», attr (idle)
// и Метрика (согласие), #podbor — будим квиз.
// Остров lead-form грузит L1 (boot) по намерению; frame будит его тем же focusin, если в сессии есть контакт или
// черновик (префилл, 3.3.7). import() — только чанков без зависимостей и через функцию-«шлюз» (без `.then` в том же
// выражении): иначе Vite оставляет __vitePreload с __vite__mapDeps, а плагин core (no-preload-helper) его не снимает.
import { PUBLIC_YM_ID } from 'astro:env/client';
import { goal } from '../layout/frame/goal';
import { toast } from '../layout/frame/toast';

const open = () => import('./open');
const hours = () => import('~/lib/hours');
const attr = () => import('~/lib/attr');
const metrika = () => import('~/lib/metrika');

/** Строки #napisat из <template id="tpl-napisat"> на место шаблона (один раз; L1 может сделать это раньше) */
const fillWrite = () => {
  const t = document.getElementById('tpl-napisat') as HTMLTemplateElement | null;
  t?.replaceWith(t.content.cloneNode(true));
};

/** Открыть #lead с формой источника (value кнопки, умолчание — callback) */
export const openLead = (src?: HTMLElement) => void open().then((m) => m.openLead(src));

export function initForms(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-nojs-off]').forEach((b) => (b.disabled = false));
  if ((document.getElementById('napisat') as HTMLDialogElement | null)?.open) fillWrite(); // открыли до frame
  // #podbor при заходе или по ссылке на странице с квизом (80 §80.10.1): будим <quiz-flow> через L1 — он откроет #quiz
  const podbor = () => location.hash === '#podbor' && document.querySelector('quiz-flow')?.dispatchEvent(new FocusEvent('focusin'));
  podbor();
  addEventListener('hashchange', podbor);
  addEventListener('pointerdown', (e) => (e.target as Element).closest?.('[commandfor="lead"]') && void open(), {
    capture: true,
    passive: true,
  });
  document.addEventListener(
    'click',
    (e) => {
      const t = e.target as Element;
      const b = t.closest?.<HTMLButtonElement>('[commandfor="lead"][command="show-modal"]');
      if (b) {
        e.preventDefault();
        e.stopPropagation();
        return openLead(b);
      }
      if (t.closest?.('[commandfor="napisat"]')) {
        fillWrite(); // capture-фаза: до нативного command — шторка открывается уже со строками
        void hours().then((h) => {
          const s = document.querySelector<HTMLElement>('.write__air')!;
          const hs = JSON.parse(s.dataset.json!);
          s.textContent = h.onAirText(Date.now(), hs);
          s.classList.toggle('write__air--on', h.inHours(Date.now(), hs));
        });
      }
      const a = t.closest?.<HTMLAnchorElement>('a[href]');
      if (!a) return;
      const place = a.closest<HTMLElement>('[data-place]')?.dataset.place ?? 'page';
      if (a.protocol === 'tel:') {
        const copy = matchMedia('(hover: hover) and (pointer: fine)').matches && !!navigator.clipboard;
        goal('click_phone', { place, action: copy ? 'copy' : 'tel' });
        if (copy) {
          e.preventDefault();
          navigator.clipboard.writeText(a.href.slice(4)).then(
            () => toast('Номер скопирован'),
            () => (location.href = a.href),
          );
        }
      } else if (a.protocol === 'mailto:') goal('click_messenger', { channel: 'email', place });
      else if (a.hash === '#zayavka' && a.pathname === location.pathname) void open().then((m) => m.toZayavka(a));
    },
    true,
  );
  document.addEventListener(
    'submit',
    (e) => {
      const f = e.target as HTMLFormElement;
      if (customElements.get('lead-form') || !f.closest('lead-form')) return;
      e.preventDefault();
      f.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      void customElements.whenDefined('lead-form').then(() => f.requestSubmit());
    },
    true,
  );
  (window.requestIdleCallback ?? setTimeout)(() => {
    void attr().then((m) => m.captureAttr());
    try {
      const lf = document.querySelector('lead-form');
      if (lf && (sessionStorage.getItem('form:contact') || sessionStorage.getItem('form:draft')))
        lf.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    } catch {}
  });
  if (PUBLIC_YM_ID) {
    const load = () => void metrika().then((m) => m.loadMetrika(PUBLIC_YM_ID!));
    document.addEventListener('consent', (e) => (e as CustomEvent<{ analytics: boolean }>).detail.analytics && load());
    try {
      if (JSON.parse(localStorage.getItem('consent.v1') ?? '{}').analytics && document.documentElement.classList.contains('consent-set'))
        load();
    } catch {}
  }
}
