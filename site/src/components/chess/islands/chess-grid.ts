// <chess-grid> (§7.3 Ж, ≤ 3 КБ br; 20 §20.11, 30 §30.14.4, 40 §40.7.2, D91 п. 6): шахматка T09. Загрузка (D128) —
// data-load visible + data-media «(pointer: coarse)»: на касании — когда видна, мышью — намерение L1.
//   · открытие превью — параметр визита chess_cell_open (80 §80.14), ячейка прокручивается над превью;
//   · касание ячейки (тип — pointerType клика или последнего pointerdown; при (pointer: coarse) — любой указатель) —
//     немодальное #cell-preview со слотами из data-json ячейки, фокус на заголовок; другая ячейка — смена содержимого,
//     повторный тап по той же — переход (клик не трогаем); мышь, клавиатура (detail 0) и Ctrl/⌘-клик — сразу на лот;
//   · Esc и ✕ закрывают превью, фокус — обратно на ячейку;
//   · «В ячейке» (query `cell`, replaceState) — тексты ячеек и их .vh; «Фильтры · {n}» — панель фильтра
//     catalog и число активных условий по `lot-filter:change`;
//   · фильтр в query при подъёме (ссылка, перезагрузка, «назад» без bfcache) — будим движок catalog: он красит ячейки по
//     URL (20 §20.11 «cell и фильтр — в query»; ревью r1 functional P1-3);
//   · ссылки корпусов — с фильтром и «В ячейке»: свои ключи query дописываем в момент перехода, SSR-ссылка чистая (ревью
//     r1 functional P2-4, как data-carry).
import type { LotFilter } from '../../catalog/islands/lot-filter';
import { cellText, cellVh, modeOf, previewTitle, type CellData, type CellMode } from '../cell';

const coarse = matchMedia('(pointer: coarse)');
const FAV = 'fav.v1';

const favs = (): string[] => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(FAV) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};
const dataOf = (a: HTMLElement) => JSON.parse(a.dataset.json ?? '[]') as CellData;
/** Ключи query шахматки: фильтр (chess.ts catalog) и «В ячейке» */
const KEYS = ['rooms', 'price', 'view', 'cell'];
/** Ссылка корпуса — с текущим фильтром и «В ячейке» (обычный клик, Ctrl/⌘ и средняя кнопка) */
const carry = (e: Event) => {
  const a = (e.target as Element).closest?.<HTMLAnchorElement>('.chess-houses a[href]');
  if (!a) return;
  const q = new URLSearchParams(location.search);
  a.search = KEYS.flatMap((k) => (q.get(k) ? [`${k}=${encodeURIComponent(q.get(k) ?? '').replace(/%2C/g, ',')}`] : [])).join('&');
};

customElements.define(
  'chess-grid',
  class ChessGrid extends HTMLElement {
    #ac?: AbortController;
    #last = '';
    #cur: HTMLAnchorElement | null = null;

    connectedCallback() {
      this.#ac = new AbortController();
      const o = { signal: this.#ac.signal };
      const pv = this.querySelector<HTMLElement>('#cell-preview');
      const sel = this.querySelector<HTMLSelectElement>('select[name="cell"]');
      this.addEventListener('pointerdown', (e) => (this.#last = e.pointerType), { ...o, capture: true, passive: true });
      this.addEventListener('click', (e) => this.#click(e, pv), o);
      this.addEventListener('lot-filter:change', () => this.#count(), o);
      for (const ev of ['click', 'auxclick']) document.addEventListener(ev, carry, { ...o, capture: true });
      // фильтр из query — движок сразу: без него ячейки не красились до первого ввода (оболочка mode="chess" ждёт намерения)
      if (/(?:^|[?&])(?:rooms|price|view)=/.test(location.search))
        void customElements.whenDefined('lot-filter').then(() => this.querySelector<LotFilter>('lot-filter')?.go());
      this.#count();
      sel?.addEventListener('change', () => this.#mode(sel.value === 'area' ? 'area' : 'price', true), o);
      pv?.addEventListener(
        'toggle',
        (e) => {
          if ((e as ToggleEvent).newState === 'open') return;
          const a = this.#cur;
          this.#cur = null;
          a?.parentElement?.classList.remove('is-cur');
          a?.focus({ preventScroll: true });
        },
        o,
      );
      // popover="manual" сам Esc не закрывает
      document.addEventListener('keydown', (e) => e.key === 'Escape' && pv?.matches(':popover-open') && pv.hidePopover(), o);
      // выбор «В ячейке» до подъёма острова не теряется (60 §60.8.3): select главнее query
      const early = sel?.value === 'area';
      const m = early ? 'area' : modeOf(location.search);
      if (m !== 'price') {
        if (sel) sel.value = m;
        this.#mode(m, early);
      }
      // лента корпусов < 64em: текущий — в поле зрения (scrollLeft ленты, не scrollIntoView — страница не прыгает)
      const cur = document.querySelector<HTMLElement>('.chess-houses [aria-current]');
      const row = cur?.closest('ul');
      if (cur && row && row.scrollWidth > row.clientWidth) {
        const [c, r] = [cur.getBoundingClientRect(), row.getBoundingClientRect()];
        row.scrollLeft += c.left - r.left - (r.width - c.width) / 2;
      }
    }

    disconnectedCallback() {
      this.#ac?.abort();
    }

    #click(e: MouseEvent, pv: HTMLElement | null) {
      const t = e.target as Element;
      const flt = t.closest<HTMLButtonElement>('.chess-tools__flt');
      if (flt) {
        const open = flt.getAttribute('aria-expanded') !== 'true';
        flt.setAttribute('aria-expanded', String(open));
        this.querySelector('.chess-flt')?.classList.toggle('is-open', open);
        return;
      }
      const a = t.closest<HTMLAnchorElement>('td[data-lot] > a');
      if (!a || !pv || e.detail === 0 || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const type = (e as PointerEvent).pointerType || this.#last;
      if (type !== 'touch' && !(type !== 'pen' && coarse.matches)) return;
      if (a === this.#cur && pv.matches(':popover-open')) return; // повторный тап — на лот
      e.preventDefault();
      this.#show(a, pv);
    }

    #show(a: HTMLAnchorElement, pv: HTMLElement) {
      const d = dataOf(a);
      const $ = <T extends Element>(s: string) => pv.querySelector<T>(s);
      const h = $<HTMLElement>('.cell-preview__h');
      const id = a.parentElement?.dataset.lot ?? '';
      if (h) h.textContent = previewTitle(d);
      const price = $<HTMLElement>('[data-price]');
      if (price) price.textContent = d[5];
      const st = $<HTMLElement>('.cell-preview__st'); // бронь — словом и замком (ревью r1 functional P2-3)
      if (st) st.hidden = !a.parentElement?.classList.contains('c--reserved');
      const img = $<HTMLImageElement>('.cell-preview__plan');
      if (img) img.src = `/plans/${d[6]}.svg`;
      const use = $<SVGUseElement>('.hm use');
      const href = use?.getAttribute('href') ?? '';
      use?.setAttribute('href', `${href.slice(0, href.indexOf('#'))}#i-${d[7]}`);
      const line = $('.hm')?.lastChild;
      if (line) line.textContent = d[8];
      const go = $<HTMLAnchorElement>('.cell-preview__go');
      if (go) go.href = a.href;
      const fav = $<HTMLElement>('[data-act="fav"]');
      if (fav) {
        fav.dataset.lot = id;
        fav.setAttribute('aria-pressed', String(favs().includes(id)));
      }
      this.#cur?.parentElement?.classList.remove('is-cur');
      a.parentElement?.classList.add('is-cur');
      this.#cur = a;
      if (!pv.matches(':popover-open')) pv.showPopover();
      h?.focus({ preventScroll: true });
      // ячейка — над превью: отступ только у неё (правило :has() на всю таблицу пересчитывало стиль 146 ячеек — LoAF
      // chess-cell 72 мс), прокрутка — следующим кадром, не в кадре касания
      a.style.scrollMarginBlockEnd = 'calc(40svh + 8px)';
      requestAnimationFrame(() => a.scrollIntoView({ block: 'nearest' }));
      document.dispatchEvent(new CustomEvent('param', { detail: { name: 'chess_cell_open', value: { lot: id } } })); // 80 §80.14
    }

    /** Тексты ячеек по режиму «В ячейке»; push — записать в query */
    #mode(m: CellMode, push: boolean) {
      for (const a of this.querySelectorAll<HTMLAnchorElement>('td[data-lot] > a')) {
        const d = dataOf(a);
        const st = a.parentElement?.classList.contains('c--reserved') ? 'reserved' : 'free';
        const v = a.querySelector('.chess-t__v')?.firstChild;
        if (v) v.textContent = cellText(d, m);
        const vh = a.querySelector('.vh');
        if (vh) vh.textContent = cellVh(d, m, st);
      }
      if (!push) return;
      const u = new URL(location.href);
      if (m === 'price') u.searchParams.delete('cell');
      else u.searchParams.set('cell', m);
      history.replaceState(history.state, '', `${u.pathname}${u.search}${u.hash}`);
    }

    /** «Фильтры · {n}»: активные условия формы фильтра */
    #count() {
      const f = this.querySelector('lot-filter form');
      const out = this.querySelector('.chess-tools__n');
      if (!f || !out) return;
      const n =
        f.querySelectorAll('input:checked').length +
        [...f.querySelectorAll<HTMLInputElement>('input[type="text"]')].filter((i) => i.value.trim()).length;
      out.textContent = n ? ` · ${n}` : '';
    }
  },
);
