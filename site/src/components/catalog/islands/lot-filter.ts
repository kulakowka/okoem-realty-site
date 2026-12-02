// <lot-filter> (§7.3 Ж, 60 §60.8.3): оболочка выборщика — тег = файл, движок вне islands/ (D121). data-load `query`:
// L1 будит её при html.q, первым вводом внутри и по idle. Движок — только по намерению: ввод в фильтрах, открытие
// шторки, html.q; «Показать ещё» в состоянии SSR — без движка (more.ts). Перенос фильтра ссылкой (data-carry) frame
// core пишет в query — это заход с «?» (html.q), своего читателя у оболочки нет. Карточки и квиз-ячейка намерением не
// считаются (♡ ⇄ — frame core, квиз — свой остров). JSON — тем же моментом, параллельно с import() движка и нужного
// вида; без намерения — прогрев кеша через 3 с после load (не при saveData, 20 §20.8.4). Шторку оболочка обслуживает
// сама: форма из <template id="tpl-filters"> и фокус на легенде группы — до движка. Ввод до движка не теряется: клики
// кнопок выдачи придержаны и повторяются, изменённые поля (touched) движок кладёт поверх состояния URL. ≥ 64em кнопка
// группы полосы — поповер (desk.ts). Возврат «лот → назад» без bfcache: «Показано» и позиция — из history.state.
// mode="chess" — шахматка T09: только намерение и придержанные клики.
const PAGE = 24;
/** После ближайшей отрисовки: задача следующего кадра (rAF → setTimeout) */
const afterPaint = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r)));

class LotFilter extends HTMLElement {
  /** Группа кнопки, открывшей шторку (легенда фокуса) */
  want = '';
  /** Запрос catalog.json, начатый оболочкой */
  res?: Promise<Response>;
  /** Поля, изменённые до движка: checked / value */
  touched = new Map<HTMLInputElement | HTMLSelectElement, boolean | string>();
  /** Поповер группы ≥ 64em — ставит движок (desk.ts) */
  pop?: (group: string, from: HTMLElement) => void;
  #eng?: Promise<void>;
  #more?: Promise<typeof import('../more')>;
  #ready = false;

  /** URL catalog.json — из data-json (SSR): своего import у оболочки нет, лишнего чанка тоже */
  #url = '';
  #json() {
    if (this.res) return;
    this.res = fetch(this.#url, { signal: AbortSignal.timeout(8000), credentials: 'same-origin' });
    this.res.catch(() => {}); // сбой разберёт движок (строка ошибки), до него — не «unhandled rejection»
  }
  /** «Показать ещё» без движка (SSR-состояние); `upto` — дорисовать до «Показано» из history.state */
  more(upto?: number): Promise<void> | void {
    if (this.#eng) return;
    this.#json();
    return (this.#more ??= import('../more')).then((m) => m.more(this, upto));
  }

  /**
   * Движок и JSON — параллельно, один раз; `view` — чанки вида, которые понадобятся сразу. Перерисовка (заход с «?»,
   * кнопки выдачи) — вид, url-state, карточки и подписи одной волной с движком: их статические зависимости (data,
   * filter, status, format) уходят второй волной, а не третьей-четвёртой (ревью r2 perf P1-3: −1 RTT на T15q)
   */
  go(view?: 'sheet' | 'render'): Promise<void> {
    this.#json();
    if (view === 'sheet') void import('../sheet');
    else if (view === 'render') {
      void import('../render');
      void import('../url');
      void import('../cards');
      void import('../chips');
    }
    return (this.#eng ??= (this.getAttribute('mode') === 'chess' ? import('../chess') : import('../engine')).then((m) => {
      m.start(this);
      this.#ready = true;
    }));
  }

  connectedCallback() {
    this.#url = (JSON.parse(this.dataset.json ?? '{}') as { j?: string }).j ?? '';
    const chess = this.getAttribute('mode') === 'chess';
    const held: HTMLElement[] = [];
    const go = (view?: 'sheet' | 'render') => void this.go(view).then(() => held.splice(0).forEach((x) => x.click()));
    /** Ввод в фильтрах, а не в карточках выдачи */
    const mine = (t: EventTarget | null) => t instanceof Element && this.contains(t) && !t.closest('.cat-results, .cat-quiz');
    const desk = matchMedia('(width >= 64em)');
    // касание и фокус «Показать ещё» движок не будят: в SSR-состоянии её путь — без него (more.ts); с L1, будящим
    // оболочку по idle, иначе первое же касание кнопки тянуло весь движок (more-24 13,8 КБ)
    const intent = (t: EventTarget | null) => mine(t) && !(t as Element).closest('.cat-more');
    // намерение будит движок задачей после события: fetch и import() не входят в кадр касания — кадр открытия шторки
    // и так несёт пересчёт стиля всей страницы (showModal делает её inert, ревью r3 perf P1-1)
    for (const ev of ['pointerdown', 'focusin', 'keydown'])
      this.addEventListener(ev, (e) => intent(e.target) && setTimeout(() => go()), { passive: true });
    document.addEventListener(
      'click',
      (e) => {
        const b = (e.target as Element).closest?.<HTMLButtonElement>('button');
        if (b?.matches('[commandfor="filters"][command="show-modal"]')) this.want = b.value;
        if (!b || !mine(b)) return;
        if (b.matches('.cat-more__btn') && !this.#eng && !location.search && !this.touched.size) {
          e.stopImmediatePropagation(); // SSR-выдача: «Ещё» без движка
          void this.more();
        } else if (b.matches('.flt-bar__g') && desk.matches) {
          e.preventDefault(); // ≥ 64em — поповер группы вместо панели (20 §20.8.2)
          void this.go('sheet').then(() => this.pop?.(b.value, b));
        } else if (this.#ready || b.matches('[commandfor], .flt-show')) go();
        else {
          // кнопки выдачи до движка: придержать, нажать повторно после start() (submit шахматки — тоже; «Показать»
          // шторки не держим — её submit гасит оболочка, ниже)
          e.preventDefault();
          e.stopImmediatePropagation();
          if (!held.includes(b)) held.push(b);
          go(b.matches('.cat-more__btn, .flt-retry, .flt-bar__far') ? 'render' : undefined);
        }
      },
      true,
    );
    // изменение поля — тоже намерение (выбор в списке без фокуса — автозаполнение, ассистивные технологии)
    this.addEventListener('change', (e) => {
      const t = e.target as HTMLInputElement;
      if (this.#ready || !mine(t)) return;
      this.touched.set(t, t.type === 'checkbox' ? t.checked : t.value);
      go();
    });
    // шахматка с «?» (заход, перезагрузка, «назад» без bfcache): L1 подняла оболочку по html.q — движок сам прочтёт
    // query (chessFrom) и покрасит ячейки (ревью сайта r1 functional P1-3, письмо lot)
    if (chess) {
      if (document.documentElement.classList.contains('q')) go();
      return;
    }
    // после перерисовки — по чипам «Применённые» (их value — группа): «Ещё · {n}» — группы вне полосы (20 §20.8.1);
    // «Фильтры · {n}» кнопки бара core (SPEC §1.2 А, ревью сайта r1 mobile P2-2); «Ещё 2 таунхауса» — только без
    // фильтров (про выдачу SSR); сортировка — с фильтрами «По проектам» нет, порядок и подпись — «Сначала дешевле»
    // (D139 п. 2, D91 п. 4, functional P2-2). В оболочке, а не в виде выдачи: граф движка — у потолка D127
    this.addEventListener('lot-filter:render', () => {
      const on = [...this.querySelectorAll<HTMLButtonElement>('.flt-x')].map((b) => b.value);
      const n = on.length;
      const bar = [...this.querySelectorAll<HTMLButtonElement>('.flt-bar__g')].map((b) => b.value);
      const rest = on.filter((g) => !bar.includes(g)).length;
      for (const x of this.querySelectorAll('.flt-bar__all-n')) x.textContent = rest ? ` · ${rest}` : '';
      for (const b of document.querySelectorAll<HTMLElement>('.bar__cta[commandfor="filters"]'))
        b.textContent = b.ariaLabel = n ? `Фильтры · ${n}` : 'Фильтры';
      const th = this.querySelector<HTMLElement>('.flt-th');
      if (th) th.hidden = n > 0;
      const sel = this.querySelector<HTMLSelectElement>('.flt-sort__sel');
      const pj = sel?.querySelector<HTMLOptionElement>('[value="proj"]');
      if (!sel || !pj) return;
      pj.disabled = n > 0;
      if (n && sel.value === 'proj') sel.value = 'price-asc';
    });
    // сортировку выбрали до подключения оболочки (L1 будит её по idle): событие ушло мимо — поле уже не SSR, остров
    // читает его при подключении (D126) и будит движок
    const sort = this.querySelector<HTMLSelectElement>('.flt-sort__sel');
    if (sort?.selectedOptions[0]?.defaultSelected === false) {
      this.touched.set(sort, sort.value);
      go();
    }

    // шторка: форма из шаблона и фокус — оболочка (движок догонит); toggle у <dialog> есть не везде — кадр после клика.
    // Кадры по одному делу (LoAF ≤ 50, ревью r2 perf P1-1): кадр нажатия только открывает шторку; форма (≈ 270 узлов) —
    // отдельным кадром после вычисления модулей движка (ждём его ≤ 150 мс: на медленной сети форма не ждёт);
    // запись состояния и фасеты — ещё кадром позже (engine.ts ждёт события lot-filter:form)
    const sheet = this.querySelector('dialog');
    // «Показать» и Enter в поле — закрыть шторку (любое закрытие = «Показать», D91 п. 2). «Показать» — submit формы
    // (WCAG H32) без command (у submit — предупреждение Chrome, perf-a11y P2-8); submit гасим здесь, в оболочке, а не в
    // движке: нативная отправка GET до движка теряла фильтр (ревью сайта r1 functional P1-1), движок применит
    // изменённые поля. Закрытие — кадром после нажатия, а не в нём: close() модального <dialog> снимает inert —
    // пересчёт стиля всей страницы (LoAF ≤ 50, ревью r3 perf P1-2). Нативной отправки формы нет вовсе
    const show = (e: Event) => {
      e.preventDefault();
      void afterPaint().then(() => sheet?.close());
    };
    this.addEventListener('submit', show);
    this.addEventListener('click', (e) => this.#ready && (e.target as Element).closest('.flt-show') && show(e));
    this.addEventListener('keydown', (e) => {
      const t = e.target as HTMLInputElement;
      if (e.key === 'Enter' && t.type === 'text' && sheet?.contains(t)) show(e);
    });
    const tpl = this.querySelector<HTMLTemplateElement>('#tpl-filters');
    let focused = false; // фокус на легенду — один раз за открытие (showModal уже поставил его на ✕)
    const fill = () => {
      if (!sheet?.open || !sheet.matches(':modal')) return;
      const body = sheet.querySelector('.flt-sheet__body');
      if (tpl && body && !body.querySelector('form')) {
        body.prepend(tpl.content.cloneNode(true));
        this.dispatchEvent(new Event('lot-filter:form'));
      }
      if (!focused) {
        focused = true;
        const lg = this.want ? sheet.querySelector<HTMLElement>(`#cat-form-${this.want}`) : null;
        (lg ?? sheet.querySelector('h2'))?.focus();
        lg?.scrollIntoView({ block: 'start' });
      }
    };
    let pending = false;
    const opened = () => {
      if (pending || !sheet?.open || !sheet.matches(':modal')) return;
      pending = true;
      const eng = this.go('sheet').catch(() => {});
      void Promise.race([eng, new Promise((r) => setTimeout(r, 150))])
        .then(afterPaint)
        .then(() => {
          pending = false;
          fill();
        });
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

    // возврат без bfcache (20 §20.8.4): «Показано» из history.state — дорисовать SSR-выдачу без движка (позицию вернёт
    // more.ts, back.ts); при «?» — движок (render.ts)
    const st = history.state as { shown?: number } | null;
    const q = document.documentElement.classList.contains('q');
    if (!q && st?.shown && st.shown > PAGE) void this.more(st.shown);
    if (q) go('render');
    else {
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
