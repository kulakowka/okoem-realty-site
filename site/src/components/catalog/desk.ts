// Десктоп выборщика ≥ 64em (20 §20.8.1–20.8.2, D102): поповер группы полосы — та же форма шторки без модальности
// (show(), только поля группы, применяется сразу, Esc и клик мимо закрывают), «Ещё · {n}» — панель 440; после ухода
// полосы — sticky-сводка 56 «2–3 комн. · до 30 млн ₽ · {n} квартир [Изменить]» под шапкой и подменю ЖК, её высота — в
// --sticky-extra. Чанк грузится только на широком экране: в мобильный бюджет намерения не входит; подписи — из
// chips.ts, а не из вида выдачи (клик по группе не тянет карточки, ревью r1 perf P0-4).
import { label } from './chips';
import type { Ctx } from './engine';

const GAP = 8;
const loadSheet = () => import('./sheet');
const SUM_H = 56;

export function start(c: Ctx) {
  const root = c.root;
  const sheet = root.querySelector('dialog') as HTMLDialogElement;
  const bar = root.querySelector('.flt-bar') as HTMLElement;
  const tpl = root.querySelector<HTMLTemplateElement>('#tpl-flt-sum');
  if (tpl) bar.after(tpl.content.cloneNode(true));
  const sum = root.querySelector('.flt-sum') as HTMLElement | null;
  let from: HTMLElement | null = null;
  let timer = 0;
  let pushed = false; // запись поповера в истории: «назад» закрывает его, как шторку (D91 п. 2)
  let pop = ''; // группа открытого поповера (класс шторки — flt-sheet--pop)

  // ── Поповер группы ──
  const groups = () => sheet.querySelectorAll<HTMLFieldSetElement>('.flt-g');
  const keyOf = (f: HTMLFieldSetElement) => f.querySelector('legend')?.id.replace('cat-form-', '') ?? '';
  function close() {
    if (!pop) return;
    sheet.close();
  }
  /** Под кнопкой, в пределах острова (позиционирован, 30 §30.7.3 поповер): правый край — не дальше контейнера */
  const place = (btn: HTMLElement) => {
    const r = btn.getBoundingClientRect();
    const o = root.getBoundingClientRect();
    sheet.style.insetBlockStart = `${r.bottom - o.top + GAP}px`;
    sheet.style.insetInlineStart = `${Math.max(0, Math.min(r.left - o.left, o.width - sheet.offsetWidth))}px`;
  };
  // смена группы при открытом поповере — на месте (та же запись истории): close → back() и новый pushState
  // гонялись бы с асинхронным «назад»
  root.pop = (group, btn) => {
    if (sheet.open && pop === group) return void sheet.close();
    loadSheet().then(
      (m) => {
        c.form ??= m.bind(c);
        // класс, группа и место — до show(): шаги фокуса <dialog> фокусируют первое поле и прокручивают к нему —
        // поповер на месте шторки уводил страницу на 900 px, а сам оказывался над окном (ревью r1 P0)
        for (const f of groups()) f.hidden = keyOf(f) !== group;
        from?.setAttribute('aria-expanded', 'false');
        pop = group;
        sheet.classList.add('flt-sheet--pop');
        from = btn;
        btn.setAttribute('aria-expanded', 'true');
        place(btn);
        if (!sheet.open) {
          c.form.write();
          const y = scrollY;
          sheet.show();
          if (scrollY !== y) scrollTo({ top: y, behavior: 'instant' }); // страховка: страница не прыгает
          history.pushState({ ...(history.state as object), sheet: 1 }, '', location.href);
          pushed = true;
          place(btn); // ширина поповера известна только открытому
        }
        c.form.facets();
        sheet.querySelector<HTMLElement>(`#cat-form-${group}`)?.focus({ preventScroll: true });
      },
      () => sheet.showModal(),
    );
  };
  addEventListener('popstate', () => {
    if (!pushed || !pop) return;
    pushed = false;
    sheet.close();
  });
  sheet.addEventListener('close', () => {
    if (!pop) return;
    if (pushed) {
      pushed = false;
      history.back(); // запись поповера; URL выдачи вернёт popstate движка
    }
    pop = '';
    sheet.classList.remove('flt-sheet--pop');
    sheet.style.insetBlockStart = sheet.style.insetInlineStart = '';
    for (const f of groups()) f.hidden = false;
    from?.setAttribute('aria-expanded', 'false');
    if (sheet.contains(document.activeElement) || document.activeElement === document.body) from?.focus();
    from = null;
  });
  // «Поповеры Д применяют сразу» (20 §20.8.2): ввод — состояние уже в c.s (sheet.ts), выдача — через 300 мс
  sheet.addEventListener('input', () => {
    if (!pop) return;
    clearTimeout(timer);
    timer = window.setTimeout(() => void c.apply(), 300);
  });
  sheet.addEventListener('change', () => pop && (clearTimeout(timer), void c.apply()));
  addEventListener('keydown', (e) => e.key === 'Escape' && close());
  // Клавиатура (WCAG 2.4.3, 2.4.11; ревью r3 design P1-3): поповер стоит в DOM после всей полосы, и Tab из него уходил в
  // сортировку и карточки, а сам он оставался открытым поверх них. Tab с последнего поля — закрыть (= применить) и
  // фокус на следующую кнопку полосы; Shift+Tab с первого — на кнопку группы
  const fields = () =>
    [...sheet.querySelectorAll<HTMLElement>('input, select, textarea, button, a[href], [tabindex="0"]')].filter(
      (el) => !(el as HTMLButtonElement).disabled && el.checkVisibility(),
    );
  sheet.addEventListener('keydown', (e) => {
    if (!pop || e.key !== 'Tab' || !from) return;
    const list = fields();
    const at = document.activeElement as HTMLElement | null;
    const btns = [...bar.querySelectorAll<HTMLElement>('.flt-bar__btn')];
    if (e.shiftKey && (at === list[0] || at?.tagName === 'LEGEND' || !list.includes(at as HTMLElement))) {
      e.preventDefault();
      from.focus();
    } else if (!e.shiftKey && at === list.at(-1)) {
      e.preventDefault();
      const next = btns[btns.indexOf(from) + 1] ?? root.querySelector<HTMLElement>('.flt-sort__sel');
      close();
      next?.focus();
    }
  });
  // касание или фокус мимо поповера (мышь, Tab из сводки) — закрыть; кнопки групп под мышью — мимо: смена группы идёт
  // на месте (root.pop), без гонки close → back() и нового pushState. С клавиатуры (Shift+Tab с кнопки группы на
  // соседнюю, :focus-visible) — тоже мимо: поповер закрыт (= применён), фокус остаётся, где он есть (письмо qa 26.11)
  for (const ev of ['pointerdown', 'focusin'])
    document.addEventListener(ev, (e) => {
      const t = e.target as Element;
      if (!pop || sheet.contains(t) || t === from) return;
      if (!t.closest?.('.flt-bar__g') || (e.type === 'focusin' && t.matches(':focus-visible'))) close();
    });
  // ширина экрана упала ниже 64em — поповер закрыть (шторка — снизу)
  matchMedia('(width >= 64em)').addEventListener('change', close);

  // ── Sticky-сводка после ухода полосы ──
  if (!sum) return;
  const text = sum.querySelector('.flt-sum__t') as HTMLElement;
  const list = root.querySelector('.cat-list') as HTMLElement;
  let barOut = false;
  let listIn = false;
  const write = () => {
    const parts = (c.u?.activeGroups(c.s, c.cfg.p) ?? []).map((g) => label(c, g));
    const n = (root.querySelector('.flt-found__n') as HTMLElement).textContent ?? '';
    text.textContent = [...parts, n].join(' · ');
  };
  const show = () => {
    const on = barOut && listIn && !sheet.open;
    sum.classList.toggle('is-on', on);
    sum.inert = !on;
    document.documentElement.style.setProperty('--sticky-extra', on ? `${SUM_H}px` : '0px');
  };
  write();
  root.addEventListener('lot-filter:render', write);
  sheet.addEventListener('toggle', show);
  // полоса ушла под шапку и подменю ЖК (T04, T05)
  const cs = getComputedStyle(document.documentElement);
  const top = () =>
    `-${parseFloat(cs.getPropertyValue('--header-h')) + (parseFloat(cs.getPropertyValue('--subnav-h')) || 0) || 72}px 0px 0px 0px`;
  new IntersectionObserver(
    ([e]) => {
      barOut = !!e && !e.isIntersecting && e.boundingClientRect.top < 0;
      show();
    },
    { rootMargin: top() },
  ).observe(bar);
  new IntersectionObserver(
    ([e]) => {
      listIn = !!e?.isIntersecting;
      show();
    },
    { rootMargin: `-${SUM_H * 2}px 0px 0px 0px` },
  ).observe(list);
}
