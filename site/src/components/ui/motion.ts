// L3 motion (40 §40.6.2, ≤ 0,8 КБ br; порт блока «A1 Reveal» motion.ts «Сажени»): frame импортирует его при [data-reveal]
// и prefers-reduced-motion: no-preference. Первый вызов IO классифицирует: пересекающее вьюпорт статично навсегда,
// прочему — .reveal-on; второй IO (−12 % снизу) ставит .is-in. У frame — после decode() картинки, не дольше 800 мс.
// motion-ready ставит frame (40 §40.4 п. 4); видео, активный шаг и счётчики лент «Сажени» не переносим.
// Кадр под шторкой (picture сдвинут в overflow: clip) ленивая загрузка считает невидимым и не запрашивает до .is-in —
// третий IO за 1 250 px (порог lazy Chrome на 4G) ставит его img eager: картинка приходит к открытию шторки, и в
// горизонтальной ленте — тоже.
const els = document.querySelectorAll<HTMLElement>('[data-reveal]:not(.reveal-on)');
if (els.length && 'IntersectionObserver' in window) {
  const show = new IntersectionObserver(
    (list) =>
      list.forEach((e) => {
        if (!e.isIntersecting) return;
        show.unobserve(e.target);
        const el = e.target as HTMLElement;
        const img = el.dataset.reveal === 'frame' ? el.querySelector('img') : null;
        if (!img) return el.classList.add('is-in');
        void Promise.race([img.decode().catch(() => {}), new Promise((r) => setTimeout(r, 800))]).then(() => el.classList.add('is-in'));
      }),
    { rootMargin: '0px 0px -12% 0px' },
  );
  const near = new IntersectionObserver(
    (list) =>
      list.forEach((e) => {
        if (!e.isIntersecting) return;
        near.unobserve(e.target);
        const img = e.target.querySelector('img');
        if (img) img.loading = 'eager';
      }),
    // scrollMargin — запас и у промежуточных лент со своей прокруткой (.u-track, .zhk-trio < 37.5em): кадры 3–4 ряда
    // иначе не запрашивались до свайпа (Chrome ≥ 120; Safari — как раньше; ревью complex r2 perf, core r3 п. 27)
    { rootMargin: '1250px 0px', scrollMargin: '0px 100%' } as IntersectionObserverInit,
  );
  const first = new IntersectionObserver((list) =>
    list.forEach((e) => {
      first.unobserve(e.target);
      if (e.isIntersecting) return;
      e.target.classList.add('reveal-on');
      show.observe(e.target);
      if ((e.target as HTMLElement).dataset.reveal === 'frame') near.observe(e.target);
    }),
  );
  els.forEach((el) => first.observe(el));
}

export {};
