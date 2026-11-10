// <quiz-flow> (§7.3 Ж, intent, ≤ 6 КБ br + JSON; 80 §80.10, 40 §40.7.6, D52, D91 п. 3): квиз в #quiz. Вопрос на экран
// (клон <template id="tpl-quiz-step"> по quiz.config.ts), «Шаг N из M» + <progress>, фокус на <legend>, автопереход
// 250 мс только после выбора указателем (3.2.2), с клавиатуры — «Далее». Ответы — в quiz.v1 после каждого выбора
// (under7 — только в памяти), повторное открытие — «Продолжить с шага N» или готовый результат. #podbor в адресе:
// открытие — pushState, «Назад» закрывает. Подбор и результат — вторая ступень: чанк result.ts (match(), слоты
// карточки) с catalog.<hash>.json грузится на шаге бюджета (4-й) — к результату он готов, а открытие квиза стоит
// только острова (ревью r1 perf P0-1); «Подбираем…» — скелетоном, сбой или 8 с — «Не получилось подобрать.» +
// [Открыть каталог]. «Шаг N из M»: 3а «Дети» — тем же номером, что «Как покупать» (M не прыгает). Ответ шага 1 из
// B17 (кнопка с value) — квиз сразу на шаге 2. Цели — DOM-событиями (их слушает lib/metrika.ts после согласия).
// import() — через функцию-«шлюз», у чанка нет общих с островом модулей (см. result.ts).
import { QT, answered, apply, catalogQuery, stepsFor, summary, valuesOf, type Group, type QuizData } from '../quiz.config';
import { fav, lsSet, readQuiz, type QuizAnswers, type QuizState } from '~/lib/storage';
import type { Data, RenderOut } from '../result';
import type { LotHrefs } from '../card';

interface Cfg extends QuizData {
  src: string;
  /** /kvartiry/ и /izbrannoe/ (url.* на сборке) */
  cat: string;
  fav: string;
  hrefs: LotHrefs;
  vip: number;
  zhk: Record<string, [number, number, number]>;
  vlStart?: string;
}

const AUTO_MS = 250;
const HASH = '#podbor';
const mod = () => import('../result');
const sub = (s: string, o: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(o[k] ?? ''));
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (text) e.textContent = text;
  return e;
}
/** Заголовок экрана — цель фокуса */
const head = (text: string, cls = 'quiz-res__h') => Object.assign(el('h2', cls, text), { tabIndex: -1 });
const emit = (type: 'goal' | 'param', detail: object) => document.dispatchEvent(new CustomEvent(type, { detail }));

class QuizFlow extends HTMLElement {
  #cfg!: Cfg;
  #dlg!: HTMLDialogElement;
  #body!: HTMLElement;
  #foot!: HTMLElement;
  #nav!: HTMLElement;
  #next!: HTMLButtonElement;
  #a: QuizAnswers = {};
  #under7?: boolean;
  #prog: QuizState['prog'] = null;
  #ix = 0;
  #done = false;
  #shown = false;
  #started = false;
  #pushed = false;
  #ptr = false;
  #timer = 0;
  #place = 'page';
  #zhk?: string;
  /** Ответ шага 1 с кнопки B17 */
  #who?: string;
  #data?: Promise<Data>;
  #ready = false;
  #res?: RenderOut;

  connectedCallback() {
    this.#cfg = JSON.parse(this.dataset.json ?? '{}') as Cfg;
    this.#dlg = this.closest('dialog')!;
    this.#body = this.querySelector('.quiz__body')!;
    this.#foot = this.querySelector('.quiz__foot')!;
    this.#nav = this.querySelector('.quiz__nav')!;
    this.#next = this.querySelector('.quiz__next')!;
    this.#dlg.addEventListener('toggle', (e) => ((e as ToggleEvent).newState === 'open' ? this.#open() : this.#closed()));
    // место и ЖК контекста (QuizCard: data-ctx {zhk}) — у кнопки, открывшей квиз
    document.addEventListener(
      'click',
      (e) => {
        const b = (e.target as Element).closest?.<HTMLElement>('[commandfor="quiz"][command="show-modal"]');
        if (!b) return;
        this.#place = b.closest<HTMLElement>('[data-place]')?.dataset.place ?? 'page';
        this.#who = (b as HTMLButtonElement).value || undefined;
        try {
          this.#zhk = (JSON.parse(b.dataset.ctx ?? '{}') as { zhk?: string }).zhk;
        } catch {}
      },
      true,
    );
    this.addEventListener('pointerdown', () => (this.#ptr = true), true);
    this.addEventListener('keydown', () => (this.#ptr = false), true);
    this.addEventListener('change', (e) => this.#change(e.target as HTMLInputElement));
    this.addEventListener('click', (e) => this.#click(e));
    addEventListener('popstate', () => {
      if (this.#dlg.open && location.hash !== HASH) {
        this.#pushed = false;
        this.#dlg.close();
      }
    });
    addEventListener('hashchange', () => location.hash === HASH && !this.#dlg.open && this.#dlg.showModal());
    if (this.#dlg.open) this.#open();
    else if (location.hash === HASH) this.#dlg.showModal();
  }

  /** Чанк подбора и catalog.json — один раз; сбой — повтор при следующем запросе */
  #load(): Promise<Data> {
    this.#data ??= mod()
      .then((m) => m.load(this.#cfg.src))
      .then((d) => ((this.#ready = true), d));
    this.#data.catch(() => (this.#data = undefined));
    return this.#data;
  }

  #open() {
    if (location.hash !== HASH) {
      history.pushState(history.state, '', HASH);
      this.#pushed = true;
    }
    const who = this.#who;
    this.#who = undefined;
    if (who) return this.#start(who);
    if (this.#shown) return this.#focus();
    this.#shown = true;
    const s = readQuiz();
    if (!s) return this.#go(0);
    [this.#a, this.#prog, this.#ix] = [s.answers, s.prog ?? null, s.step];
    if (s.done) return void this.#result();
    if (s.step > 0) return this.#resume(s.step);
    this.#go(0);
  }

  /** B17: ответ шага 1 уже выбран — сразу шаг 2 (прочие ответы сохраняются) */
  #start(who: string) {
    this.#shown = true;
    const s = readQuiz();
    if (s && !this.#started) [this.#a, this.#prog] = [s.answers, s.prog ?? null];
    this.#a = apply(this.#steps()[0]!, this.#a, 'who', [who]);
    if (!this.#started) {
      this.#started = true;
      emit('goal', { name: 'quiz_start', params: { place: this.#place } });
    }
    this.#go(1);
  }

  #closed() {
    clearTimeout(this.#timer);
    if (this.#pushed) {
      this.#pushed = false;
      history.back();
    } else if (location.hash === HASH) history.replaceState(history.state, '', location.pathname + location.search);
  }

  #steps() {
    return stepsFor(this.#a, this.#cfg);
  }

  #save() {
    lsSet('quiz.v1', { v: 1, ts: Date.now(), step: this.#ix, answers: this.#a, prog: this.#prog, done: this.#done } satisfies QuizState);
  }

  /** Экран: тело, низ (навигация шага или кнопки заявки), прогресс; прокрутка вверх, фокус на заголовок */
  #show(node: Element, steps?: [number, number], foot?: Element) {
    this.#body.replaceChildren(node);
    this.#body.scrollTop = 0;
    const f = steps ? this.#nav : foot;
    if (f) this.#foot.replaceChildren(f);
    this.#foot.hidden = !f;
    const prog = this.querySelector<HTMLElement>('.quiz__prog')!;
    prog.hidden = !steps;
    if (steps) {
      const [n, N] = steps;
      prog.querySelector('.quiz__n')!.textContent = sub(QT.step, { n, N });
      const p = prog.querySelector('progress')!;
      [p.max, p.value] = [N, n];
      const bar = prog.querySelector('.quiz__bar')!;
      while (bar.children.length < N) bar.append(el('i', ''));
      while (bar.children.length > N) bar.lastElementChild!.remove();
      [...bar.children].forEach((x, i) => x.classList.toggle('is-on', i < n));
    }
    this.#focus();
  }

  #focus() {
    this.#body.querySelector<HTMLElement>('[tabindex="-1"]')?.focus({ preventScroll: true });
  }

  /** Группа ответов из прототипа шага: радио или флажки (до max) */
  #group(g: Group, vals: readonly string[], cls: string): HTMLFieldSetElement {
    const tpl = document.getElementById('tpl-quiz-step') as HTMLTemplateElement;
    const fs = tpl.content.firstElementChild!.cloneNode(true) as HTMLFieldSetElement;
    fs.classList.add(cls);
    fs.querySelector('legend')!.textContent = g.q;
    const hint = fs.querySelector('.quiz-step__hint')!;
    if (g.hint) {
      hint.textContent = g.hint;
      hint.id = `quiz-hint-${g.name}`;
      fs.setAttribute('aria-describedby', hint.id);
    } else hint.remove();
    const box = fs.querySelector('.quiz-step__opts')!;
    const proto = box.firstElementChild!;
    proto.remove();
    for (const o of g.opts) {
      const l = proto.cloneNode(true) as HTMLLabelElement;
      const i = l.querySelector('input')!;
      [i.type, i.name, i.value, i.checked] = [g.max ? 'checkbox' : 'radio', g.name, o.v, vals.includes(o.v)];
      l.querySelector('span')!.textContent = o.t;
      box.append(l);
    }
    if (g.max) this.#limit(box, g.max);
    return fs;
  }

  /** «До трёх»: остальные флажки недоступны, пока выбрано max */
  #limit(box: Element, max: number) {
    const all = [...box.querySelectorAll('input')];
    const full = all.filter((i) => i.checked).length >= max;
    all.forEach((i) => (i.disabled = full && !i.checked));
  }

  #go(ix: number) {
    clearTimeout(this.#timer);
    this.#done = false;
    const steps = this.#steps();
    this.#ix = Math.max(0, Math.min(ix, steps.length - 1));
    const s = steps[this.#ix]!;
    const vals = valuesOf(s, this.#a, this.#under7);
    const fs = this.#group(s, vals, `quiz-step--${s.id}`);
    if (s.sub) {
      fs.append(this.#group(s.sub, vals.slice(1), 'quiz-step--sub'));
      const note = el('p', 'quiz-step__note', QT.noFamily);
      note.setAttribute('role', 'status');
      note.hidden = this.#under7 !== false;
      fs.append(note);
    }
    // «Шаг N из M»: 3а — номером «Как покупать», M — без 3а (знаменатель не прыгает при pay=family)
    const main = steps.filter((x) => x.id !== 'family');
    const n = main.indexOf(s.id === 'family' ? steps[this.#ix - 1]! : s);
    this.#show(fs, [n + 1, main.length]);
    if (this.#ix >= steps.findIndex((x) => x.id === 'budget')) void this.#load().catch(() => {}); // вторая ступень заранее
    this.#nav.querySelector<HTMLElement>('.quiz__back')!.hidden = this.#ix === 0;
    this.#next.textContent = this.#ix === steps.length - 1 ? QT.show : QT.next;
    this.#next.disabled = !answered(s, this.#a, this.#under7);
    if (Object.keys(this.#a).length) this.#save(); // шаг — для «Продолжить с шага N» после перезагрузки
  }

  #resume(step: number) {
    const box = el('div', 'quiz-step');
    const acts = el('p', 'quiz-step__acts');
    acts.append(
      this.#btn('btn--primary quiz__resume', sub(QT.resume, { n: step + 1 })),
      this.#btn('btn--tertiary quiz-res__restart', QT.restart),
    );
    box.append(head(QT.resumeH, 'quiz-step__q'), el('p', 'quiz-step__hint', summary(this.#a).join(' · ')), acts);
    this.#show(box);
  }

  #btn(cls: string, text: string) {
    return Object.assign(el('button', `btn ${cls}`, text), { type: 'button' });
  }

  #change(t: HTMLInputElement) {
    if (!t.closest?.('.quiz-step') || !t.name) return;
    const s = this.#steps()[this.#ix]!;
    if (t.name === 'under7') {
      this.#under7 = t.value === '1';
      this.querySelector<HTMLElement>('.quiz-step__note')!.hidden = this.#under7;
    } else {
      const vals = [...this.querySelectorAll<HTMLInputElement>(`input[name="${t.name}"]:checked`)].map((i) => i.value);
      this.#a = apply(s, this.#a, t.name, vals);
      if (s.max) this.#limit(t.closest('.quiz-step__opts')!, s.max);
    }
    if (!this.#started) {
      this.#started = true;
      emit('goal', { name: 'quiz_start', params: { place: this.#place } });
    }
    this.#save();
    const ok = answered(s, this.#a, this.#under7);
    this.#next.disabled = !ok;
    clearTimeout(this.#timer);
    if (ok && this.#ptr && t.type === 'radio' && !s.sub) this.#timer = window.setTimeout(() => this.#forward(), AUTO_MS);
  }

  #forward() {
    const steps = this.#steps();
    const s = steps[this.#ix]!;
    if (!answered(s, this.#a, this.#under7)) return;
    emit('param', { name: 'quiz_step', value: { n: this.#ix + 1, id: s.id } });
    if (this.#ix < steps.length - 1) return this.#go(this.#ix + 1);
    void this.#result();
  }

  #click(e: Event) {
    const t = e.target as Element;
    // [Ещё N в каталоге]: query — по клику ([param-href]: внутренних ссылок с «?» нет)
    const cat = t.closest?.<HTMLAnchorElement>('a.quiz-res__cat[data-json]');
    if (cat) {
      e.preventDefault();
      return location.assign(`${cat.href}?${JSON.parse(cat.dataset.json!) as string}`);
    }
    const b = t.closest?.('button');
    const c = b?.classList;
    if (!c) return;
    if (c.contains('quiz__next')) this.#forward();
    else if (c.contains('quiz__back')) this.#go(this.#ix - 1);
    else if (c.contains('quiz__resume')) this.#go(this.#ix);
    else if (c.contains('quiz-res__edit')) this.#go(0);
    else if (c.contains('quiz-res__restart')) {
      [this.#a, this.#under7, this.#prog] = [{}, undefined, null];
      this.#go(0);
      this.#save();
    } else if (c.contains('quiz-res__retry')) void this.#result();
    else if (c.contains('quiz-res__fav')) {
      // ♡ подборки: fav.v1 полон — так и пишем, кнопка остаётся (ревью r1 spec P2-5)
      const full = (this.#res?.fav ?? []).map((f) => fav.add({ ...f, t: Date.now() })).includes('full');
      b!.disabled = !full;
      this.#status(full ? QT.full : QT.saved);
    } else if (c.contains('quiz-res__share')) this.#share();
    else if (c.contains('quiz-res__copy'))
      void navigator.clipboard?.writeText(this.#link()).then(
        () => this.#status(QT.copied),
        () => this.#status(QT.copyFail),
      );
  }

  async #result() {
    this.#done = true;
    this.#save();
    if (!this.#ready) {
      const box = el('div', 'quiz-res');
      box.setAttribute('aria-busy', 'true');
      const list = el('ol', 'quiz-res__list');
      for (let i = 0; i < 6; i++) list.append(el('li', 'quiz-card quiz-card--skel skel'));
      box.append(head(QT.loading), list);
      this.#show(box);
    }
    try {
      const [m, d] = await Promise.all([mod(), this.#load()]);
      const cfg = this.#cfg;
      const res = (this.#res = m.render({
        d,
        a: this.#a,
        under7: this.#under7,
        zhk: cfg.zhk,
        vip: cfg.vip,
        context: this.#zhk,
        answers: summary(this.#a),
        query: new URLSearchParams(catalogQuery(this.#a, this.#zhk)).toString(),
        cat: cfg.cat,
        hrefs: cfg.hrefs,
        vlStart: cfg.vlStart,
      }));
      if (res.prog !== undefined) this.#prog = res.prog;
      this.#save();
      this.#show(res.root, undefined, res.acts);
      const r = res.r;
      emit('goal', { name: 'quiz_result_view', params: { count: r.count, vip: r.vip, relaxed: r.relaxed.length > 0 } });
    } catch {
      const box = el('div', 'quiz-res');
      const acts = el('p', 'quiz-step__acts');
      acts.append(
        Object.assign(el('a', 'btn btn--primary', QT.open), { href: this.#cfg.cat }),
        this.#btn('btn--tertiary quiz-res__retry', QT.retry),
      );
      box.append(head(QT.error), acts);
      this.#show(box);
    }
  }

  /** /izbrannoe/?ids=… подборки */
  #link() {
    const ids = (this.#res?.fav ?? []).map((f) => f.id.replace('-', '/'));
    return `${location.origin}${this.#cfg.fav}?ids=${ids.join(',')}`;
  }

  /** «Отправить близким» (80 §80.9): navigator.share, иначе — «Скопировать ссылку», Telegram, ВКонтакте (шаринг) */
  #share() {
    const u = this.#link();
    if (navigator.share) return void navigator.share({ url: u, title: 'Подборка квартир' }).catch(() => {});
    const box = this.querySelector<HTMLElement>('.quiz-res__sh');
    if (!box) return;
    box.querySelectorAll('a').forEach((a) => (a.href = `${a.href.split('?')[0]}?url=${encodeURIComponent(u)}`));
    box.hidden = false;
    box.querySelector('button')?.focus();
  }

  #status(text: string) {
    const s = this.querySelector('.quiz-res__status');
    if (s) s.textContent = text;
  }
}

customElements.define('quiz-flow', QuizFlow);
