// <plan-viewer> (§7.3 Ж, D45, 40 §40.7.3; intent, ≤ 2 КБ br): [⛶] → <dialog id="plan-viewer"> на весь экран с клоном
// видимого инлайн-плана (id с префиксом z-), pinch 1–4×, двойной тап 2,5×, колесо, [+] [−] [Сброс], клавиши, pushState
// (назад закрывает). Открывает диалог Invoker Command кнопки; остров готовит холст на её click (до действия команды).
// Уровень, «Мебель» и «Размеры» вьюера переключают поля hero (радио plan-lvl, чекбоксы) — диалог внутри той же
// .plan-view: видимый план и слои клона следуют за ними, сторона («Зеркально» T07 или сторона лота T08) — тоже.
// Клик [⛶] раскладку не читает (LoAF plan-open): план выбирается по полям, холст меряет ResizeObserver после открытия.
// Открытие — параметр визита plan_zoom (80 §80.14) событием `param`. Легенда номеров в кружках — строки экспликации
// страницы (или списка номеров черновика) уровня клона: при 250 % номера остаются номерами (ревью r1 mobile P1-7).
import { ARROW, STEP, ZERO, bound, fit, pan, pinch, tap2, wheelK, zoomAt, zoomText, type Frame, type P, type Zoom } from '../viewer';

const PAD = 16; // поле холста = inset .plan (plans/critical/plan.css)

class PlanViewer extends HTMLElement {
  #ac?: AbortController;
  connectedCallback() {
    const ac = (this.#ac = new AbortController());
    const on = (el: EventTarget, ev: string, fn: (e: never) => void, passive = true) =>
      el.addEventListener(ev, fn as EventListener, { signal: ac.signal, passive });
    const dlg = this.querySelector('dialog') as HTMLDialogElement;
    const cv = dlg.querySelector('.viewer__canvas') as HTMLElement;
    const st = cv.firstElementChild as HTMLElement;
    const out = dlg.querySelector('output') as HTMLOutputElement;
    const lg = dlg.querySelector('.viewer__lg') as HTMLElement;
    const hero = this.querySelector('.lot-plan__view') as HTMLElement;
    const check = (root: Element, n: string) => root.querySelector<HTMLInputElement>(`input[name="${n}"]`);
    let z: Zoom = ZERO;
    let f: Frame = { W: 1, H: 1, w: 1, h: 1 };
    let aspect = 1;
    let raf = 0;
    let pushed = false;
    let tap = { t: 0, x: 0, y: 0 };
    let moved = 0;
    let idle = 0;
    const pts = new Map<number, P>();

    const draw = () => {
      raf = 0;
      st.style.transform = `translate(${z.x}px,${z.y}px) scale(${z.s})`;
      // масштаб ≥ 2 — флаг для plans: названия помещений вместо номеров (ревью r1 mobile P1-7; контейнер plan под transform
      // ширину не меняет, --plan-k не знает о зуме)
      st.classList.toggle('is-near', z.s >= 2);
    };
    const set = (n: Zoom, anim = false, free = false) => {
      z = free ? n : bound(n, f);
      st.classList.toggle('is-animating', anim);
      raf ||= requestAnimationFrame(draw);
      if (!free) out.value = zoomText(z.s);
    };
    const at = (e: { clientX: number; clientY: number }): P => {
      const r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
    };
    const measure = () => {
      f = fit(cv.clientWidth - 2 * PAD, cv.clientHeight - 2 * PAD, aspect);
      f = { ...f, W: cv.clientWidth, H: cv.clientHeight };
    };
    // клон видимого плана (уровень и сторону задают поля hero): id и ссылки url(#…) — с префиксом z-
    const level = () => hero.querySelector<HTMLInputElement>('input[name="plan-lvl"]:checked')?.value ?? '1';
    const load = () => {
      // «Зеркально» — CSS того же плана (plan.css): клон внутри той же .plan-view отражается так же
      const src = (hero.querySelector(`.lot-plan__lvl--${level()}`) ?? hero).querySelector<SVGSVGElement>('svg.plan');
      if (!src) return;
      const c = src.cloneNode(true) as SVGSVGElement;
      for (const el of [c, ...c.querySelectorAll('*')])
        for (const a of [...el.attributes])
          if (a.name === 'id' || a.name === 'aria-labelledby') el.setAttribute(a.name, `z-${a.value}`);
          else if (a.value.includes('url(#')) el.setAttribute(a.name, a.value.replaceAll('url(#', 'url(#z-'));
      st.replaceChildren(c);
      const t = document.querySelector<HTMLTableElement>('.lot-expl, .lot-marks:not(.viewer__lg)');
      const rows = t?.querySelector('.lot-expl__lvl') ? t.tBodies[+level() - 1] : t;
      lg.replaceChildren(
        ...[...(rows?.querySelectorAll('.lot-expl__n:not(.lot-expl__n--none)') ?? [])].map((n) => {
          const li = document.createElement('li');
          li.append(...(n.parentNode as Element).cloneNode(true).childNodes);
          return li;
        }),
      );
      lg.hidden = !lg.childElementCount;
      const vb = c.viewBox.baseVal;
      aspect = vb.width / vb.height || 1;
      for (const b of dlg.querySelectorAll('button[aria-pressed]')) {
        const v = b.getAttribute('value') ?? '';
        b.setAttribute('aria-pressed', String(v === `l${level()}` || !!check(hero, `plan-${v}`)?.checked));
      }
      if (dlg.open) measure(); // закрытый диалог меряет ResizeObserver при открытии
      set(ZERO);
    };

    on(this, 'click', (e: MouseEvent) => {
      const b = (e.target as Element).closest<HTMLButtonElement>('button');
      if (!b) return;
      if (b.getAttribute('commandfor') === 'plan-viewer' && b.getAttribute('command') === 'show-modal') {
        load();
        history.pushState({ planViewer: 1 }, '');
        pushed = true;
        document.dispatchEvent(new CustomEvent('param', { detail: { name: 'plan_zoom', value: location.pathname } }));
      } else if (b.value === 'in' || b.value === 'out') set(zoomAt(z, b.value === 'in' ? STEP : 1 / STEP), true);
      else if (b.value === 'reset') set(ZERO, true);
      else if (/^l\d$/.test(b.value)) {
        const r = hero.querySelector<HTMLInputElement>(`input[name="plan-lvl"][value="${b.value.slice(1)}"]`);
        if (r) {
          r.checked = true;
          load();
        }
      } else if (b.value === 'furn' || b.value === 'dims') {
        // слои клона ведут чекбоксы hero: вьюер — внутри той же .plan-view (plans/critical/plan.css, :has())
        const i = check(hero, `plan-${b.value}`);
        if (i) b.setAttribute('aria-pressed', String((i.checked = !i.checked)));
      }
    });
    on(dlg, 'close', () => {
      st.replaceChildren();
      z = ZERO;
      if (pushed) {
        pushed = false;
        history.back();
      }
    });
    on(window, 'popstate', () => {
      if (dlg.open) {
        pushed = false;
        dlg.close();
      }
    });
    on(st, 'transitionend', () => st.classList.remove('is-animating'));
    new ResizeObserver(() => dlg.open && (measure(), set(z))).observe(cv);

    // жесты: один указатель при s > 1 — сдвиг, два — пинч; за границей — возврат по окончании
    const gesture = () => {
      clearTimeout(idle);
      st.style.willChange = 'transform';
    };
    on(cv, 'pointerdown', (e: PointerEvent) => {
      cv.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, at(e));
      moved = 0;
      gesture();
    });
    on(cv, 'pointermove', (e: PointerEvent) => {
      const p0 = pts.get(e.pointerId);
      if (!p0) return;
      const p1 = at(e);
      const other = [...pts].find(([id]) => id !== e.pointerId)?.[1];
      moved += Math.hypot(p1.x - p0.x, p1.y - p0.y);
      pts.set(e.pointerId, p1);
      if (other) set(pinch(z, p0, other, p1, other), false, true);
      else if (z.s > 1) set(pan(z, p1.x - p0.x, p1.y - p0.y), false, true);
    });
    const end = (e: PointerEvent) => {
      if (!pts.delete(e.pointerId) || pts.size) return;
      const p = at(e);
      if (moved < 10) {
        const dbl = e.timeStamp - tap.t < 300 && Math.hypot(p.x - tap.x, p.y - tap.y) <= 24;
        tap = dbl ? { t: 0, x: 0, y: 0 } : { t: e.timeStamp, ...p };
        if (dbl) return set(tap2(z, p.x, p.y), true);
      }
      set(z, true);
      idle = window.setTimeout(() => (st.style.willChange = ''), 150);
    };
    on(cv, 'pointerup', end);
    on(cv, 'pointercancel', end);
    on(
      cv,
      'wheel',
      (e: WheelEvent) => {
        e.preventDefault();
        const p = at(e);
        set(zoomAt(z, wheelK(e.deltaY), p.x, p.y));
      },
      false,
    );
    on(
      cv,
      'keydown',
      (e: KeyboardEvent) => {
        const k = e.key;
        const d = { ArrowLeft: [ARROW, 0], ArrowRight: [-ARROW, 0], ArrowUp: [0, ARROW], ArrowDown: [0, -ARROW] }[k];
        if (d) set(pan(z, d[0] as number, d[1] as number), true);
        else if (k === '+' || k === '=' || k === '-' || k === '−') set(zoomAt(z, k === '+' || k === '=' ? STEP : 1 / STEP), true);
        else if (k === '0') set(ZERO, true);
        else return;
        e.preventDefault();
      },
      false,
    );
    on(document, 'gesturestart', (e: Event) => dlg.open && e.preventDefault(), false); // Safari: свой зум страницы
  }
  disconnectedCallback() {
    this.#ac?.abort();
  }
}
customElements.define('plan-viewer', PlanViewer);
