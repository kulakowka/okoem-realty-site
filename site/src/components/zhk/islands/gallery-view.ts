// <gallery-view> — лайтбокс T13 (§7.3 Ж: intent, ≤ 1,5 КБ br; 40 §40.7.7, 30 §30.13.3). SSR: сетка кнопок-кадров
// .gal__btn и <template> с <dialog class="gal__dlg"> (лента мастеров 1440/2560, ‹ ›, ✕ — form[method=dialog],
// «3 / 12» на экране, «Фото 3 из 12» — aria-label и текст живой области, D134 п. 8); атрибутов вне §7.3 Е нет — кадр по порядку кнопки, рубрика — класс gal__slide--{id}. По клику — клон
// внутрь острова (верхний слой, хук qa «gallery-view dialog[open]»), showModal(), кадр — в начало ленты сразу; клики
// и клавиши всплывают к острову; ‹ › — scrollIntoView (smooth только при no-preference), ← → с
// клавиатуры, счётчик — IO в ленте, порог 0,6. Рубрика чипов (:checked) — только её кадры. Pinch нативный, автопрокрутки
// нет; фокус после закрытия возвращает сам <dialog>. Ранний клик до define повторяет L1 (boot.ts).
const motionOK = () => matchMedia('(prefers-reduced-motion: no-preference)').matches;

class GalleryView extends HTMLElement {
  private dlg?: HTMLDialogElement;
  private count?: HTMLElement;
  private items: HTMLElement[] = [];
  private cur = 0;

  connectedCallback() {
    this.addEventListener('click', this);
    this.addEventListener('keydown', this);
  }

  handleEvent(e: Event) {
    const t = e.target as Element;
    if (e.type === 'keydown') {
      if (!this.dlg?.open) return;
      const k = (e as KeyboardEvent).key;
      if (k !== 'ArrowLeft' && k !== 'ArrowRight') return;
      e.preventDefault();
      this.go(this.cur + (k === 'ArrowLeft' ? -1 : 1));
      return;
    }
    const nav = t.closest('.gal__nav');
    if (nav) return this.go(this.cur + (nav.classList.contains('gal__nav--prev') ? -1 : 1));
    const btn = t.closest('.gal__btn');
    if (btn && this.contains(btn)) this.open([...this.querySelectorAll('.gal__btn')].indexOf(btn));
  }

  private build(): HTMLDialogElement {
    const src = this.querySelector('template')?.content.firstElementChild;
    if (!src) throw new Error('[gallery-view] нет <template> с <dialog>');
    const dlg = src.cloneNode(true) as HTMLDialogElement;
    this.append(dlg);
    const track = dlg.querySelector('ul')!;
    this.count = dlg.querySelector<HTMLElement>('[role=status]')!;
    const io = new IntersectionObserver(
      (es) => {
        for (const x of es) if (x.isIntersecting) this.mark(this.visible().indexOf(x.target as HTMLElement));
      },
      { root: track, threshold: 0.6 },
    );
    this.items = [...track.children] as HTMLElement[];
    this.items.forEach((x) => io.observe(x));
    return dlg;
  }

  /** Текущий кадр и счётчик: «3 / 12» на экране, «Фото 3 из 12» — имя и текст для чтения */
  private mark(i: number) {
    const n = this.visible().length;
    const c = this.count;
    this.cur = i;
    if (!c) return;
    const t = `Фото ${i + 1} из ${n}`;
    c.ariaLabel = t;
    c.firstElementChild!.textContent = `${i + 1} / ${n}`;
    c.lastElementChild!.textContent = t;
  }

  private visible() {
    return this.items.filter((x) => !x.hidden);
  }

  private open(i: number) {
    const dlg = (this.dlg ??= this.build());
    const r = this.querySelector<HTMLInputElement>('input:checked')?.value ?? 'all';
    for (const x of this.items) x.hidden = r !== 'all' && !x.classList.contains(`gal__slide--${r}`);
    const vis = this.visible();
    const at = Math.max(0, vis.indexOf(this.items[i]!));
    dlg.showModal();
    this.go(at, false);
  }

  private go(i: number, smooth = true) {
    const vis = this.visible();
    if (!vis.length) return;
    this.mark((i + vis.length) % vis.length);
    vis[this.cur]!.scrollIntoView({ behavior: smooth && motionOK() ? 'smooth' : 'auto', inline: 'start', block: 'nearest' });
  }
}

customElements.define('gallery-view', GalleryView);
