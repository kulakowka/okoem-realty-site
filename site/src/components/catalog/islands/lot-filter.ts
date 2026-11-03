// <lot-filter> (§7.3 Ж, 60 §60.8.3): оболочка выборщика — тег = файл, движок вне islands/ (D121). data-load `query`:
// L1 будит её при html.q, первым вводом внутри и (после правки L1 core) по idle. Движок — только по намерению: ввод
// в фильтрах, открытие шторки, html.q, перенос `carry`; «Показать ещё» в состоянии SSR — без движка (more.ts).
// Карточки и квиз-ячейка намерением не считаются (♡ ⇄ — frame core, квиз — свой остров). JSON — тем же моментом,
// параллельно с import() движка и нужного вида; без намерения — прогрев кеша через 3 с после load (не при saveData,
// 20 §20.8.4). Шторку оболочка обслуживает сама: форма из <template id="tpl-filters"> и фокус на легенде группы —
// до движка. Ввод до движка не теряется: клики кнопок выдачи придержаны и повторяются, изменённые поля (touched)
// движок кладёт поверх состояния URL. ≥ 64em кнопка группы полосы — поповер (desk.ts). mode="chess" — шахматка T09.
class LotFilter extends HTMLElement {
  /** Группа кнопки, открывшей шторку (легенда фокуса) */
  want = '';
  /** Запрос catalog.json, начатый оболочкой */
  res?: Promise<Response>;
  /** `carry` этого пути (sessionStorage, 20 §20.21) */
  carry?: string;
  /** Поля, изменённые до движка: checked / value */
  touched = new Map<HTMLInputElement | HTMLSelectElement, boolean | string>();
  /** Поповер группы ≥ 64em — ставит движок (desk.ts) */
  pop?: (group: string, from: HTMLElement) => void;
  #eng?: Promise<void>;
  #more?: Promise<{ more(root: LotFilter): Promise<void> }>;
  #ready = false;

  /** URL catalog.json — из data-json (SSR): своего import у оболочки нет, лишнего чанка тоже */
  #url = '';
  #json() {
    if (this.res) return;
    this.res = fetch(this.#url, { signal: AbortSignal.timeout(8000), credentials: 'same-origin' });
    this.res.catch(() => {}); // сбой разберёт движок (строка ошибки), до него — не «unhandled rejection»
  }
  /** «Показать ещё» без движка: SSR-состояние и движок ещё не просили */
  more(): Promise<void> | void {
    if (this.#eng) return;
    this.#json();
    return (this.#more ??= import('../more')).then((m) => m.more(this));
  }

  /** Движок и JSON — параллельно, один раз; `view` — чанк вида, который понадобится сразу */
  go(view?: 'sheet' | 'render'): Promise<void> {
    this.#json();
    if (view === 'sheet') void import('../sheet');
    else if (view === 'render') void import('../render');
    return (this.#eng ??= (this.getAttribute('mode') === 'chess' ? import('../chess') : import('../engine')).then((m) => {
      m.start(this);
      this.#ready = true;
    }));
  }

  connectedCallback() {
    this.#url = (JSON.parse(this.dataset.json ?? '{}') as { j?: string }).j ?? '';
    const held: HTMLElement[] = [];
    const go = (view?: 'sheet' | 'render') => void this.go(view).then(() => held.splice(0).forEach((x) => x.click()));
    /** Ввод в фильтрах, а не в карточках выдачи */
    const mine = (t: EventTarget | null) => t instanceof Element && this.contains(t) && !t.closest('.cat-results, .cat-quiz');
    const desk = matchMedia('(width >= 64em)');
    for (const ev of ['pointerdown', 'focusin', 'keydown']) this.addEventListener(ev, (e) => mine(e.target) && go(), { passive: true });
    document.addEventListener(
      'click',
      (e) => {
        const b = (e.target as Element).closest?.<HTMLButtonElement>('button');
        if (b?.matches('[commandfor="filters"][command="show-modal"]')) this.want = b.value;
        if (!b || !mine(b)) return;
        if (b.matches('.cat-more__btn') && !this.#eng && !location.search && !this.carry && !this.touched.size) {
          e.stopImmediatePropagation(); // SSR-выдача: «Ещё» без движка
          void this.more();
        } else if (b.matches('.flt-bar__g') && desk.matches) {
          e.preventDefault(); // ≥ 64em — поповер группы вместо панели (20 §20.8.2)
          void this.go('sheet').then(() => this.pop?.(b.value, b));
        } else if (this.#ready || b.hasAttribute('commandfor')) go();
        else {
          // кнопки выдачи до движка: придержать, нажать повторно после start() (submit шахматки — тоже)
          e.preventDefault();
          e.stopImmediatePropagation();
          if (!held.includes(b)) held.push(b);
          go(b.matches('.cat-more__btn, .flt-retry, .flt-bar__far') ? 'render' : undefined);
        }
      },
      true,
    );
    this.addEventListener('change', (e) => {
      const t = e.target as HTMLInputElement;
      if (!this.#ready && mine(t)) this.touched.set(t, t.type === 'checkbox' ? t.checked : t.value);
    });
    // шторка: форма из шаблона и фокус — сразу, движок догонит; toggle у <dialog> есть не везде — кадр после клика
    const sheet = this.querySelector('dialog');
    const tpl = this.querySelector<HTMLTemplateElement>('#tpl-filters');
    let focused = false; // фокус на легенду — один раз за открытие (showModal уже поставил его на ✕)
    const opened = () => {
      if (!sheet?.open || !sheet.matches(':modal')) return;
      const body = sheet.querySelector('.flt-sheet__body');
      if (tpl && body && !body.querySelector('form')) body.prepend(tpl.content.cloneNode(true));
      if (!focused) {
        focused = true;
        const lg = this.want ? sheet.querySelector<HTMLElement>(`#cat-form-${this.want}`) : null;
        (lg ?? sheet.querySelector('h2'))?.focus();
        lg?.scrollIntoView({ block: 'start' });
      }
      go('sheet');
    };
    sheet?.addEventListener('toggle', opened);
    sheet?.addEventListener('close', () => (focused = false));
    document.addEventListener('click', () => requestAnimationFrame(opened));
    opened(); // шторку открыла кнопка бара вне острова — оболочку разбудил уже фокус внутри неё
    // «Показать ещё» у края экрана — намерение (20 §20.8.4)
    const more = this.querySelector('.cat-more:not([hidden])');
    if (more) {
      const io = new IntersectionObserver(
        (es) => {
          if (!es.some((x) => x.isIntersecting)) return;
          io.disconnect();
          if (this.#eng || location.search) return;
          this.#json();
          void (this.#more ??= import('../more'));
        },
        { rootMargin: '400px' },
      );
      io.observe(more);
    }
    try {
      const c = sessionStorage.getItem('carry');
      if (c) {
        sessionStorage.removeItem('carry');
        if ((JSON.parse(c) as { path?: string }).path === location.pathname) this.carry = c;
      }
    } catch {
      // без хранилища переноса нет
    }
    if (this.carry || document.documentElement.classList.contains('q')) go('render');
    else if (!this.getAttribute('mode')) {
      // idle — только прогрев HTTP-кеша (файл с хешем, immutable): тело не держим, движок спросит его сам
      const idle = () =>
        setTimeout(() => {
          if (!this.res && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData)
            void fetch(this.#url, { credentials: 'same-origin', priority: 'low' }).catch(() => {});
        }, 3000);
      if (document.readyState === 'complete') idle();
      else addEventListener('load', idle, { once: true });
    }
  }
}
customElements.define('lot-filter', LotFilter);
export type { LotFilter };
