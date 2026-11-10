// Часть frame L2 зоны convert (§7.3 Ж, ≤ 0,8 КБ br, 80 §80.2.2–80.2.3, §80.9). Чанки — по намерению, не на старте и
// не на любой прокрутке (ревью r1 perf P1-1): open.ts (◇ #lead, ссылка #zayavka этой страницы) — на pointerover или
// focusin такой кнопки (касание: pointerover приходит раньше pointerdown) — к клику он обычно в кеше; не успел — #lead
// открывается сразу (отклик в кадре клика), а содержимое (класс lead-wait прячет слот) — когда чанк придёт; строки #napisat из
// <template> и чанк часов — так же на кнопке «Написать» (в кадре клика остаётся только showModal, P2-2). Submit до
// острова — ждём его → requestSubmit(); кнопки без JS — снимаем disabled; tel: — копия на десктопе (текст ссылки —
// чанк links.ts), почта и Telegram — click_messenger; «Сейчас на связи» — после кадра открытия; attr — idle, Метрика —
// после согласия; #podbor — квиз. [data-msg] (messenger_code и код заявки msg:code в адресе до перехода; ключ пишет
// lead-form на успехе — 80 §80.12, frame только читает) — только прод: в демо таких ссылок нет (D84), ветку вырезает
// константа DEMO.
// Остров lead-form грузит L1 по первому pointerdown/focusin в форме; при контакте или черновике вкладки (повторный
// визит) frame будит его в idle — строка префилла видна сразу (80 §80.3, 3.3.7), на первом визите старт не растёт.
// import() — только чанков без зависимостей и через функцию-«шлюз» (без `.then` в том же выражении): иначе Vite
// оставляет __vitePreload с __vite__mapDeps, а плагин core (no-preload-helper) его не снимает.
import { PUBLIC_YM_ID } from 'astro:env/client';
import { goal } from '../layout/frame/goal';
import { DEMO } from './demo';
import { msgHref } from './msg';

const open = () => import('./open');
const links = () => import('./links');
const hours = () => import('~/lib/hours');
const attr = () => import('~/lib/attr');
const metrika = () => import('~/lib/metrika');
const later = (f: () => void) => requestAnimationFrame(() => setTimeout(f)); // после кадра открытия (LoAF)

/** Строки #napisat из <template id="tpl-napisat"> на место шаблона (один раз; L1 может сделать это раньше) */
const fillWrite = () => {
  const t = document.getElementById('tpl-napisat') as HTMLTemplateElement | null;
  t?.replaceWith(t.content.cloneNode(true));
};
/** Кнопка, открывающая #napisat */
const W = '[commandfor="napisat"][command="show-modal"]';
/** Ссылка #zayavka на эту же страницу */
const zayavka = (t: Element) => {
  const a = t.closest?.<HTMLAnchorElement>('a[href*="#zayavka"]');
  return a?.pathname === location.pathname ? a : null;
};

/** Код обращения (80 §80.9, §80.12, прод): msg:code вкладки — код последней заявки (JSON lib/storage.ts); нет — '' */
function msgCode(): string {
  try {
    return (JSON.parse(sessionStorage.getItem('msg:code') ?? '""') as string) || '';
  } catch {
    return '';
  }
}

export function initForms(): void {
  /** Кнопка, открывшая #napisat: после #lead из «Перезвоните мне» фокус возвращается на неё (open.ts закрывает шторку) */
  let wby: HTMLElement | null = null;
  document.querySelectorAll<HTMLButtonElement>('[data-nojs-off]').forEach((b) => (b.disabled = false));
  if ((document.getElementById('napisat') as HTMLDialogElement | null)?.open) fillWrite(); // открыли до frame
  // #podbor при заходе или по ссылке на странице с квизом (80 §80.10.1): будим <quiz-flow> через L1 — он откроет #quiz
  const podbor = () => location.hash === '#podbor' && document.querySelector('quiz-flow')?.dispatchEvent(new FocusEvent('focusin'));
  podbor();
  addEventListener('hashchange', podbor);
  const intent = (e: Event) => {
    const t = e.target as Element;
    if (t.closest?.('[commandfor="lead"],a[href*="#zayavka"]')) void open();
    else if (t.closest?.(W)) {
      fillWrite();
      void hours();
    }
  };
  document.addEventListener('pointerover', intent, { capture: true, passive: true });
  document.addEventListener('focusin', intent, true);
  document.addEventListener(
    'click',
    (e) => {
      const t = e.target as Element;
      const b = t.closest?.<HTMLButtonElement>('[commandfor="lead"][command="show-modal"]');
      if (b) {
        e.preventDefault();
        e.stopPropagation();
        const d = document.getElementById('lead') as HTMLDialogElement;
        if (b.closest('#napisat')) d.addEventListener('close', () => wby?.focus(), { once: true });
        if (!d.open) {
          d.classList.add('lead-wait');
          d.showModal();
        }
        return void open().then(
          (m) => d.open && m.openLead(b),
          () => d.classList.remove('lead-wait'), // нет сети — «Перезвоним вам» с номером (SSR)
        );
      }
      const wb = t.closest?.<HTMLElement>(W);
      if (wb) {
        wby = wb;
        fillWrite(); // capture-фаза: до нативного command (обычно строки уже вставил pointerover)
        void hours().then((h) =>
          later(() => {
            const s = document.querySelector<HTMLElement>('.write__air')!;
            const hs = JSON.parse(s.dataset.json!);
            s.textContent = h.onAirText(Date.now(), hs);
            s.classList.toggle('write__air--on', h.inHours(Date.now(), hs));
          }),
        );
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
            () => void links().then((m) => m.copied(a)),
            () => (location.href = a.href),
          );
        }
      } else if (a.protocol === 'mailto:') goal('click_messenger', { channel: 'email', place });
      else if (!DEMO && a.dataset.msg) {
        goal('messenger_code', { channel: a.dataset.msg, place });
        const c = msgCode();
        if (c) a.href = msgHref(a.href, a.dataset.msg, c); // capture: до перехода
      } else if (a.hostname === 't.me') goal('click_messenger', { channel: 'telegram', place });
      else if (zayavka(a)) void open().then((m) => m.toZayavka(a));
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
      if (sessionStorage.getItem('form:contact') || sessionStorage.getItem('form:draft'))
        document.querySelector('lead-form')?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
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
