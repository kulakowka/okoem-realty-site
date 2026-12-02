// Часть frame L2 зоны convert (§7.3 Ж, ≤ 0,8 КБ br, D107; 80 §80.2.2–80.2.3, §80.9). Чанки — по намерению, не на старте
// и не на любой прокрутке (ревью r1 perf P1-1): open.ts (◇ #lead, ссылка #zayavka этой страницы) — на pointerover или
// focusin такой кнопки (касание: pointerover приходит раньше pointerdown) — к клику он обычно в кеше; не успел — #lead
// открывается сразу (отклик в кадре клика) со скелетом формы (класс lead-wait), содержимое — когда чанк придёт; строки
// #napisat из <template> и чанк часов — так же на кнопке «Написать» (в кадре клика остаётся только showModal), «Сейчас
// на связи» пишет чанк часов после кадра открытия. Кнопки без JS — снимаем disabled; tel: — копия на десктопе (текст
// ссылки — чанк links.ts), почта и Telegram — click_messenger; attr — idle. #lead и #napisat < 37.5em — запись истории,
// «назад» их закрывает (40 M16).
// Ревью r3 perf P0-2 (доля форм в L2 после склейки с core 945 Б > 819): submit до острова повторяет L1 core — ранний клик
// по кнопке (и неявная отправка Enter — это тоже click по кнопке) он гасит, будит остров и повторяет клик после define;
// #podbor будит квиз скрипт <Quiz> на трёх шаблонах с ним; фокус после #lead из шторки — нативный (шторка закрывается
// до showModal).
// Только прод (константа DEMO, в демо вырезано): [data-msg] — цель messenger_code, код заявки в адресе ссылок пишет чанк
// msg.ts (idle при msg:code вкладки — его пишет lead-form на успехе, 80 §80.12); Метрика (PUBLIC_YM_ID) — чанк
// metrika.ts после «Принять» или в idle при html.consent-set и разрешённой аналитике (ревью r3 perf P2-1: отказавшимся
// чанк не грузится).
// Остров lead-form грузит L1 по первому pointerdown/focusin в форме; при контакте или черновике вкладки (повторный
// визит) frame будит его в idle — строка префилла видна сразу (80 §80.3, 3.3.7), на первом визите старт не растёт.
// import() — только чанков без зависимостей и через функцию-«шлюз» (без `.then` в том же выражении): иначе Vite
// оставляет __vitePreload с __vite__mapDeps, а плагин core (no-preload-helper) в main его не снимает.
import { PUBLIC_YM_ID } from 'astro:env/client';
import { goal } from '../layout/frame/goal';
import { DEMO } from './demo';

const open = () => import('./open');
const links = () => import('./links');
const hours = () => import('~/lib/hours');
const attr = () => import('~/lib/attr');
const metrika = () => import('~/lib/metrika');
const msg = () => import('./msg');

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

export function initForms(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-nojs-off]').forEach((b) => (b.disabled = false));
  if ((document.getElementById('napisat') as HTMLDialogElement | null)?.open) fillWrite(); // открыли до frame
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
        // «Перезвоните мне» из шторки: один модальный слой. Шторку — до showModal(): её закрытие возвращает фокус на
        // кнопку «Написать», и #lead запомнит его как свой — после #lead фокус вернётся туда, а не в закрытую шторку
        (document.getElementById('napisat') as HTMLDialogElement | null)?.close();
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
        fillWrite(); // capture-фаза: до нативного command (обычно строки уже вставил pointerover)
        void hours().then((h) => h.air()); // «Сейчас на связи» — чанк часов, после кадра открытия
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
      else if (!DEMO && a.dataset.msg) goal('messenger_code', { channel: a.dataset.msg, place });
      else if (a.hostname === 't.me') goal('click_messenger', { channel: 'telegram', place });
      else if (zayavka(a)) void open().then((m) => m.toZayavka(a));
    },
    true,
  );
  // «Назад» закрывает #lead и #napisat < 37.5em (40 M16; ревью сайта r1 mobile P2-3, functional P1-2): запись истории
  // при открытии, закрытие — back(). «Перезвоните мне» из шторки (napisat → lead) — та же запись: шторка закрыта, когда
  // #lead уже открыт. toggle не всплывает — ловим на захвате
  const S = ['lead', 'napisat'];
  const opened = () => S.some((id) => (document.getElementById(id) as HTMLDialogElement | null)?.open);
  let hist = false;
  document.addEventListener(
    'toggle',
    (e) => {
      const d = e.target as HTMLDialogElement;
      if (!S.includes(d.id)) return;
      if (d.open) {
        if (!hist && matchMedia('(width < 37.5em)').matches) {
          history.pushState({ ...(history.state as object), sheet: d.id }, '');
          hist = true;
        }
      } else if (hist && !opened()) {
        hist = false;
        history.back();
      }
    },
    true,
  );
  addEventListener('popstate', () => {
    if (!hist || (history.state as { sheet?: string } | null)?.sheet) return;
    hist = false;
    for (const id of S) (document.getElementById(id) as HTMLDialogElement | null)?.close();
  });
  const ym = () => void metrika().then((m) => m.loadMetrika(PUBLIC_YM_ID!));
  if (PUBLIC_YM_ID) document.addEventListener('consent', (e) => (e as CustomEvent<{ analytics: boolean }>).detail.analytics && ym());
  (window.requestIdleCallback ?? setTimeout)(() => {
    void attr().then((m) => m.captureAttr());
    try {
      if (sessionStorage.getItem('form:contact') || sessionStorage.getItem('form:draft'))
        document.querySelector('lead-form')?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      const code = !DEMO && (JSON.parse(sessionStorage.getItem('msg:code') ?? '""') as string);
      if (code) void msg().then((m) => m.codeLinks(code));
      // решение уже есть (L0: html.consent-set) — чанк Метрики только тем, кто разрешил аналитику (ревью r3 perf P2-1)
      if (PUBLIC_YM_ID && document.documentElement.classList.contains('consent-set') && JSON.parse(localStorage['consent.v1']).analytics)
        ym();
    } catch {}
  });
}
