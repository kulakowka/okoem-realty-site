// Десктоп выборщика ≥ 64em (20 §20.8.1–20.8.2, D102): поповер группы полосы — та же форма шторки без модальности
// (show(), только поля группы, применяется сразу, Esc и клик мимо закрывают), «Ещё · {n}» — панель 440; после ухода
// полосы — sticky-сводка 56 «2–3 комн. · до 30 млн ₽ · {n} квартир [Изменить]», её высота — в --sticky-extra. Чанк
// грузится только на широком экране: в мобильный бюджет намерения не входит.
import { label } from './render';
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
  // смена группы при открытом поповере — на месте (та же запись истории): close → back() и новый pushState
  // гонялись бы с асинхронным «назад»
  root.pop = (group, btn) => {
    if (sheet.open && pop === group) return void sheet.close();
    loadSheet().then(
      (m) => {
        c.form ??= m.bind(c);
        if (!sheet.open) {
          c.form.write();
          sheet.show();
          history.pushState({ ...(history.state as object), sheet: 1 }, '', location.href);
          pushed = true;
        }
        for (const f of groups()) f.hidden = keyOf(f) !== group;
        from?.setAttribute('aria-expanded', 'false');
        pop = group;
        sheet.classList.add('flt-sheet--pop');
        from = btn;
        btn.setAttribute('aria-expanded', 'true');
        // под кнопкой, в пределах острова (позиционирован, 30 §30.7.3 поповер): правый край — не дальше контейнера
        const r = btn.getBoundingClientRect();
        const o = root.getBoundingClientRect();
        const w = sheet.offsetWidth;
        sheet.style.insetBlockStart = `${r.bottom - o.top + GAP}px`;
        sheet.style.insetInlineStart = `${Math.max(0, Math.min(r.left - o.left, o.width - w))}px`;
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
  document.addEventListener('pointerdown', (e) => {
    const t = e.target as Node;
    if (pop && !sheet.contains(t) && !(t as Element).closest?.('.flt-bar__g')) close();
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
  const top = () => `-${getComputedStyle(document.documentElement).getPropertyValue('--header-h').trim() || '72px'} 0px 0px 0px`;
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
