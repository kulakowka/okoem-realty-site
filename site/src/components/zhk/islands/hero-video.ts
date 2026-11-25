// Остров <hero-video> (§7.3 Ж, 40 §40.9.2–40.9.3, D39): V1 на T01 — только ≥ 64em (data-media у загрузчика L1), только
// по клику ▶, ≤ 0,9 КБ br. Источники — в <template> (до клика 0 запросов); браузер берёт первый <source> по canPlayType.
// Автомат idle → playing → ended → playing: 3 цикла → кроссфейд в <picture> (FADE = --dur-5), затем pause().
// Не предлагается при reduce, saveData и 2g/3g; сбой play() — кнопка прячется. Цель video_play — один раз.
// Цель — событием `goal` без импорта layout/frame/goal: общий модуль с каркасом Rollup выносит в отдельный чанк,
// и L2 frame растёт сверх D107 (ревью r3 perf P0-1); форма события — та же (frame/goal.ts, lib/metrika.ts).

const FADE = 0.6; // = --dur-5 (40 §40.2): JS токены не читает

customElements.define(
  'hero-video',
  class HeroVideo extends HTMLElement {
    #ac = new AbortController();

    connectedCallback() {
      const v = this.querySelector('video');
      const b = this.querySelector('button');
      const t = this.querySelector('template');
      const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
      const rm = matchMedia('(prefers-reduced-motion: reduce)');
      if (!v || !b || !t || rm.matches || c?.saveData || /2g|3g/.test(c?.effectiveType ?? '')) return;
      const on = <E extends Event>(el: EventTarget, ev: string, f: (e: E) => void) =>
        el.addEventListener(ev, f as EventListener, { signal: this.#ac.signal });
      let state: 'idle' | 'playing' | 'ended' = 'idle';
      let cycle = 0;
      let last = 0;
      let sent = false;
      const end = (now = false) => {
        if (state !== 'playing') return;
        state = 'ended';
        this.classList.remove('is-on');
        b.setAttribute('aria-pressed', 'false');
        setTimeout(() => v.pause(), now ? 0 : FADE * 1000 + 50);
      };
      const off = () => {
        end(true);
        b.hidden = true;
      };
      const start = () => {
        if (!v.firstElementChild) v.append(t.content.cloneNode(true));
        state = 'playing';
        cycle = 0;
        last = 0;
        v.loop = true;
        v.currentTime = 0;
        b.setAttribute('aria-pressed', 'true');
        v.play().catch(off);
      };
      on(b, 'click', () => (state === 'playing' ? end() : start()));
      on(v, 'playing', () => {
        this.classList.add('is-on'); // кроссфейд — с первого кадра, не с клика
        if (!sent) {
          sent = true;
          document.dispatchEvent(new CustomEvent('goal', { detail: { name: 'video_play', params: { id: 'V1' } } }));
        }
      });
      on(v, 'timeupdate', () => {
        const x = v.currentTime;
        if (x + 1 < last && ++cycle === 2) v.loop = false; // скачок назад — новый цикл; в начале 3-го петля снимается
        last = x;
        if (cycle >= 2 && x >= v.duration - FADE) end();
      });
      on(v, 'ended', () => end());
      on<PageTransitionEvent>(window, 'pageshow', (e) => e.persisted && end(true));
      on(rm, 'change', () => rm.matches && off());
      b.hidden = false;
    }

    disconnectedCallback() {
      this.#ac.abort();
    }
  },
);
