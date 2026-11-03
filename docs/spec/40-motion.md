# 40-motion — движение, View Transitions, hero-видео

> **Модуль спецификации, v1.0, 01.11.2026.** Детализирует ядро `SPEC.md` (D38, D39, D43, D45, D46, D65; §3 п. 7, 12, 16, 24; §6.1, §6.2, §6.7). Ядро главнее; вопросы к нему — §40.15.
> «Почему» — 05 §2–4 (принципы, M1–M28, hero), 04 §7.4, §12, §13 (оверлеи, каркасы 1Э, запреты), 07 §4, §8 (острова, VT), 03 §3, §6–9 (слои, выборщик, шахматка, вьюер). Код «Сажени» (`furniture-site/site/src/scripts/{motion,vt,header}.ts`, `styles/base.css`) портируем с правками ниже.
> Метки **MVP / P1 / P2** — у каждой строки. «Зона» — владелец кода по ядру §7.2.

---

## §40.0 Границы

**Здесь:** токены, режимы, 1Э, каталог M1–M28, механизмы, микровзаимодействия, VT, hero-видео V1 с кодированием, браузеры, бюджет, гейты.
**Не здесь:** блоки и Y 1Э — 20-pages; цвета и размеры — 30-design; генерация и композит V1 — 90-media; острова, CSP, `firebase.json`, структура репо — 60-tech; цели — 80-conversion; юр. блоки — 70-legal.

| Зона | Реализует (разделы) |
|---|---|
| core | токены, `motion.ts`, шапка, бар, `<Dialog>`, `<Sheet>`, мега-меню, тост, кнопки, вкладки, VT, `<HorizonMeter>` (§40.2–40.6, §40.8) |
| complex | hero T01/T03 — M3, M4, M21; ZhkCard — M2, M6, морф; галерея; стройка (§40.7.7–40.9) |
| catalog | фильтры, шахматка, вьюер и зум, ♡ ⇄, страница генплана (§40.7.1–40.7.5) |
| plans · buy, convert · media · qa | слои плана и hover генплана (§40.7.3–40.7.4) · калькулятор, квиз, формы (§40.7.6) · кодирование V1 (§40.9.5–40.9.7) · гейты (§40.12) |

Пути файлов — предложение; при расхождении побеждает 60-tech, контракт §40.6.1 остаётся.

---

## §40.1 Принципы и запреты

1. **«Дорого и спокойно»** (05 §2): выход ≈ 70 % входа, одна главная анимация на экран, сдвиг снизу 16 px; бренд-движение — горизонт (M26, M27, M3).
2. **1Э неподвижен** (§40.4).
3. **Анимируем композитное**: `opacity`, `transform`, `translate`, `scale`, `rotate`; исключения — §40.11.2.
4. **Opt-in:** сдвиг, масштаб, поворот, scroll-driven, VT — только в `@media (prefers-reduced-motion: no-preference)`. Состояния (скрыто, выбрано, открыто) — вне этого запроса, переходы — внутри.
5. **Без JS всё видно:** скрытое состояние reveal ставит скрипт.
6. **Данные не анимируем:** цены, «N в продаже», `[data-ad]`, `<Disclaimer>`, H1, формы, таблицы, шахматка, план — сразу.
7. **Массовая смена состояния — мгновенно** (146 ячеек, 24 карточки; INP).

**Запрещено** — список ядра §3 п. 24 и, сверх него (04 §13, 05 §3): Lottie, GIF, AOS, Swiper, marquee, Ken Burns, parallax на мобиле, свой курсор, бесконечные анимации (кроме спиннера и V1 ≤ 3 циклов), пульсация, shake, count-up в MVP, «едущий» индикатор вкладок, `scroll-behavior: smooth`, статический `will-change`, `transition: all`, анимация свойств вне §40.11.2.

Плавный скролл страницы запрещён: `content-visibility: auto` ниже сгиба (07 §8) меняет высоты во время smooth-скролла, якорь промахивается (урок «Сажени»). Программные прокрутки — `behavior: 'auto'`; исключение — лента галереи (§40.7.7).

---

## §40.2 Токены движения

Значения — этот модуль; файл — `src/data/tokens.json` (core), раздел `motion` (`dur.*`, `ease.*`, `stagger`, `revealShift`) → `src/styles/tokens.css`. Литералы `ms` и `cubic-bezier(` вне `tokens.css` — ошибка `[motion-css]` (исключения — §40.12 п. 1).

| Токен | Значение | Где |
|---|---|---|
| `--dur-1` | 120ms | чип, `:active`, поле, выход поповера |
| `--dur-2` | 200ms | цвет, слой плана, поповер, тост, вкладка, выход диалога |
| `--dur-3` | 320ms | вход диалога, бар, шапка, шаг квиза, превью, аккордеон |
| `--dur-4` | 450ms | VT-морф, hover плана |
| `--dur-5` | 600ms | reveal, кроссфейд видео и кадров, M2 на мобиле |
| `--dur-6` | 900ms | M2 на десктопе, M22, M26, M27, hover-зум фото |
| `--dur-sheet` · `--dur-sheet-out` | 360ms · 240ms | шторка |
| `--dur-vt` | 240ms | VT root-fade, группа шапки |
| `--ease-out` | `cubic-bezier(.22,.61,.36,1)` | UI, вход оверлеев |
| `--ease-emph` | `cubic-bezier(.16,1,.3,1)` | reveal, шкалы, морф, hover-зум |
| `--ease-in-out` | `cubic-bezier(.65,0,.35,1)` | кроссфейды, аккордеон |
| `--ease-in` | `cubic-bezier(.55,0,1,.45)` | только выход |
| `--ease-sheet` | `cubic-bezier(.32,.72,0,1)` | шторка, превью |
| `--ease-pop` | `linear(0,.25 8%,.85 20%,1.12 32%,1.04 45%,.99 60%,1)` | ♡, бейдж |
| `--stagger` · `--reveal-shift` | 70ms · 16px | каскад ≤ 3 шагов (≤ 810 мс) · сдвиг reveal |

JS токены не читает: ждёт `transitionend`/`animationend`; единственная константа — `FADE = 0.6 // = --dur-5` в `hero-media.ts`.

---

## §40.3 Режимы

**`reduce`.** Сдвига, масштаба, поворота, scroll-driven и VT нет. Разрешены: цвет ≤ `--dur-2`; fade оверлеев 150 мс linear; мгновенная смена кадров (не движение по WCAG 2.3.3 — §40.15 п. 4). JS проверяет `matchMedia`: reveal не прячет, видео не запрашивается и останавливается при смене режима, зум без анимации, ♡ без pop. Страховка — `base.css`, `@layer utilities` (порт «Сажени»; `transition-duration` не трогаем, иначе гибнут разрешённые fade):
```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important; }
}
```
**Без JS:** `.reveal-on` нет — всё видно; шторки M2 нет; видео и кнопки нет; root-fade VT работает (CSS), морфа нет; диалоги — ядро §3 п. 12.
**Печать** (ядро D63):
```css
@media print {
  *, *::before, *::after { animation: none !important; transition: none !important; }
  .reveal-on, .reveal-on img { opacity: 1 !important; translate: none !important; scale: none !important; }
  .reveal-on :is(.hm-fill, .pg-fill, .hz-line) { transform: none !important; }
  [data-reveal="frame"]::after, .hero__video, [data-video-toggle] { display: none !important; }
}
```
**`forced-colors`:** `[data-reveal="frame"]::after { display: none }`.
**Аудит:** `qa/shot`, `qa/sheet`, axe, `photocontrast.mjs` — с `reducedMotion: 'reduce'` (иначе `.reveal-on` ниже сгиба — `opacity: 0`: axe пропускает узлы, скриншот пуст); LH и `first-screen.mjs` — в `no-preference`.

---

## §40.4 Первый экран и LCP

1. В 1Э при загрузке ничего не движется: нет reveal, шторки, рисования шкал и линий, выезда бара, кроссфейда. Hover и фокус разрешены.
2. **Классификация reveal — первым вызовом IO** (порт «Сажени»): пересекающий вьюпорт при старте `motion.ts` элемент статичен навсегда, остальные получают `.reveal-on`. `getBoundingClientRect` не читаем. Работает при любом моменте запуска каркаса (§40.15 п. 5).
3. LCP-элемент (hero `<img>`, H1, карточка T04/T15, план T07/T08) — без `data-reveal`, начальной `opacity < 1` и перехода `opacity`. В `[data-hero]` и рядом с `[data-lcp]` `data-reveal` запрещён (`[motion-scope]`).
4. Постоянные слои (шапка, бар, «Написать», cookie): состояние до `html.motion-ready` (SSR `has-hero-cta`, первый вызов IO) — без перехода; переходы слоёв — только под `.motion-ready` (два rAF после инициализации каркаса).
5. Cookie (D42) — статично в слоте бара; после ответа fade 150 мс, слот — бару.
6. V1 — только после ввода (§40.9.2); LCP-кандидата не даёт: бокс видео равен боксу картинки, а LCP пишет только кандидат крупнее (05 §4). M3 при `scrollY = 0` — в нуле.

---

## §40.5 Каталог M1–M28

Нумерация — 05 §3. «R · М» — при `reduce` · на < 64em.

| # | Эффект · где | Триггер | Длит. · свойства | Реализация · зона | R · М | Статус |
|---|---|---|---|---|---|---|
| M1 | Reveal: заголовок секции, группа карточек ≤ 4, кадр без шторки | IO: классификация, вход `0 0 −12% 0` | `--dur-5` emph; `opacity` 0→1, `translate` 16→0; каскад `--stagger` | `data-reveal="up…up-3"`, `motion.ts` · core | видно · да | **MVP** |
| M2 | Шторка кадра: ZhkCard T01/T02, крупные кадры T01/T03, ≤ 6 | то же + `Promise.race([img.decode(), 800 мс])` | `--dur-6` (М `--dur-5`) emph; `::after` `scale` 1→(1 0) от верха, `img` 1.08→1 | `data-reveal="frame"` · core CSS, разметка complex | нет · да | **MVP** |
| M3 | Уход hero T01, T03 | `scroll(root)` 0→100vh | `.hero__media` `scale` 1→1.06, плита `translate` 0→−40px | CSS · complex, `@supports` | выкл · выкл | **MVP** |
| M4 | Hero-видео V1, T01 | §40.9 | кроссфейд `--dur-5` in-out | `hero-media.ts` · complex | нет · нет | **MVP** |
| M5 | Parallax ≤ 3 кадров 21:9 | `view()` | `translate` ±6 %, `scale` 1.12 | `data-parallax` | выкл · выкл | P1 |
| M6 | Hover фото-карточек: ZhkCard, акции, новости, подборки | `:hover`/`:focus-within`, `(hover:hover) and (pointer:fine)` | фото `--dur-6` `scale` 1.03; стрелка `--dur-2` 4px | CSS зон | цвет · — | **MVP** |
| M7 | Hover LotCard, карточки T06 | то же | план `--dur-4` `scale` 1.02; стрелка 4px | catalog | цвет · — | **MVP** |
| M8 | VT страниц | навигация | root `--dur-vt`; морф `--dur-4` emph | `base.css`, `vt.ts`, pre-paint · core | выкл · да | **MVP**: root, шапка, «ZhkCard → hero ЖК»; P1 «план → лот» |
| M9 | Count-up KPI | — | — | — | — | P2 |
| M10 | Фильтры T04, T05, T15, T16 | `change`, «Показать N», «Ещё 24» | чип `--dur-1`; новые карточки `--dur-2` `opacity` | catalog | цвет · да | **MVP**; VT выдачи — P1 |
| M11 | «Найдено N», «Показать N» | пересчёт | мгновенно, `role="status"` debounce 400 мс | catalog | — | **MVP**; кроссфейд — P2 |
| M12 | Шахматка T09 | hover, focus, tap, фильтр | ячейки мгновенно; превью `--dur-3` sheet, `translate` 100%→0 | catalog | fade · да | **MVP**; anchor, стояк — P1 |
| M13 | План, вьюер, зум | `aria-pressed`; жесты | слои `--dur-2` `opacity`; кнопки зума `--dur-2` | plans, catalog | мгновенно · pinch | **MVP**; draw размеров — P2 |
| M14 | Генплан, схема этажа: T03, T10, вкладки T08 | hover, focus, hash | `--dur-2` `fill`/`stroke`; панель `opacity` + 8px | plans, catalog | мгновенно · тап | **MVP** |
| M15 | Диалоги, мобильное меню | `command` | вход `--dur-3` out, выход `--dur-2` in; `opacity` + 12px | `<Dialog>` · core | fade · да | **MVP** |
| M16 | Шторки: фильтры, «Написать», бронь, «Ещё» | `command`, `pushState` (03 §2.2) | `--dur-sheet` / `--dur-sheet-out`; снизу 100% или справа 32px + `opacity` | `<Sheet>` · core | fade · да | **MVP**; drag — P1 |
| M17 | Мега-меню, поповеры фильтров и ☎ | hover-intent 150/300 мс (03 §3), клик | вход `--dur-2`, выход `--dur-1`; `opacity` + −8px | core | fade · — | **MVP** |
| M18 | Шапка | скролл | подложка `--dur-2`; скрытие `--dur-3` −100% | `header.ts` · core | не прячется · да | **MVP** |
| M19 | Бар; «Написать» ≥ 64em | `hero-passed`, клавиатура, диалог, превью | показ и скрытие `--dur-3` out; `translate` 100%→0 | `mobilebar.ts` · core | мгновенно · да | **MVP** |
| M20 | Галерея, лайтбокс T13 | клик, свайп | лайтбокс как M15 + `scale` .98; лента scroll-snap | complex | fade · свайп | **MVP**; морф — P1 |
| M21 | Переключатель кадров: «День · Вечер» hero T01 ≥ 64em (если принят `vl-DUSK`); полосы вида лота (если их даёт 20-pages) | `change`; кадр — по `pointerenter`/`focusin` | `--dur-5` (полосы `--dur-3`) in-out `opacity` | `[data-frames]` в `motion.ts` · core | мгновенно · да | **MVP** по данным; «Закат» — P2 |
| M22 | Стройка T11, T24, блоки T01/T03 | IO | `--dur-6` emph, `scaleX` 0→1, каскад ≤ 6 | `data-reveal="bars"` | финал · да | **MVP**; «рендер ↔ реальность» — P2 |
| M23 | Калькулятор, квиз, формы | `input`, шаг | итог мгновенно; шаг `--dur-3` `opacity` + 8px; автопереход 250 мс | buy, convert | мгновенно · да | **MVP** |
| M24 | ♡ ⇄, тост | клик | pop `--dur-3`, `scale` .6→1; тост `--dur-2`/`--dur-1` | catalog, core | без pop · да | **MVP** |
| M25 | Кнопки, ссылки, поля, вкладки, аккордеон | hover, `:active`, клик | `--dur-2`; `:active` `--dur-1` `scale` .98; аккордеон `--dur-3` | core `ui` | цвет · да | **MVP** |
| M26 | `HorizonMeter`: T08 `#gorizont`, блок «Горизонт» T03 | IO | `--dur-6` emph `scaleX` 0→1 | `<HorizonMeter>`, `data-reveal="meter"` · core | финал · да | **MVP** |
| M27 | Линия горизонта: разделители секций (место — 30-design); в hero статична | IO | `--dur-6` emph, 1 px `scaleX` 0→1 слева | `data-reveal="line"` · core | статика · да | **MVP** |
| M28 | «Солнце на плане» | — | — | — | — | P1 (D65) |

**M27 на IO, не на `view()`** (иначе, чем 05 §3 и 04 §13): у линии 1 px фаза `entry` — 1 px прокрутки, `entry 0% entry 40%` срабатывает мгновенно; у нижнего края 1Э линия стояла бы недорисованной. Scroll-driven в MVP — только M3.

---

## §40.6 Общие механизмы (core)

### §40.6.1 Контракт разметки

| Атрибут · класс | Кто | Смысл |
|---|---|---|
| `data-reveal` | SSR, зоны | `up`, `up-1…3` (M1, шаг каскада) · `frame` (M2) · `meter` (M26) · `bars` (M22) · `line` (M27) |
| `.reveal-on` · `.is-in` · `data-hero` | `motion.ts` · complex | спрятан · вошёл · `<section>` hero T01/T03 |
| `data-hero-video` + `data-av1`, `data-h264` · `data-video-toggle` · `.is-video` | complex | `<video>` V1 · кнопка (`hidden` по умолчанию) · видео видно |
| `data-vt` | complex | `card` (ссылка карточки) · `media` (её кадр) · `hero` (кадр hero T03); P1 `plan` |
| `data-frames` · `html.motion-ready` | complex, catalog · `motion.ts` | переключатель M21 · переходы постоянных слоёв разрешены |
| `html.scrolled` · `.header-hidden` | `header.ts` | `scrollY > 8` · шапка спрятана (< 64em) |
| `html.has-hero-cta` · `.hero-passed` · `.hero-gone` | `Base.astro` · `mobilebar.ts` | есть `[data-hero-cta]` · CTA видна < 95 % · ушла вверх (03 §3.1) |
| `html.kbd-open` · `.preview-open` | `mobilebar.ts` · catalog | клавиатура (`visualViewport.height < 0,75 × innerHeight`) · открыто превью ячейки |
| `html[data-hero-tone="dusk"]` · `[data-hero-video="auto|click"]` | `motion.ts` · `Base.astro` | вечерний кадр hero (шапка белая + `--scrim-header`, 04 §5.3) · режим V1 из `PUBLIC_HERO_VIDEO` |

### §40.6.2 `src/components/ui/motion.ts`

≤ 0,8 КБ br, часть каркаса (≤ 6 КБ, ядро §6.1); `initMotion()` вызывается один раз. **Порт блока «A1 Reveal» из `furniture-site/site/src/scripts/motion.ts`** (два IO: `first` без отступа классифицирует — пересекающий вьюпорт пропускает, прочим ставит `.reveal-on` и передаёт `show` с `rootMargin: '0px 0px -12% 0px'`, тот ставит `.is-in` и снимает наблюдение). Правки:
- селектор `[data-reveal]` с любым значением §40.6.1;
- у `data-reveal="frame"` `.is-in` ставится после `Promise.race([img.decode().catch(() => {}), new Promise((r) => setTimeout(r, 800))])`;
- при `reduce` или без IO reveal не запускается вовсе;
- затем `document.querySelectorAll('[data-frames]').forEach(initFrames)` (§40.7.7, работает и при `reduce`) и `requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('motion-ready')))`;
- видео, «активный шаг» и счётчики лент «Сажени» сюда не переносим (видео — §40.9, счётчик ленты — §40.7.7).

### §40.6.3 CSS reveal, шторки, шкал, линий (`src/styles/base.css`)

Скрытое — на `:not(.is-in)`, переход — на `.is-in`: прячется мгновенно (вне экрана), появляется анимированно.

```css
.hm-fill, .pg-fill { transform-box: fill-box; transform-origin: 0 50%; }    /* SVG <rect> */
.hz-line { display: block; block-size: 1px; transform-origin: 0 50%; }      /* цвет — 30-design */
[data-reveal="frame"] { position: relative; overflow: clip; --rv: var(--dur-5); }
@media (min-width: 64em) { [data-reveal="frame"] { --rv: var(--dur-6); } }
@media (forced-colors: active) { [data-reveal="frame"]::after { display: none; } }
@media (prefers-reduced-motion: no-preference) {
  .reveal-on[data-reveal^="up"]:not(.is-in) { opacity: 0; translate: 0 var(--reveal-shift); }
  .reveal-on[data-reveal^="up"].is-in { transition: opacity var(--dur-5) var(--ease-emph), translate var(--dur-5) var(--ease-emph); }
  .reveal-on[data-reveal="up-1"].is-in { transition-delay: var(--stagger); }
  .reveal-on[data-reveal="up-2"].is-in { transition-delay: calc(2 * var(--stagger)); }
  .reveal-on[data-reveal="up-3"].is-in { transition-delay: calc(3 * var(--stagger)); }
  .reveal-on[data-reveal="frame"]::after { content: ""; position: absolute; inset: 0; z-index: 3; pointer-events: none;
    background: var(--section-bg, var(--chalk-50)); transform-origin: 50% 0; }
  .reveal-on[data-reveal="frame"]:not(.is-in) img { scale: 1.08; }
  .reveal-on[data-reveal="frame"].is-in::after { scale: 1 0; transition: scale var(--rv) var(--ease-emph); }
  .reveal-on[data-reveal="frame"].is-in img { transition: scale var(--rv) var(--ease-emph); }
  .reveal-on:is([data-reveal="meter"], [data-reveal="bars"], [data-reveal="line"]):not(.is-in) :is(.hm-fill, .pg-fill, .hz-line) { transform: scaleX(0); }
  .reveal-on.is-in :is(.hm-fill, .pg-fill, .hz-line) { transition: transform var(--dur-6) var(--ease-emph); }
  .reveal-on.is-in :is(.hm-row, .pg-row):nth-child(2) :is(.hm-fill, .pg-fill) { transition-delay: var(--stagger); }
  .reveal-on.is-in :is(.hm-row, .pg-row):nth-child(3) :is(.hm-fill, .pg-fill) { transition-delay: calc(2 * var(--stagger)); }
  .reveal-on.is-in .pg-row:nth-child(n + 4) .pg-fill { transition-delay: calc(3 * var(--stagger)); }
}
```
- **Шкалы без inline `style`** (ядро §3 п. 13): `HorizonMeter` и полосы стройки — SVG `viewBox="0 0 240 8"`, трек `<rect width="240">`, заполнение `<rect class="hm-fill" width="{round(240 × min(km, 15) / 15)}">`; анимируется `scaleX` до готовой ширины. Вариант 05 §3 со `scaleX(var(--k))` не берём (`--k` пришлось бы писать в `style`). Подписи «12 км», «К1 · 72 %» — HTML, статичны.
- Шторка M2 закрывает кадр и плашку «Визуализация · ИИ»; цвет — фон секции `--section-bg` (30-design), иначе `--chalk-50`.
- **`data-reveal` запрещён** (`[motion-scope]`) на и внутри `[data-hero]`, `[data-lcp]`, `h1`, `[data-ad]`, корня `<Disclaimer>`, `[data-price]`, `form`, `table`, `dialog`, шапки, бара, футера. Абзацы — нет: только заголовок секции, карточка, кадр целиком. `frame` — ровно один `img`, ≤ 6 на странице.

### §40.6.4 Шапка M18, бар M19 (`header.ts`, `mobilebar.ts`)

Порт «Сажени»: скролл `passive` + rAF, `scrollY` — только в rAF, layout не читаем; состояния — классы `<html>`.
- `scrolled` — шапка `chalk-50` вместо прозрачной над hero.
- `header-hidden` (< 64em): вниз > 4 px при `y ≥ 200`; снимается вверх > 4 px, при `y < 200`, фокусе в шапке, `dialog[open]`, `:popover-open`. Десктоп не прячется.
- Подменю ЖК (< 64em, 03 §3): по `hero-passed` шапка уезжает, полоса 48 въезжает сверху (обе `--dur-3`); `header-hidden` там не действует.
- Бар скрыт при `has-hero-cta:not(.hero-passed)`, `kbd-open`, `preview-open`, `dialog[open]:modal`; «Написать» ≥ 64em — так же, вход `opacity` + 8px.

```css
@media (max-width: 63.99em) { .header-hidden .site-header { translate: 0 -100%; } }
html:is(.has-hero-cta:not(.hero-passed), .kbd-open, .preview-open, :has(dialog[open]:modal)) .mobile-bar {
  translate: 0 calc(100% + env(safe-area-inset-bottom)); visibility: hidden; }
@media (prefers-reduced-motion: no-preference) {
  .motion-ready .site-header { transition: translate var(--dur-3) var(--ease-out), background-color var(--dur-2) var(--ease-out), color var(--dur-2) var(--ease-out); }
  .motion-ready .mobile-bar { transition: translate var(--dur-3) var(--ease-out), visibility var(--dur-3); }  /* visibility: видим всю дорогу в обе стороны */
}
@media (prefers-reduced-motion: reduce) { .header-hidden .site-header { translate: none; } }   /* бар — мгновенно */
```
`top` у липких слоёв не двигаем — только `translate` (03 §3). `--dock-base`, `--cookie-h` (ядро §7.3 п. 3) `mobilebar.ts` пишет без анимации.

### §40.6.5 Оверлеи

Паттерн: базовое правило несёт полный `transition` (выход), открытое — длительность и кривую входа, `@starting-style` — точку входа; `display` и `overlay` — `allow-discrete`. Где `overlay` нет (Safari, Firefox), выход из top layer мгновенный — допустимо.

| Класс | Что | Точка входа | Вход | Выход |
|---|---|---|---|---|
| `.dlg` | диалог, мобильное меню, лайтбокс | `opacity: 0; translate: 0 12px` (лайтбокс — `scale: .98`) | `--dur-3` out | `--dur-2` in |
| `.sheet` < 37,5em | снизу, 92dvh, радиус 16 | `translate: 0 100%` | `--dur-sheet` sheet | `--dur-sheet-out` in |
| `.sheet` ≥ 37,5em | справа 440 / 560 / 960 (04 §7.4) | `opacity: 0; translate: 32px 0` | то же | то же |
| `::backdrop` | у `.dlg`, `.sheet` | `opacity: 0` | `--dur-3` | `--dur-2` |
| `.mega`, `.pop` | мега-меню (disclosure, `hidden`), поповеры | `opacity: 0; translate: 0 -8px` | `--dur-2` out | `--dur-1` in |
| `.toast` | `popover="manual"`, 6 с, пауза по hover и `focus-within` | `opacity: 0; translate: 0 8px` | `--dur-2` out | `--dur-1` in |

```css
@media (prefers-reduced-motion: no-preference) {
  .dlg { opacity: 0; translate: 0 12px;
    transition: opacity var(--dur-2) var(--ease-in), translate var(--dur-2) var(--ease-in),
                overlay var(--dur-2) allow-discrete, display var(--dur-2) allow-discrete; }
  .dlg[open] { opacity: 1; translate: 0; transition-duration: var(--dur-3); transition-timing-function: var(--ease-out); }
  @starting-style { .dlg[open] { opacity: 0; translate: 0 12px; } }
  /* .sheet, ::backdrop, .mega:not([hidden]) / .mega[hidden], .pop:popover-open, .toast:popover-open — так же по таблице */
}
@media (prefers-reduced-motion: reduce) {
  :is(.dlg, .sheet, .toast, .mega, .pop) { transition: opacity 150ms linear, overlay 150ms allow-discrete, display 150ms allow-discrete; }
  :is(.dlg, .sheet):not([open]), .toast:not(:popover-open) { opacity: 0; }
  @starting-style { :is(.dlg, .sheet)[open], .toast:popover-open { opacity: 0; } }
}
```
- Мега-меню: открыть через 150 мс после `pointerenter`, закрыть через 300 мс после `pointerleave` (03 §3, не 120 из 05); клик и клавиатура — сразу; кадры 4:3 — на первый `pointerenter`/`focusin`.
- В шторках `overscroll-behavior: contain`; фон не скроллится (`html:has(dialog[open]:modal){overflow:hidden}`, 03 §13). Закрытие по «назад» — тот же `close()` и та же анимация.
- Каскада пунктов меню и ручки у шторки нет (жест — P1).

### §40.6.6 Кнопки, ссылки, поля, вкладки, аккордеон (M25)

| Элемент | Переход |
|---|---|
| Кнопка | подложка, цвет, рамка `--dur-2` (всегда); `:active` `scale: .98` `--dur-1` (`no-preference`); Tertiary — стрелка `translate: 4px 0` `--dur-2` |
| Ссылка | `text-decoration-thickness` 1→2 px и цвет `--dur-2` |
| Поле | `border-color` `--dur-1`; ошибка — мгновенно (`triangle-alert` + текст), без shake |
| Загрузка | спиннер 16 `rotate` 1turn 800 мс linear infinite + «Отправляем…» + `aria-busy` (04 §7.1); при `reduce` страховка §40.3 его останавливает |
| Вкладка (APG) | панель `[role="tabpanel"]:not([hidden])` `@starting-style { opacity: 0 }` → 1 за `--dur-2`; индикатор свой у каждой вкладки, не «едет» |
| Аккордеон | шеврон `rotate: 180deg` `--dur-2`; высота — ниже, где есть `::details-content`, иначе мгновенно |

```css
@media (prefers-reduced-motion: no-preference) { @supports selector(::details-content) {
  details { interpolate-size: allow-keywords; }
  details::details-content { block-size: 0; overflow: clip;
    transition: block-size var(--dur-3) var(--ease-in-out), content-visibility var(--dur-3) allow-discrete; }
  details[open]::details-content { block-size: auto; }
} }
```

---

## §40.7 Микровзаимодействия

### §40.7.1 Фильтры и выдача (catalog)

- **Чип** (checkbox + `:has(:checked)`, 04 §7.1): подложка, цвет, рамка `--dur-1`. ✓: состояние вне media (`opacity: 0; scale: .6` → 1 при `:checked`), переход `--dur-1` — в `no-preference`. Ширина не анимируется (место под ✓ — 30-design). Ноль (`aria-disabled`) — только цвет.
- **Ползунок:** без переходов, ручка и `<output>` идут за пальцем; гистограмма перекрашивается мгновенно.
- **Счётчики** «Показать 37 квартир», «Найдено N»: текст — мгновенно на каждом `input`; `role="status"` — debounce 400 мс (07 §4.2).
- **Шторка** (< 64em) — M16; пока открыта — только фасеты и счётчик, выдачу не рендерим (03 §6.3). «Показать N»:
```ts
const yieldToMain = (): Promise<void> => (globalThis as any).scheduler?.yield?.() ?? new Promise((r) => setTimeout(r, 0));
showBtn.addEventListener('click', async () => {
  sheet.close();                                 // выход стартует в этом кадре — INP меряет до него
  await yieldToMain();
  renderResults(state);                          // клон <template>, ≤ 24 узла за кадр (03 §6.4)
  resultsHeading.focus({ preventScroll: true });
  resultsHeading.scrollIntoView({ block: 'start' });
});
```
- **Новые карточки** (клиентский рендер, «Ещё 24»): `.is-live` на контейнере с первого клиентского рендера, SSR-карточки не анимируются; `[data-results].is-live > .lot-card { animation: m-fade var(--dur-2) var(--ease-out) both }` в `no-preference`, `@keyframes m-fade { from { opacity: 0 } }`.
- **Ожидание:** `aria-busy="true"` сразу; скелетон `chalk-100` без shimmer — после 300 мс (04 §7.6); заход с `?` — `min-block-size` по SSR (ядро §3 п. 8).
- **Активные фильтры:** новый чип `@starting-style { opacity: 0; scale: .96 }` → 1 за `--dur-1`; удаление мгновенно.
- **Липкая сводка** (десктоп, 04 §12): полоса фильтров ушла (IO) → `translate: 0 -100%` → 0 за `--dur-3`.
- «Список · Плитка · Таблица», пустой результат — мгновенно.

### §40.7.2 Шахматка (catalog; D43, D44)

- **Ячейки без переходов** (146 ячеек, INP). Hover (`(hover:hover) and (pointer:fine)`) — `free-hover` + `outline: 2px solid var(--pine-700); outline-offset: -2px`; фокус — кольцо 04 §7.0.
- **Фильтр:** совпавшие — рамка 2 px `pine-700`, прочие — `--cell-muted`, текст `stone-700`, штриховка `::before` (03 §7, без `opacity`); одной записью атрибута у `<table>`.
- **Тап на touch** (тип — из последнего `pointerdown.pointerType`; мышь и клавиатура идут на лот) — превью в слоте бара (03 §3.1): `html.preview-open` прячет бар мгновенно; вход `translate: 0 100%` → 0 за `--dur-3` `--ease-sheet`, выход (✕, Esc, тап вне таблицы, `popstate`) — `--dur-2` in; другая ячейка — содержимое меняется мгновенно, у ячейки кольцо 2 px; данные не пришли за 300 мс — скелетон с номером и ценой из ячейки; `reduce` — без сдвига. ≤ 3 КБ br (ядро §3 п. 9).
- **Скролл секции** (n ≥ 9 или n = 8 на 320): `scroll-snap-type: x proximity`, тени краёв — `background-attachment: local`, без JS.
- Секции табами (1024–1279) — вкладки M25.

### §40.7.3 Планировка, вьюер, зум (plans — SVG, catalog — вьюер; D45)

**Слои** `.furniture`, `.dims`, `.labels` (03 §9), кнопки `aria-pressed`: `opacity` групп `--dur-2`; состояние `[data-furniture="off"]`, `[data-dims="off"]` на `.plan`. Это графика: подписи площадей — пути глифов в `.labels`, слой не скрывается. Hover помещения (если включает 20-pages) — `pine-50` + контур 2 `pine-700`, `fill` `--dur-1`.

**Полноэкранный зум** — `<dialog>` (вход только `opacity` `--dur-2`), холст с клоном инлайн-SVG (у клона `id` с префиксом `z-`). `src/components/lot/plan-zoom.ts`, ≤ 2 КБ br, по `command` открытия.

| Действие | Поведение |
|---|---|
| Масштаб | `s ∈ [1, 4]`; при `s = 1` план вписан (`contain`), сдвиг 0 |
| [+] [−] [⟲] | `k = 1,5` / `1/1,5` вокруг центра; сброс; анимация `--dur-2` |
| Двойной тап / клик | `s < 1,75` → 2,5 в точке, иначе → 1; `--dur-3`; окно 300 мс, ≤ 24 px |
| Pinch · Pan | `k = dist/distPrev` вокруг середины + сдвиг середины · один указатель при `s > 1` |
| Колесо | `k = exp(−deltaY × 0,002)` у курсора, без анимации; `passive: false` только на холсте |
| Клавиатура (`tabindex="0"`) | `+` `=` `−` — как кнопки, `0` — сброс, стрелки — 48 px |
| За границей | возврат за `--dur-2` |
| Подпись | `<output>` «Масштаб 150 %» в конце жеста |

**Формулы.** `P` — точка от центра холста, `t = (tx, ty)`: `s' = clamp(s·k, 1, 4)`, `t' = P − (P − t)·s'/s`; `|tx| ≤ max(0, (s'·w₀ − W)/2)`, `|ty| ≤ max(0, (s'·h₀ − H)/2)` (`w₀ × h₀` — вписанный план, `W × H` — холст); `transform: translate(tx px, ty px) scale(s)`, `transform-origin: 50% 50%`.

**Реализация:** Pointer Events + `setPointerCapture`; `pointermove` пишет координаты, `transform` — раз за кадр в rAF; на жест `will-change: transform` через CSSOM, снять через 150 мс после конца (SVG перерастрируется резко); анимированные действия — класс `.is-animating` (`transition: transform var(--dur-2) var(--ease-out)`), снять по `transitionend`; `touch-action: none` только на холсте, `gesturestart` → `preventDefault()` (Safari); `reduce` — без `transition`; закрытие сбрасывает состояние; цель `plan_zoom` — 80-conversion.

### §40.7.4 Генплан и схема этажа (plans, catalog)

- `.gp-bld`, `.fl-pos`: hover и `:focus-visible` — заливка `pine-50`, обводка `pine-700` 2 (04 §8), `fill`, `stroke` за `--dur-2`, толщина мгновенно. Продан — штриховка без hover; `concept` — пунктир без hover. Позиция лота на схеме — статично, без пульсации.
- Hash `#k2`, `#k2-e7` (D29): панель — `@starting-style { opacity: 0; translate: 0 8px }` → 0 за `--dur-2`, выход мгновенный.
- Тап по этажу на мобиле — превью §40.7.2.

### §40.7.5 Карточки, ♡ ⇄, тост

- **M6/M7** — в `(hover:hover) and (pointer:fine) and (prefers-reduced-motion: no-preference)`, триггер `:is(:hover, :focus-within)` карточки: `.zhk-card .media img`, `.card-photo .media img` — `scale: 1.03` `--dur-6` emph; `.lot-card .plan-thumb` — `scale: 1.02` `--dur-4`; `.icon-arrow` — `translate: 4px 0` `--dur-2`. Бокс кадра `overflow: clip`; теней нет (04 §6); плашка «Визуализация · ИИ» вне `img`.
- **♡ ⇄** (`aria-pressed`): pop запускает обработчик клика, не селектор — иначе при восстановлении из `localStorage` сердца «прыгнут» при загрузке. Клик → `aria-pressed="true"` + `.is-pop`, снять по `animationend`; бейдж «♡ 3» — тот же класс. `.is-pop .icon, .badge.is-pop { animation: m-pop var(--dur-3) var(--ease-pop) }` в `no-preference`; `@keyframes m-pop { from { scale: .6 } }`.
- **Тост** — §40.6.5, один за раз, новый заменяет старый без выхода.

### §40.7.6 Калькулятор, квиз, формы (buy, convert)

- **Калькулятор:** ползунки без переходов; итог и суммы — мгновенно, без «кручения»; `aria-live="polite"` debounce 400 мс; полоса долей (если есть) — `scaleX`/`translateX`, SSR через SVG-атрибуты; порядок в `[data-ad]` не меняем (ядро §6.5); липкая сводка — как бар M19 по IO итога.
- **Квиз** (09 §5): шаг `[data-step]:not([hidden])` — `@starting-style { opacity: 0; translate: 0 8px }` → 0 за `--dur-3`, старый прячется мгновенно; автопереход — только после выбора указателем (`event.detail > 0`) через 250 мс, с клавиатуры — «Далее»; фокус — легенда шага с `preventScroll`; прогресс «Шаг 2 из 6» — сегменты, подложка `--dur-2`; результат — `m-fade`.
- **`LeadForm`:** шаги — как квиз; успех заменяет форму с `@starting-style { opacity: 0 }` `--dur-2`; ошибка — мгновенно, фокус на первое поле. `reduce` — всё мгновенно.

### §40.7.7 Галерея, переключатель кадров, стройка

**Галерея M20** (complex): `scroll-snap-type: x mandatory`, без автопрокрутки; ‹ › — `scrollBy({ left: ±ширина, behavior: motionOK ? 'smooth' : 'auto' })`; «2 / 12» — IO в ленте, порог 0,6 (порт `[data-track]` «Сажени»). Лайтбокс — `.dlg` `pine-950` на кликнутом кадре (`scrollLeft` сразу после `showModal()`), стрелки листают, pinch нативный.

**Переключатель M21** (`initFrames` в `motion.ts`, ≤ 0,3 КБ br из бюджета §40.6.2):
- Разметка: контейнер `[data-frames]` = `.hero__media` (или блок вида лота); внутри основной `<picture>`, `<template data-frame="dusk"><picture class="frame-alt" data-frame="dusk">…<img alt="{alt кадра}">…</picture></template>` и `<fieldset>` с радио `name="tone"`, значения `day` (первое, базовый кадр) и `dusk`. У `<img>` в разметке всегда `src` (html-validate) — поэтому `<template>`.
- Шаблоны клонируются на первый `pointerenter`/`focusin` переключателя.
- `change`: не базовый → `img.decode()` до 1,5 с, затем `.is-active` на нужный `.frame-alt`, с прочих снять; неактивные `aria-hidden="true"`; `data-frame-active="{id}"`; событие `frames:change` `{detail: {id}}` всплывает; внутри `[data-hero]` — `html[data-hero-tone="dusk"]` (снимается на «День»).
- CSS: `.frame-alt { position: absolute; inset: 0; opacity: 0 }`, `.frame-alt.is-active { opacity: 1 }`, переход `opacity var(--dur-5) var(--ease-in-out)` (полосы — `--dur-3`) в `no-preference`; шапка в `dusk` — цвет `--dur-2`.
- «День · Вечер» выводится, если в манифесте принят `vl-DUSK` (контуры ≤ 4 px на 1600w, 04 §14); только ≥ 64em; место — 20-pages, 04 §12. Видео — §40.9.4. Полосы «Ниже · Ваш · Выше» лота — тот же механизм, если их даёт 20-pages.

**Стройка M22** (complex): полосы «К1 · 72 % · каркас 9/9» — SVG §40.6.3 (`data-reveal="bars"`, `.pg-row`/`.pg-fill`); проценты — текст; сегменты месяцев — ссылки без анимации.

---

## §40.8 View Transitions (M8)

### §40.8.1 MVP

Cross-document VT везде: root-fade, шапка — своя группа, морф «кадр ZhkCard → hero ЖК» (T01, T02, «Другие ЖК» T03 → T03). Same-document VT нет. Только `no-preference`; Firefox — обычная навигация.

**CSS — в инлайн-критическом** (`base.css`): opt-in нужен до первой отрисовки новой страницы, а `site.css` — в `<body>` (ядро §3 п. 13). ≈ 0,25 КБ br.
```css
@media (prefers-reduced-motion: no-preference) {
  @view-transition { navigation: auto; }
  ::view-transition-old(root) { animation: var(--dur-vt) var(--ease-in) both vt-out; }
  ::view-transition-new(root) { animation: var(--dur-vt) var(--ease-out) both vt-in; }
  .site-header { view-transition-name: site-header; }
  ::view-transition-group(site-header) { animation-duration: var(--dur-vt); }
  ::view-transition-group(zhk-media) { animation-duration: var(--dur-4); animation-timing-function: var(--ease-emph); }
  ::view-transition-old(zhk-media), ::view-transition-new(zhk-media) { block-size: 100%; object-fit: cover; overflow: clip; }
}
@keyframes vt-out { to { opacity: 0; } }
@keyframes vt-in { from { opacity: 0; } }
```
Плашке «Демо» и бару имя не даём: на прокрученной странице плашка вне экрана — группа «приехала» бы сверху.

**Морф — порт «Сажени» без изменений логики:** `furniture-site/site/src/scripts/vt.ts` → `src/components/layout/vt.ts` (core, ≤ 0,4 КБ br, грузится с каркасом, если есть `a[data-vt="card"]`) и обработчик `pagereveal` из строки `PREPAINT` в `furniture-site/site/src/components/seo/Head.astro` → инлайн-boot `Head.astro` (≤ 0,3 КБ, хеш — в CSP postbuild). Замены: `a[data-vt-card]` → `a[data-vt="card"]`; медиа — `card.closest('article').querySelector('[data-vt="media"]')`; `[data-vt-hero]` → `[data-vt="hero"]`; имя `hero-media` → `zhk-media`; `view-transition-class` не ставим; ключ `sessionStorage` — `vt`. Имя ставится через CSSOM (`style.viewTransitionName` — не inline-атрибут, CSP не блокирует, 07 §8) только на время перехода. Нет Navigation API или хранилища — только root-fade.
**Разметка (complex):** корень ZhkCard — `<article>`, ссылка-растяжка `<a data-vt="card">`, бокс кадра `[data-vt="media"]`, бокс кадра hero T03 `[data-vt="hero"]`. 4:5 / 4:3 / 3:2 → 21:9 или 1,15 без растяжения (`object-fit: cover` + `overflow: clip`; в «Сажени» — 4:5 → 3:2).
**Правила:** `data-vt="hero"` ≤ 1; hash-переходы VT не касаются; назад/вперёд — root-fade. Спайк провален (LH < 100 на T01/T03, ошибки консоли, рвётся в Safari 18.2) — `vt.ts` не грузим, root-fade и шапка остаются (07 §8).

### §40.8.2 P1
«План → лот» (`data-vt="plan"`, группа `lot-plan`, `object-fit: contain`, `--dur-4`); same-document VT выдачи ≥ 64em (`startViewTransition(render)`, `view-transition-name: match-element`, `view-transition-class: lot`, `--dur-2`, `skipTransition()` при > 24 карточек или пустом результате); морф в лайтбокс (`--dur-3`); обратный морф hero → карточка.

---

## §40.9 Hero-видео V1 (M4)

**Ядро:** только V1, T01, ≥ 64em, после ввода; `PUBLIC_HERO_VIDEO=click|auto`, до Blaze — `click` (D39, D72); нет запросов < 64em, при `reduce`, `saveData`, 2g/3g и без ввода; кнопка 44 × 44; 3 цикла → кроссфейд в `<picture>` (§6.1). Генерация и композит — 90-media (05 §4).

### §40.9.1 Разметка и CSS (complex; компонент hero — по 20-pages)

```html
<section class="hero" data-hero>
  <div class="hero__media" data-frames>
    <picture>…<img class="hero__img {класс фокуса}" fetchpriority="high" data-lcp …></picture>
    <video class="hero__video {тот же класс фокуса}" data-hero-video width="2560" height="1440"
      data-av1="/video/v1.{h}.1440.av1.mp4 /video/v1.{h}.1080.av1.mp4 /video/v1.{h}.720.av1.mp4" data-h264="/video/v1.{h}.1080.h264.mp4"
      muted playsinline preload="none" disablepictureinpicture disableremoteplayback aria-hidden="true" tabindex="-1"></video>
    <button type="button" class="hero__vbtn" data-video-toggle aria-pressed="false" hidden><Icon name="play" /><Icon name="pause" /><span class="vh">Фоновое видео</span></button>
  </div>
  <div class="hero__plate">…H1, лид, CTA…</div>
</section>
```
- `data-av1` — три пути через пробел строго в порядке 1440 · 1080 · 720, из записи `V1` манифеста (§40.9.6); нет записи — нет `<video>` и кнопки. `src` и `poster` нет: постер — `<picture>` под видео, видим всегда. `object-position` видео = кадра: тот же класс фокуса, что `<Img>` даёт картинке.
- Кнопка — правый нижний угол кадра, отступ 24; «День · Вечер» — слева с зазором 8; подложка `chalk-50` α 0,84, иконка ink-900 (≥ 7:1, 04 §7.5), фокус 04 §7.0; `play` при `aria-pressed="false"`, `pause` при `true`.

```css
.hero__media { position: relative; overflow: clip; }
.hero__video { position: absolute; inset: 0; inline-size: 100%; block-size: 100%; object-fit: cover; opacity: 0; pointer-events: none; display: none; }
.hero__vbtn { position: absolute; inset-block-end: 24px; inset-inline-end: 24px; inline-size: 44px; block-size: 44px; z-index: 2; display: none; }
@media (min-width: 64em) and (prefers-reduced-motion: no-preference) {
  .hero__video { display: block; transition: opacity var(--dur-5) var(--ease-in-out); }
  .hero.is-video .hero__video { opacity: 1; }
  .hero__vbtn:not([hidden]) { display: grid; place-items: center; }
}
@supports (animation-timeline: scroll()) { @media (min-width: 64em) and (prefers-reduced-motion: no-preference) {   /* M3: T01, T03 */
  .hero__media { animation: hero-out linear both; animation-timeline: scroll(root); animation-range: 0 100vh; }
  .hero__plate { animation: plate-out linear both; animation-timeline: scroll(root); animation-range: 0 100vh; }
} }
@keyframes hero-out { to { scale: 1.06; } }
@keyframes plate-out { to { translate: 0 -40px; } }
```
CSS hero — инлайн-критический, ≈ 0,2 КБ br. M3 масштабирует обёртку целиком (слои не расходятся); `opacity` плиты не трогаем — на ней текст («opacity .6» из 05 M3 не берём). Регресс LH на T01/T03 — M3 выключаем, не чиним.

### §40.9.2 Условия и автомат

- **Пригодность** (один раз; нет — ничего не делаем, кнопка `hidden`, файлов нет): `(min-width: 64em)`, `no-preference`, нет `saveData`, `effectiveType` не `2g`/`3g`/`slow-2g`, есть IO и `data-av1` или `data-h264`. Видимость — IO на `[data-hero]`, пороги `[0, 0.6]`.
- **`auto`:** взвод первым событием (все `passive`): `pointermove` (слушатель — после `load` и `img.decode()` hero) — сразу; `pointerdown`, `keydown`, `wheel`, `scroll`, `touchstart` — через 600 мс. Старт — взведено, hero ≥ 60 %, `idle`, кадр не `dusk`; hero < 60 % — ждём возврата. **`click`** — только кнопкой; кнопка видна с момента пригодности в обоих режимах.
- **`idle` → `playing`** (старт или кнопка): выбирается файл, `loop`, `.is-video` на событии `playing`. **`playing` → `ended`**: 3-й цикл и `t ≥ duration − 0,6`, `ended` или кнопка (после кнопки автозапуска больше нет); `.is-video` снят (кроссфейд 600 мс), через 650 мс `pause()`. Hero < 60 % или вкладка скрыта — пауза без смены состояния. **`ended` → `playing`** — только кнопкой, снова 3 цикла с нуля.
- **Файл:** `canPlayType('video/mp4; codecs="av01.0.08M.08"') === 'probably'` → AV1: `innerWidth × DPR ≥ 2400` → 1440, `≥ 1600` → 1080, иначе 720; иначе H.264 1080 (05 §4).
- **Циклы:** скачок `currentTime` назад > 1 с — новый цикл; в начале 3-го `loop = false`: если кроссфейд опоздал (шаг `timeupdate` до 250 мс), видео стоит на последнем кадре, равном первому (start = end). Seek на 0 не используем: кадр 0 Kling ≠ постеру (05 §4).
- Кнопка закрывает WCAG 2.2.2. `pageshow.persisted` → `ended` сразу; смена на `reduce` → `ended` и `hidden`. Цель `video_play` `{place: 'hero', mode}` — один раз на первое `playing` (80-conversion).

### §40.9.3 Реализация (`src/components/zhk/hero-media.ts`, complex, ≤ 0,9 КБ br)

Экспорт `initHeroVideo()`; импортирует загрузчик островов complex (60-tech) после `load`, только на T01 при `(min-width: 64em)` и `no-preference`. Внутри — автомат §40.9.2:
- переменные `state: 'idle' | 'playing' | 'ended'`, `armed`, `visible`, `stopped`, `dusk`, `cycle`, `last`; `FADE = 0.6 // = --dur-5`;
- `start()`: `src` ставится один раз (`v.getAttribute('src') || pick()`), затем `loop = true`, `currentTime = 0`, `aria-pressed="true"`, `play().catch(() => end(true))`;
- `end(now)`: только из `playing`; снять `.is-video`, `aria-pressed="false"`, `setTimeout(pause, now ? 0 : FADE × 1000 + 50)`;
- `timeupdate`: `if (t + 1 < last && ++cycle === 2) v.loop = false; last = t; if (cycle >= 2 && t >= duration − FADE) end()`; `ended` → `end()`;
- IO `[0, 0.6]`: в `playing` — `play()`/`pause()` по видимости, затем `tryStart()` (`armed && visible && !stopped && !dusk && idle`);
- `visibilitychange`, `pageshow.persisted`, `matchMedia('(prefers-reduced-motion: reduce)').change`, `frames:change` на hero (§40.9.4);
- взвод (`auto`): слушатели `pointerdown|keydown|wheel|scroll|touchstart` → `arm(600)`, `pointermove` (после `img.decode()`) → `arm(0)`; `arm` снимает все слушатели и через `delay` ставит `armed = true` и вызывает `tryStart()`;
- логика автомата экспортируется отдельно для vitest (§40.12 п. 6).

### §40.9.4 «День · Вечер» и видео
V1 снят по утреннему `vl-EXT` (05 §6.5). «Вечер» → `frames:change` `{id: 'dusk'}` → `ended` (кроссфейд), кнопка `hidden`, автозапуска нет. «День» → кнопка ▶ видна, автозапуска нет.

### §40.9.5 Кодирование (`scripts/media/encode-video.mjs`, media)

**Вход** (90-media): `media/raw/v1/v1-master.mov` (ProRes 4444 или PNG), 2560 × 1440, 24 fps, ровно N кадров: **120** (петля Kling start = end, кадр 121 отброшен) или **108** (петля `xfade`, 05 §4). Фасад — из плиты-мастера, природа — из видео.
```bash
IN=media/raw/v1/v1-master.mov; N=120
CS="-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv"
VF() { echo "fps=24,scale=$1:$2:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p"; }
ffmpeg -y -i $IN -an -frames:v $N -vf "$(VF 2560 1440)" -c:v libsvtav1 -preset 4 -crf 36 -g $N $CS -movflags +faststart out/v1.1440.av1.mp4
ffmpeg -y -i $IN -an -frames:v $N -vf "$(VF 1920 1080)" -c:v libsvtav1 -preset 4 -crf 35 -g $N $CS -movflags +faststart out/v1.1080.av1.mp4
ffmpeg -y -i $IN -an -frames:v $N -vf "$(VF 1280 720)"  -c:v libsvtav1 -preset 4 -crf 38 -g $N $CS -movflags +faststart out/v1.720.av1.mp4
ffmpeg -y -i $IN -an -frames:v $N -vf "$(VF 1920 1080)" -c:v libx264 -preset slow -crf 23 -profile:v high -level 4.0 -g $N $CS -movflags +faststart out/v1.1080.h264.mp4
```
| Файл | `codecs` | Бюджет | Кому |
|---|---|---|---|
| `v1.{h}.1440.av1.mp4` | `av01.0.12M.08` | ≤ 1,3 МБ | AV1, `W×DPR ≥ 2400` (ретина) |
| `v1.{h}.1080.av1.mp4` | `av01.0.08M.08` | ≤ 0,9 МБ | AV1, `≥ 1600` |
| `v1.{h}.720.av1.mp4` | `av01.0.05M.08` | ≤ 0,5 МБ | AV1, `< 1600` (1366 × 657 DPR 1) |
| `v1.{h}.1080.h264.mp4` | `avc1.640028` | ≤ 1,5 МБ | без AV1 (Safari без аппаратного декодера) |

- `-g N` — один ключевой кадр, на кадре 0. `out_color_matrix=bt709` обязателен: иначе swscale делает RGB → YUV по BT.601, браузер читает HD как BT.709 — цветовой шов кроссфейда (в коде 05 §4 не задано).
- Превышение бюджета → `crf += 2`, ≤ 3 повторов, дальше — ошибка (к 90-media). `{h}` — 8 hex `sha256` файла; файлы — в `public/video/`.

### §40.9.6 Манифест и хостинг
Запись `V1` в `src/data/media-manifest.json` (расширение контракта 7 ядра — §40.15 п. 2): `{kind: "video", poster: "vl-EXT", w: 2560, h: 1440, fps: 24, frames: 120, av1: [1440, 1080, 720 — пути], h264: путь, bytes: {av1-1440, av1-1080, av1-720, h264-1080}, qa: {ssimPoster, dE00Poster, ssimFacade, ssimLoop}, ai: true}`.
Хостинг (core, `hosting.config.mjs`, 60-tech): `/video/**` — `Cache-Control: public, max-age=31536000, immutable`, `Content-Type: video/mp4`, `Range` → `206`; CSP `media-src 'self'` (07 §9).

### §40.9.7 QA после кодирования (`encode-video.mjs` → `media/qa/v1.json`)

| Проверка | Порог |
|---|---|
| Размеры | бюджеты §40.9.5 |
| `ffprobe`: кодек, профиль, уровень, `w×h`, `24/1`, `nb_frames = N`, нет аудио, `color_space = bt709` | точно |
| `moov` раньше `mdat` в первых 64 КБ | да |
| Шов: кадр 0 каждого файла ↔ `vl-EXT`, уменьшенный lanczos | SSIM ≥ 0,98, ΔE00 ≤ 2 (ядро §6.1) |
| Фасад: кадр 0 ↔ N/2 по маске фасада 90-media | SSIM ≥ 0,995 |
| Петля: первый ↔ последний по маске природы | SSIM ≥ 0,90 |

SSIM: `ffmpeg -i out/v1.1080.av1.mp4 -i poster-1920.png -lavfi "[0:v]select=eq(n\,0),format=rgb24[a];[1:v]format=rgb24[b];[a][b]ssim" -f null -`; ΔE00 — Lab через sharp. Шов в браузере: Chromium (AV1) — §40.12 п. 5; Safari (H.264) — руками на Mac перед ревью.

---

## §40.10 Браузеры и фолбэки

Версии из 05 §2 — MDN BCD 01.11.2026; всё под `@supports`, фич-детектом или деградирует само.

| Фича | Chromium | Safari | Firefox | Где | Без поддержки |
|---|---|---|---|---|---|
| Cross-doc VT | 126+ | 18.2+ | нет | M8 | обычная навигация |
| `pageswap`/`pagereveal` + `activation` | 123+ | 18.2+ (без Navigation API — без морфа) | — | морф | root-fade |
| Scroll-driven | 115+ | 26+ | 159+ | M3 | статично |
| `@starting-style`, `allow-discrete`, Popover, `:has()`, `linear()`, `translate`/`scale`/`rotate` | Baseline 2022–2024 | | | везде | вход без анимации |
| `overlay` в `transition` | да | нет | нет | выход из top layer | выход мгновенный |
| `::details-content` · `interpolate-size` | да · да | да · нет | по BCD на спайке | аккордеон | мгновенно |
| Invoker `command` · `closedby` | 135+ · 134+ | 26.2+ · нет | 144+ · 141+ | диалоги | фолбэки 0,3 + 0,2 КБ (07 §4.6) |
| `scheduler.yield()` | да | нет | по BCD | фильтры | `setTimeout(0)` |
| AV1 в `<video>` | да | с аппаратным декодером (A17 Pro, M3+) | да | V1 | H.264 1080p |

Руками перед ревью: iOS Simulator 18.2/26.2 (шторки, меню, бар с клавиатурой); Safari macOS (VT, морф, H.264, шов); Firefox 159 (M3, диалоги, навигация без VT).

---

## §40.11 Бюджет производительности

### §40.11.1 JS (br q11, внутри ядра §6.1)

| Модуль · зона | Когда | Бюджет |
|---|---|---|
| `src/components/ui/motion.ts` · core | с каркасом | ≤ 0,8 КБ |
| `src/components/layout/{header,mobilebar}.ts` · core | с каркасом | в каркасе ≤ 6 КБ |
| `src/components/layout/vt.ts` · core; `pagereveal` в boot | если есть `a[data-vt="card"]`; инлайн | ≤ 0,4 КБ; ≤ 0,3 КБ сырых |
| `src/components/zhk/hero-media.ts` · complex | T01, ≥ 64em, `no-preference`, после `load` | ≤ 0,9 КБ |
| `src/components/lot/plan-zoom.ts` · catalog | `command` открытия | ≤ 2 КБ (D45) |
| превью шахматки · catalog | `pointerdown` на таблице | ≤ 3 КБ (ядро §3 п. 9) |

T01: движение ≤ 1,2 КБ + видео 0,9 — внутри «≤ 9 / ≤ 15». CSS: инлайн (VT, hero) ≤ 0,45 КБ br, `site.css` ≤ 1,5 КБ br.

### §40.11.2 Что можно анимировать

| Свойства | Условие |
|---|---|
| `opacity`, `transform`, `translate`, `scale`, `rotate` | сдвиг и масштаб — только `no-preference` |
| `background-color`, `color`, `border-color`, `outline-color`, `text-decoration-color`, `text-decoration-thickness` | ≤ `--dur-2`, малые элементы |
| `fill`, `stroke` | SVG генплана, этажа, плана, ≤ `--dur-2` |
| `display`, `overlay`, `visibility`, `content-visibility` | только `allow-discrete` или `0s` |
| `block-size` | только `::details-content` |

### §40.11.3 Правила

- `document.getAnimations()` ≤ 30 одновременно, в покое — 0 (кроме спиннера и видео); каскад ≤ 4; UI ≤ 360 мс, бренд ≤ 900 мс, выход ≤ 240 мс.
- В `click`/`input`/`pointerdown` layout не читаем (размеры — заранее из ResizeObserver и IO); сначала визуальный отклик, потом `scheduler.yield()` и работа (§40.7.1); массовые изменения — одной записью атрибута.
- **LoAF ≤ 50 мс** и при прокрутке до футера T01, T03, T15 (`qa/inp.mjs`, 412 × 823, CPU × 4).
- **CLS:** анимация не меняет размер в потоке; слои — fixed + `translate`; шкалы — SVG с готовой шириной (урок «Сажени»: ручка before/after на `left` — CLS 0,0011).

---

## §40.12 Гейты (зона qa; ошибка `npm run verify`)

1. **`[motion-css]`** в `scripts/lint-styles.mjs` (CSS `dist`, lightningcss): свойства переходов и ключевых кадров — только §40.11.2; нет `transition: all`, `will-change`, `backdrop-filter`; `transition`/`animation` со сдвигом, масштабом или поворотом объявляются только в `no-preference` (кроме `spin`; сами `@keyframes` — на верхнем уровне); литералы `ms`/`s`/`cubic-bezier(` — только в `tokens.css`, кроме `0s`, `.01ms`, `150ms` в блоке `reduce`, `800ms` у `spin`; `@view-transition` и `::view-transition-*` — только в инлайн-критическом CSS.
2. **`[motion-scope]`** в HTML-проходе `verify.mjs`: запреты §40.6.3; `frame` ≤ 6 и ровно один `img` в каждом; `data-vt="hero"` ≤ 1; `data-vt="card"` — внутри `<article>` с `[data-vt="media"]`; `<video data-hero-video>` — только T01, `preload="none"`, `muted`, `playsinline`, `aria-hidden="true"`, без `src`, `poster`, `autoplay`; `[data-video-toggle]` — с `hidden` и `aria-pressed`.
3. **`[motion-1e]`** в `scripts/qa/first-screen.mjs` (11 вьюпортов, `no-preference`): через 1 с после `load` нет запущенных анимаций с `DocumentTimeline` на целях в вьюпорте; нет `.reveal-on` в вьюпорте; 0 запросов к `/video/`.
4. **`[motion-reduce]`** — `e2e/motion.spec.ts`, Chromium 412 и 1440, `reducedMotion: 'reduce'`: прокрутка до футера, шторка фильтров, меню, тап по ячейке, ♡ — в `getAnimations()` нет кадров с `transform`/`translate`/`scale`/`rotate`; нет `.reveal-on`; `<video>` с пустым `currentSrc`; `pagereveal.viewTransition === null`.
5. **`[hero-video]`** — `e2e/motion.spec.ts`, Chromium 1440 × 900, сборка `auto`: до ввода 0 запросов к `/video/` (и в трассе LH desktop T01); после `mouse.move` — запрос AV1 1080 (DPR 1) и `.is-video` ≤ 3 с; снимок hero до старта и после первого `playing` — ΔE00 ≤ 2; кнопка → `aria-pressed="false"`, через 700 мс `paused`; `playbackRate = 8` → после 3 циклов `.is-video` снят; 412 × 823, `reduce`, `saveData = true` (`addInitScript`) — 0 запросов при любом вводе.
6. **vitest:** `hero-media.test.ts` (фейковый `HTMLVideoElement`, моки `matchMedia`, IO) — все переходы §40.9.2: пригодность, взвод `pointermove`/`scroll`+600 мс, видимость ≥ 60 %, 3 цикла, стоп, dusk, `pageshow.persisted`, `click`. `plan-zoom.test.ts` — формулы и границы §40.7.3, двойной тап.
7. **`[vt]`** — e2e Chromium 412/1440 + WebKit 1440: ZhkCard T01 → T03 — у `[data-vt="hero"]` имя `zhk-media` во время перехода, пустое после; `[no-console]`.
8. **`[video-assets]`** в `verify.mjs`: файлы `V1` есть в `dist`, размеры ≤ §40.9.5, `qa` ≥ §40.9.7.
9. **Печать** — e2e T08 с `emulateMedia({ media: 'print' })`: в `main` нет элементов с `opacity < 1`.
10. **INP** — сценарии ядра §6.1 + «открыть полноэкранный вьюер плана» + LoAF «прокрутка до футера» (`qa/inp.mjs`).
11. **Съёмка:** `qa/shot`, axe, `photocontrast.mjs` — с `reducedMotion: 'reduce'` (§40.3).

---

## §40.13 P1 и P2

| Приор. | Что | Закладываем сейчас |
|---|---|---|
| P1 | M5 parallax ≤ 3 кадров 21:9, ≥ 64em, `view()` `cover 0% cover 100%`, ±6 %, `scale` 1.12 | `data-parallax` |
| P1 | VT §40.8.2 | `data-vt="plan"`, `lot-plan`, класс `lot` |
| P1 | V2 — hero ЖК `vl` 21:9, тот же `hero-media.ts` на T03 ≥ 64em | запись `V2` того же формата |
| P1 | M12 anchor-поповер превью (фолбэк — панель MVP); подсветка стояка `:has()` (03 §7) | превью — один модуль |
| P1 | M16 drag-to-close ≤ 1 КБ: порог 25 % высоты или > 0,5 px/мс, ручка 36 × 4 | флаг `drag` у `<Sheet>` |
| P1 | M28 «Солнце на плане»: 3 даты × 3 чипа, азимут классами `.az-{deg}`, `rotate` 250 мс, 0 JS | азимуты 05 §3 — в 10-data |
| P1 | M21 на мобиле; свой зум в лайтбоксе (`plan-zoom.ts`) | — |
| P2 | M9 count-up; кроссфейд M11; рисование размеров M13; «рендер ↔ реальность» M22; «Закат» M21; «Профиль взгляда» (04 §7.7) | — |

---

## §40.14 Критерии готовности модуля

1. Токены §40.2 — в `tokens.json`/`tokens.css`; все **MVP**-строки §40.5 реализованы владельцами зон и приняты арт-директором (контактный лист и вживую); под P1/P2 кода нет, кроме зарезервированных имён.
2. Гейты §40.12 п. 1–11 зелёные; LH 100 × 4 на шаблонах ядра §6.1 с включённым движением; CLS ≤ 0,01 при загрузке и прокрутке; INP ≤ 100 мс, LoAF ≤ 50 мс.
3. 1Э неподвижен на 11 вьюпортах; при `reduce` нет сдвигов, масштабов, поворотов; без JS и при печати весь контент виден.
4. V1: 4 файла в бюджетах, QA §40.9.7, запись в манифесте; `auto` — старт после движения мыши и после прокрутки с возвратом, стоп кнопкой, гаснет в `<picture>` после 3 циклов без шва; `click` — только кнопкой; < 64em, `reduce`, `saveData`, 2g/3g — 0 запросов.
5. VT: root-fade и неподвижная шапка в Chromium 126+ и Safari 18.2+; морф T01/T02 → T03 работает или выключен по спайку (запись в журнал SPEC); Firefox — без ошибок.
6. E2E ядра §6.7 проходят с движением: шторка открывается и закрывается (и по «назад»), «Показать N» закрывает шторку до рендера, превью шахматки встаёт в слот бара, зум работает жестами, кнопками, колесом и клавиатурой, ♡ pop — только по клику; ручные проверки §40.10 — в `docs/REPORT.md`.

---

## §40.15 Вопросы к ядру

1. **§6.7, один нижний слой.** В списке «бар | cookie | липкая сводка калькулятора» нет превью ячейки шахматки и этажа, которое по 03 §3.1 встаёт на место бара. Дописать «превью ячейки» (модуль так и делает, §40.7.2).
2. **§7.3 п. 7, `media-manifest.json`.** Контракт описывает только кадры; для V1 (V2 в P1) нужен тип записи `kind: "video"` (§40.9.6) — добавить до `contracts-v1`.
3. **§6.1, бюджеты видео.** В ядре — H.264 ≤ 1,5 МБ и AV1 1080p ≤ 0,9 МБ. Модуль выпускает ещё AV1 1440p ≤ 1,3 МБ (ретина, 05 §4) и AV1 720p ≤ 0,5 МБ, H.264 720p — нет. Записать полный набор.
4. **§6.2, «reduced motion — без движения».** Читаем так: при `reduce` нет сдвига, масштаба, поворота, scroll-driven и VT; цвет ≤ 200 мс и fade оверлеев 150 мс разрешены (WCAG 2.3.3 — о движении). Подтвердить.
5. **§3 п. 7, момент загрузки каркаса.** «Остальное — `import()` по намерению», но шапка, бар и reveal должны работать с первой прокрутки. Модуль исходит из загрузки каркаса по `load` (или в idle сразу после) и корректен при любом моменте (§40.4 п. 2). Зафиксировать момент в ядре или 60-tech.
6. **§6.1, INP.** Добавить сценарий «открыть полноэкранный вьюер плана» и LoAF ≤ 50 мс на «прокрутке до футера» T01, T03, T15 (уже в §40.12 п. 10).
