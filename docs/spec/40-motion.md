# 40-motion — движение, View Transitions, hero-видео

> **Модуль спецификации, v1.1, 01.11.2026.** Детализирует ядро `SPEC.md` 1.1: D38, D39, D43, D45, D46, D53, D65, D74, D76, D77, D88, D89, D91, D95, D98, D102; §3 п. 16, 24; §6.1, §6.2, §6.7; §1.2 В. Ядро главнее. **Имена компонентов, id, атрибуты, CSS-переменные, пути и слои JS — только канон §7.3 (D73)**: модуль на него ссылается и своих не вводит. Внутренние классы зоны (`.reveal-on`, `.is-in`, `.is-on` и т. п.) — не контракт, их не используют чужие зоны.
> «Почему» — 05 §2–4 (принципы, M1–M28, hero), 04 §7.4, §12, §13 (оверлеи, каркасы 1Э, запреты), 07 §4, §8 (острова, VT), 03 §3, §6–9 (слои, выборщик, шахматка, вьюер). Код «Сажени» (`furniture-site/site/src/scripts/{motion,header}.ts`, `styles/base.css`) портируем с правками ниже.
> Метки **MVP / P1 / P2** — у каждой строки. «Зона» — владелец кода по ядру §7.2. Журнал ревью — в конце.

---

## §40.0 Границы

**Здесь:** токены, режимы, 1Э, каталог M1–M28, механизмы, микровзаимодействия, VT, hero-видео V1 с кодированием и QA, браузеры, бюджет, гейты.
**Не здесь:** блоки и координаты 1Э — 20-pages; цвета, размеры, вид — 30-design; генерация V1 — 90-media; слои JS и острова (таблица) — 60 §60.8.1 и §7.3 Ж; цели — 80-conversion; тексты кнопок и плашек — 70 §70.14.6.

| Зона | Реализует (разделы) |
|---|---|
| core | токены; `ui/motion.ts`; шапка и подменю ЖК, бар, классы `cta-in-view`, `hero-passed`, `motion-ready` (frame L2); `<Dialog>`, `<Sheet>`, мега-меню, поповеры, тост, кнопки, `tab-set`; `<HorizonMeter>`; VT (§40.2–40.6, §40.8) |
| complex | hero T01/T03 (M3), `<hero-video>` (M4), `ZhkCard` (M2, M6), `GalleryStrip`, `<gallery-view>`, стройка (M22) (§40.7.7, §40.9.1–40.9.3) |
| catalog | `<lot-filter>` и выдача, `LotCard` (M7), ♡ ⇄ (§40.7.1, §40.7.5) |
| lot | `<chess-grid>` и `#cell-preview`, `<plan-viewer>`, `<genplan-map>`, `PlanCard` (§40.7.2–40.7.4) |
| plans | слои инлайн-SVG плана, hover генплана и схемы этажа (§40.7.3, §40.7.4) |
| buy · convert | калькулятор · квиз, `<LeadForm>`, `#napisat` (§40.7.6) |
| media | кодирование и QA V1 (§40.9.4–40.9.6) |
| qa | гейты (§40.12) |

---

## §40.1 Принципы и запреты

1. **«Дорого и спокойно»** (05 §2): выход ≈ 70 % входа, одна главная анимация на экран, сдвиг снизу 16 px; бренд-движение — горизонт (M26, M27, M3).
2. **1Э неподвижен** (§40.4).
3. **Анимируем композитное:** `opacity`, `transform`, `translate`, `scale`, `rotate`; исключения — §40.11.2.
4. **Opt-in** (D102): сдвиг, масштаб, поворот, scroll-driven, VT — только в `@media (prefers-reduced-motion: no-preference)`. Состояния (скрыто, выбрано, открыто) — вне этого запроса, переходы — внутри.
5. **Без JS всё видно:** скрытое состояние reveal ставит скрипт.
6. **Данные не анимируем:** цены, «{N} в продаже», `[data-ad]`, `<Disclaimer>`, H1, формы, таблицы, шахматка, план — сразу.
7. **Массовая смена состояния — мгновенно** (146 ячеек, 24 карточки; INP).
8. **Движение — на витринах.** Reveal (M1, M2, M27) — только на `.page--show` (T01, T02, T03, `/o-kompanii/`); рисование шкал (M22, M26) — ещё на T08, T11, T24. На прочих страницах `data-reveal` нет и `motion.ts` не грузится (§40.6.3).

**Запрещено** — список ядра §3 п. 24 и сверх него (04 §13, 05 §3): Lottie, GIF, AOS, Swiper, marquee, Ken Burns, parallax на мобайле, свой курсор, бесконечные анимации (кроме спиннера и V1 ≤ 3 циклов), пульсация, shake, count-up, «едущий» индикатор вкладок, `scroll-behavior: smooth`, статический `will-change`, `transition: all`, анимация свойств вне §40.11.2.

Плавный скролл страницы запрещён: `content-visibility: auto` ниже сгиба (07 §8) меняет высоты во время smooth-скролла, якорь промахивается (урок «Сажени»). Программные прокрутки — `behavior: 'auto'`; исключение — лента лайтбокса (§40.7.7).

---

## §40.2 Токены движения

Значения — этот модуль; файл — `src/data/tokens.json` (core), раздел `motion` (`dur.*`, `ease.*`, `stagger`, `revealShift`) → `src/styles/tokens.css`. Литералы `ms`, `s` и `cubic-bezier(` вне `tokens.css` — ошибка `[motion-css]` (исключения — §40.12 п. 1).

| Токен | Значение | Где |
|---|---|---|
| `--dur-1` | 120ms | чип, `:active`, поле, выход поповера |
| `--dur-2` | 200ms | цвет, слой плана, поповер, тост, вкладка, выход диалога |
| `--dur-3` | 320ms | вход диалога, бар, шапка, подменю, шаг квиза, превью ячейки, аккордеон |
| `--dur-4` | 450ms | hover плана в карточке (M7) |
| `--dur-5` | 600ms | reveal, кроссфейд видео, M2 на мобайле |
| `--dur-6` | 900ms | M2 на десктопе, M22, M26, M27, hover-зум фото |
| `--dur-sheet` · `--dur-sheet-out` | 360ms · 240ms | шторка |
| `--dur-vt` | 240ms | VT: root-fade, группа шапки |
| `--ease-out` | `cubic-bezier(.22,.61,.36,1)` | UI, вход оверлеев |
| `--ease-emph` | `cubic-bezier(.16,1,.3,1)` | reveal, шкалы, hover-зум |
| `--ease-in-out` | `cubic-bezier(.65,0,.35,1)` | кроссфейды, VT, аккордеон |
| `--ease-in` | `cubic-bezier(.55,0,1,.45)` | только выход |
| `--ease-sheet` | `cubic-bezier(.32,.72,0,1)` | шторка, превью ячейки |
| `--ease-pop` | `linear(0,.25 8%,.85 20%,1.12 32%,1.04 45%,.99 60%,1)` | ♡, бейдж |
| `--stagger` · `--reveal-shift` | 70ms · 16px | каскад ≤ 3 шагов (≤ 810 мс) · сдвиг reveal |

JS токены не читает: ждёт `transitionend`/`animationend`; единственная константа — `FADE = 0.6 // = --dur-5` в `hero-video.ts`.

---

## §40.3 Режимы

**`reduce`** (D102 п. 1). Нет сдвига, масштаба, поворота, scroll-driven и VT. Разрешены: цвет ≤ `--dur-2`, fade оверлеев 150 мс linear. JS проверяет `matchMedia`: `motion.ts` не импортируется, видео не предлагается и гаснет при смене режима, зум без анимации, ♡ без pop, шапка вне `/zhk/**` не прячется. Страховка — `base.css`, `@layer utilities` (порт «Сажени»; `transition-duration` не трогаем, иначе гибнут разрешённые fade):
```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important; }
}
```
**Без JS:** `.reveal-on` нет — всё видно; видео без источника и кнопка `hidden` — их нет; root-fade VT работает (это CSS); диалоги — ядро §3 п. 12.
**Печать** (D63):
```css
@media print {
  *, *::before, *::after { animation: none !important; transition: none !important; }
  .reveal-on, .reveal-on :is(picture, img, .badge--ai) { opacity: 1 !important; translate: none !important; scale: none !important; }
  hero-video :is(video, button) { display: none !important; }
}
```
**Аудит:** `qa/shot` и `qa/sheet` (4 ширины §6.7), axe, `photocontrast.mjs` — с `reducedMotion: 'reduce'` (иначе `.reveal-on` ниже сгиба — `opacity: 0`: axe пропускает узлы, снимок пуст); LH и `first-screen.mjs` — в `no-preference`.

---

## §40.4 Первый экран и LCP

1. В 1Э при загрузке ничего не движется: нет reveal, рисования шкал и линий, выезда бара и подменю, кроссфейда. Hover и фокус разрешены. Гейт — инвариант D98 п. 4 «0 запусков анимаций» (`[motion-1e]`).
2. **Классификация reveal — первым вызовом IO** (порт «Сажени»): элемент, пересекающий вьюпорт при старте `motion.ts`, статичен навсегда; остальные получают `.reveal-on`. `getBoundingClientRect` не читаем. Корректно при любом моменте загрузки (L3 после L2: `load` + idle ≤ 2 с или первый ввод, D46) и внутри `content-visibility: auto`.
3. LCP-элемент (`img[data-lcp]`, `h1`, `[data-price]` — по `templates.json.lcp`, D98 п. 3) — без `data-reveal`, начальной `opacity < 1` и перехода `opacity`. Hero — первая `section` в `main`, в ней `h1`: в ней и в `[data-lcp]` `data-reveal` запрещён (`[motion-scope]`).
4. **Постоянные слои** (шапка, подменю, бар, cookie): состояние до `html.motion-ready` (SSR-классы, первый вызов IO) применяется без перехода; переходы — только под `.motion-ready`. Класс ставит frame L2 через два rAF после инициализации `header` и `mobilebar` (§40.6.4). На T04, T08, T09 бар виден с первой отрисовки (D88 п. 3).
5. **Cookie** (D42, только при `PUBLIC_YM_ID`; в демо его нет) — статично в слоте бара; после ответа fade 150 мс, слот — бару.
6. **V1 — только по клику** (§40.9): после ввода LCP больше не пишется, кандидата видео не даёт. M3 при `scrollY = 0` — в нуле.

---

## §40.5 Каталог M1–M28

Нумерация — 05 §3. «R · М» — поведение при `reduce` · есть ли на < 64em.

| # | Эффект · где | Триггер | Длит. · свойства | Реализация · зона | R · М | Статус |
|---|---|---|---|---|---|---|
| M1 | Reveal: заголовок секции, группа карточек ≤ 4, кадр без шторки — на `.page--show` | IO: классификация, вход `0 0 −12% 0` | `--dur-5` emph; `opacity` 0→1, `translate` 16→0; каскад `--stagger` | `data-reveal="up…up-3"`, `motion.ts` · core | видно · да | **MVP** |
| M2 | Шторка кадра: `ZhkCard` T01/T02, крупные кадры T01/T03, ≤ 6 | то же + `img.decode()` ≤ 800 мс | `--dur-6` (М `--dur-5`) emph; `picture` `translate` 100%→0, `img` −100%→0 и `scale` 1.08→1 | `data-reveal="frame"` · core CSS, разметка complex | видно · да | **MVP** |
| M3 | Уход hero T01, T03 | `scroll(root)` 0→100vh | `.hero__media` `scale` 1→1.06, плита `translate` 0→−40px | CSS · complex, `@supports` | выкл · выкл | **MVP** |
| M4 | Hero-видео V1, T01 | клик ▶ (§40.9) | кроссфейд `--dur-5` in-out | `<hero-video>` · complex | нет · нет | **MVP** (только `click`) |
| M5 | Parallax ≤ 3 кадров 21:9 | `view()` | `translate` ±6 %, `scale` 1.12 | — | — | P1 |
| M6 | Hover фото-карточек: `ZhkCard`, акции, новости, галерея | `:hover`/`:focus-within`, `(hover:hover) and (pointer:fine)` | фото `--dur-6` `scale` 1.03; стрелка `--dur-2` 4px | CSS зон | цвет · — | **MVP** |
| M7 | Hover `LotCard`, `PlanCard` | то же | план `--dur-4` `scale` 1.02; стрелка 4px | catalog, lot | цвет · — | **MVP** |
| M8 | VT страниц | навигация | root-fade и группа шапки `--dur-vt` | CSS в `base.css` · core | выкл · да | **MVP** root + шапка; морф — P1 |
| M9 | Count-up KPI | — | — | — | — | P2 |
| M10 | Фильтры T04, T05, T15, T16 | `change`, «Показать N», «Ещё 24» | чип `--dur-1`; новые карточки `--dur-2` `opacity` | catalog | цвет · да | **MVP**; VT выдачи — P1 |
| M11 | «Найдено N», «Показать N» | пересчёт | мгновенно, `role="status"` debounce 400 мс | catalog | — | **MVP**; кроссфейд — P2 |
| M12 | Шахматка T09 | hover, focus, tap, фильтр | ячейки мгновенно; превью `--dur-3` sheet, `translate` 100%→0 | lot | fade · да | **MVP**; hover-поповер ≥ 64em, стояк — P1 |
| M13 | План, вьюер, зум | чип «Мебель»; жесты | слой `--dur-2` `opacity`; кнопки зума `--dur-2` | plans, lot | мгновенно · pinch | **MVP**; рисование размеров — P2 |
| M14 | Генплан T10, схема этажа (вкладка T08), превью генплана T03 | hover, focus, hash | `--dur-2` `fill`/`stroke`; панель `opacity` + 8px | plans, lot | мгновенно · тап | **MVP** |
| M15 | Диалоги, мобильное меню, лайтбокс | `command` | вход `--dur-3` out, выход `--dur-2` in; `opacity` + 12px | `<Dialog>` · core | fade · да | **MVP** |
| M16 | Шторки: `#filters`, `#napisat` < 37,5em, бронь, «Ещё» | `command`, `pushState` (03 §2.2) | `--dur-sheet` / `--dur-sheet-out`; снизу 100 % или справа 32px + `opacity` | `<Sheet>` · core | fade · да | **MVP**; drag и ручка — P1 |
| M17 | Мега-меню, поповеры (☎, «{Раздел} ▾», фильтры ≥ 64em) | hover-intent 150/300 мс (03 §3), клик | вход `--dur-2`, выход `--dur-1`; `opacity` + −8px | core | fade · да | **MVP** |
| M18 | Шапка и подменю ЖК | скролл | цвет `--dur-2`; скрытие и смена `--dur-3` `translate` | `header` (frame L2) · core | без сдвига · да | **MVP** |
| M19 | Нижний бар | `cta-in-view`, фокус в поле, модальный диалог, превью ячейки | `--dur-3` out; `translate` 100%→0 | `mobilebar` (frame L2) · core | мгновенно · да | **MVP**; `FloatWrite` ≥ 64em — P1 |
| M20 | Лайтбокс T13; лента `GalleryStrip` T03 | клик, свайп | лайтбокс — M15 + `scale` .98; лента scroll-snap | complex | fade · свайп | **MVP**; морф — P1 |
| M21 | Переключатель кадров: «День · Вечер» hero, полосы вида лота «Ниже · Ваш · Выше» | — | — | `[data-frames]` (канон, зарезервирован) | — | **P1** (D74); «Закат» — P2 |
| M22 | Полосы стройки T11, T24, блоки T01/T03 | IO | `--dur-6` emph, `scale` X 0→1 | `data-reveal="draw"` · разметка complex | финал · да | **MVP**; «рендер ↔ реальность» — P2 |
| M23 | Калькулятор, квиз, формы | `input`, шаг | итог мгновенно; шаг `--dur-3` `opacity` + 8px; автопереход 250 мс | buy, convert | мгновенно · да | **MVP** |
| M24 | ♡ ⇄, тост | клик | pop `--dur-3`, `scale` .6→1; тост `--dur-2`/`--dur-1` | catalog, core | без pop · да | **MVP** |
| M25 | Кнопки, ссылки, поля, вкладки, аккордеон | hover, `:active`, клик | `--dur-2`; `:active` `--dur-1` `scale` .98; аккордеон `--dur-3` | core | цвет · да | **MVP** |
| M26 | `HorizonMeter` `scale` (T08 `#gorizont`, T03 «Горизонт»), `block` (T01 блок 3, D89 п. 1) | IO | `--dur-6` emph, `scale` X 0→1 | `data-reveal="draw"` на заполнении · core | финал · да | **MVP**; `line` — статично |
| M27 | Линия горизонта в `SectionHeader` `.page--show`, ≤ 6 на странице (место и вид — 30) | IO | `--dur-6` emph, 1 px, `scale` X 0→1 от левого края | `data-reveal="draw"` · core | статика · да | **MVP** |
| M28 | «Солнце на плане» | — | — | — | — | P1 (D65) |

**M27 на IO, не на `view()`** (иначе, чем 05 §3 и 04 §13): у линии 1 px фаза `entry` — 1 px прокрутки, `entry 0% entry 40%` срабатывает мгновенно, а у нижнего края 1Э линия стояла бы недорисованной. Scroll-driven в MVP — только M3.

---

## §40.6 Общие механизмы (core)

### §40.6.1 Разметка и классы

| Что | Канон §7.3 | Кто ставит | Смысл |
|---|---|---|---|
| `data-reveal` = `up`, `up-1`, `up-2`, `up-3`, `frame`, `draw` | Е | SSR (core, complex) | M1 и шаг каскада · M2 · рисование заполнения шкалы или линии (M22, M26, M27) |
| `data-frames` | Е | — | M21, P1: в MVP не рендерится |
| `data-lcp` · `data-hero-cta` | Е | `<Img priority>` · зона страницы | запрет reveal · единственный ◀ для IO |
| `data-load`, `data-media` | Е | complex | загрузка `<hero-video>` (§7.3 Ж) |
| `html.cta-in-view` | Е | SSR (D88 п. 3) + IO в `header` | ◀ видна: бар спрятан, CTA шапки — по D88 п. 2 |
| `html.hero-passed` | Е | SSR (нет ◀ на странице) + IO в `header` | ◀ ушла вверх: вид CTA шапки ≥ 64em на `/zhk/**` (D88 п. 2) |
| `html.motion-ready` | Е | frame L2 | переходы постоянных слоёв разрешены |
| `.reveal-on` · `.is-in` | внутр. core | `motion.ts` | спрятан · вошёл |
| `.site-header.is-hidden` · `.subnav.is-on` | внутр. core | `header` | шапка спрятана (< 64em) · подменю ЖК < 64em показано |
| `hero-video.is-on` | внутр. complex | `<hero-video>` | видео видно |

Другие зоны читают состояние шапки и слоёв только через `:has()` (`html:has(.site-header.is-hidden) …`), без новых классов на `<html>`. Атрибутов `data-hero`, `data-vt`, `data-hero-video`, `data-video-toggle`, `data-av1`, `data-h264` и классов `scrolled`, `header-hidden`, `kbd-open`, `preview-open`, `has-hero-cta` в MVP нет (§40.15).

### §40.6.2 `src/components/ui/motion.ts` (core, L3)

≤ 0,8 КБ br (цель ≈ 0,4). Не входит в каркас: frame L2 делает `import('../ui/motion')`, если на странице есть `[data-reveal]` и `matchMedia('(prefers-reduced-motion: no-preference)').matches` (D46, §7.3 Ж; в P1 — ещё при `[data-frames]`). **Порт блока «A1 Reveal» из `furniture-site/site/src/scripts/motion.ts`**: хелпер `watch()` и два IO — `first` без отступа классифицирует (пересекающий вьюпорт пропускает, прочим ставит `.reveal-on` и передаёт `show`), `show` с `rootMargin: '0px 0px -12% 0px'` ставит `.is-in` и снимает наблюдение. Правки:
- селектор `[data-reveal]:not(.reveal-on)`; нет IO — выходим (всё видно);
- у `frame` `.is-in` ставится после `Promise.race([img.decode().catch(() => {}), new Promise((r) => setTimeout(r, 800))])`;
- `motion-ready` здесь не ставим (это frame, §40.4 п. 4); видео, «активный шаг», счётчики лент и аккордеоны «Сажени» не переносим.

### §40.6.3 CSS reveal (`src/styles/site.css`, core)

Скрытое — на `:not(.is-in)`, переход — на `.is-in`: прячется мгновенно (вне экрана), появляется анимированно. В критический CSS не кладём: `.reveal-on` появляется после `load`, когда `site.css` уже применён.

```css
[data-reveal="frame"] { position: relative; overflow: clip; }
[data-reveal="frame"] picture { display: block; overflow: clip; }   /* без условий: .reveal-on не меняет раскладку */
[data-reveal="draw"] { transform-box: fill-box; transform-origin: 0 50%; }
@media (prefers-reduced-motion: no-preference) {
  .reveal-on[data-reveal^="up"]:not(.is-in) { opacity: 0; translate: 0 var(--reveal-shift); }
  .reveal-on[data-reveal^="up"].is-in { transition: opacity var(--dur-5) var(--ease-emph), translate var(--dur-5) var(--ease-emph); }
  .reveal-on[data-reveal="up-1"].is-in { transition-delay: var(--stagger); }
  .reveal-on[data-reveal="up-2"].is-in { transition-delay: calc(2 * var(--stagger)); }
  .reveal-on[data-reveal="up-3"].is-in { transition-delay: calc(3 * var(--stagger)); }
  .reveal-on[data-reveal="frame"]:not(.is-in) picture { translate: 0 100%; }
  .reveal-on[data-reveal="frame"]:not(.is-in) img { translate: 0 -100%; scale: 1.08; }
  .reveal-on[data-reveal="frame"]:not(.is-in) .badge--ai { opacity: 0; }
  .reveal-on[data-reveal="frame"].is-in :is(picture, img) { transition: translate var(--dur-5) var(--ease-emph), scale var(--dur-5) var(--ease-emph); }
  .reveal-on[data-reveal="frame"].is-in .badge--ai { transition: opacity var(--dur-2) var(--ease-out) var(--dur-5); }
  .reveal-on[data-reveal="draw"]:not(.is-in) { scale: 0 1; }
  .reveal-on[data-reveal="draw"].is-in { transition: scale var(--dur-6) var(--ease-emph); }
}
@media (min-width: 64em) and (prefers-reduced-motion: no-preference) {
  .reveal-on[data-reveal="frame"].is-in :is(picture, img) { transition-duration: var(--dur-6); }
}
```
- **M2 без цветной шторки:** окно кадра открывается снизу вверх двумя встречными сдвигами (`picture` едет вверх, `img` внутри — вниз), картинка стоит на месте. Цвет фона секции не нужен — нет новой CSS-переменной. Метка ИИ (`.badge--ai`, D80) проявляется после окна; в `reduce`, без JS и в печати — видна сразу. M6 на том же `img` — та же кривая и `--dur-6`, конфликта нет.
- **Шкалы без inline `style`** (ядро §3 п. 13): `HorizonMeter` и полосы стройки — SVG `viewBox="0 0 240 8"`, трек `<rect width="240">`, заполнение `<rect width="{max(4, round(240 × min(km, 15) / 15))}" data-reveal="draw">` (вид — 30 §30.11; вариант со `scaleX(var(--k))` не берём: `--k` пришлось бы писать в `style`). Анимируется `scale` до готовой ширины. Подписи «12 км», «К1 · 72 %» — HTML, статичны. Ряды шкал рисуются одновременно, каскада нет.
- **Линия M27** — элемент 1 px в `SectionHeader` с `data-reveal="draw"`; сам заголовок — `up`. Вложение `draw` в `up` — единственное разрешённое вложение reveal.
- **Где можно** (`[motion-scope]`): `up*`, `frame`, `draw` — на `.page--show`; на T08, T11, T24 — только `draw`. Только заголовок секции, карточка, кадр целиком, заполнение шкалы, линия; абзацы — нет. `frame` — ровно один `img`, ≤ 6 на странице. В лентах scroll-snap — на ленте целиком (`up`), не на кадрах (иначе кадры «всплывают» при свайпе).
- **Запрещено** на и внутри: hero (первая `section` в `main`), `[data-lcp]`, `h1`, `[data-ad]`, `[data-disclaimer]`, `[data-price]`, `form`, `table`, `dialog`, `[popover]`, шапки, подменю, бара, футера.

### §40.6.4 Шапка и подменю M18, бар M19 (frame L2: `header`, `mobilebar`)

Порт «Сажени» (`header.ts` → frame, 60 §60.3): скролл `passive` + rAF, `scrollY` — только в rAF, layout не читаем. `H` = `--header-h`, читается один раз при инициализации (`getComputedStyle`), не в обработчиках.

- **Шапка < 64em, страница без подменю ЖК:** вниз > 4 px при `y ≥ 200` → `.site-header.is-hidden`; снимается вверх > 4 px, при `y < 200`, `focusin` в шапке, `dialog[open]`, `:popover-open`. При `reduce` не прячется. ≥ 64em не прячется.
- **`/zhk/**` < 64em** (D88 п. 2): `y > H` → шапка `.is-hidden` и `.subnav.is-on` (полоса 48, `position: fixed`, сверху); `y ≤ H` — обратно. Шапка при прокрутке вверх не возвращается. При `reduce` — та же смена мгновенно. ≥ 64em подменю — `sticky` под шапкой, без движения.
- **IO на `[data-hero-cta]`** (один на страницу), `rootMargin: -{H}px 0px 0px 0px`, пороги `[0, 0.99]`: `intersectionRatio ≥ 0,99` → `html.cta-in-view`, иначе снять; `boundingClientRect.bottom ≤ rootBounds.top` → `html.hero-passed`, иначе снять. ◀ нет — SSR ставит `hero-passed`, IO не создаётся.
- **CTA шапки по `hero-passed`** (D88 п. 2) — смена цвета и подложки `--dur-2`, без сдвига; что меняется — 30.
- **Бар** виден по умолчанию; прячется при `.cta-in-view`, модальном диалоге, открытом `#cell-preview`, фокусе в текстовом поле (это и есть «клавиатура»: viewport с `interactive-widget=resizes-content` поднял бы fixed-бар над ней). JS для клавиатуры не нужен. `--dock-base`, `--cookie-h` `mobilebar` пишет без анимации.
- После инициализации `header` и `mobilebar`: `requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add('motion-ready')))`.

```css
/* layout.css (критический) — состояния */
html.cta-in-view .mobile-bar,
html:has(dialog[open]:modal, #cell-preview:popover-open) .mobile-bar,
html:has(:is(input:not([type]), input:is([type="text"], [type="tel"], [type="email"], [type="search"], [type="number"]), textarea):focus) .mobile-bar {
  translate: 0 calc(100% + env(safe-area-inset-bottom)); visibility: hidden; }
@media (max-width: 63.99em) {
  .site-header.is-hidden { translate: 0 -100%; }
  .subnav:not(.is-on) { translate: 0 -100%; visibility: hidden; }
}
/* site.css — переходы */
@media (prefers-reduced-motion: no-preference) {
  .motion-ready :is(.site-header, .subnav) { transition: translate var(--dur-3) var(--ease-out), visibility var(--dur-3),
      background-color var(--dur-2) var(--ease-out), color var(--dur-2) var(--ease-out); }
  .motion-ready .mobile-bar { transition: translate var(--dur-3) var(--ease-out), visibility var(--dur-3); }  /* visibility: видим всю дорогу */
  html:has(#cell-preview:popover-open) .mobile-bar { transition: none; }   /* превью встаёт в слот, бар уходит сразу */
}
```
`top` у липких слоёв не двигаем — только `translate` (03 §3). Липкие элементы зон под шапкой следуют за ней через `html:has(.site-header.is-hidden)`.

### §40.6.5 Оверлеи

Паттерн: базовое правило несёт полный `transition` (выход), открытое — длительность и кривую входа, `@starting-style` — точку входа; `display` и `overlay` — `allow-discrete`. Где `overlay` нет (Safari, Firefox), выход из top layer мгновенный — допустимо.

| Класс · id | Что | Точка входа | Вход | Выход |
|---|---|---|---|---|
| `.dlg` | `<Dialog>`: `#lead`, `#quiz`, `#menu`, лайтбокс, `#napisat` ≥ 37,5em (панель 400 справа снизу) | `opacity: 0; translate: 0 12px` (лайтбокс — `scale: .98`) | `--dur-3` out | `--dur-2` in |
| `#plan-viewer` | полноэкранный вьюер | только `opacity: 0` | `--dur-2` out | `--dur-2` in |
| `.sheet` < 37,5em | `<Sheet>` снизу, 92dvh, радиус 16 | `translate: 0 100%` | `--dur-sheet` sheet | `--dur-sheet-out` in |
| `.sheet` ≥ 37,5em | справа 440 / 560 / 960 (04 §7.4) | `opacity: 0; translate: 32px 0` | то же | то же |
| `#cell-preview` | `popover="manual"` в слоте бара (D91 п. 6) | `translate: 0 100%` | `--dur-3` sheet | `--dur-2` in |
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
  /* #plan-viewer, .sheet, #cell-preview:popover-open, ::backdrop, .mega:not([hidden]), .pop:popover-open, .toast:popover-open — так же по таблице */
}
@media (prefers-reduced-motion: reduce) {
  :is(.dlg, .sheet, #cell-preview, .toast, .mega, .pop) { transition: opacity 150ms linear, overlay 150ms allow-discrete, display 150ms allow-discrete; }
  :is(.dlg, .sheet):not([open]), :is(#cell-preview, .toast):not(:popover-open) { opacity: 0; }
  @starting-style { :is(.dlg, .sheet)[open], :is(#cell-preview, .toast):popover-open { opacity: 0; } }
}
```
- Мега-меню: открыть через 150 мс после `pointerenter`, закрыть через 300 мс после `pointerleave` (03 §3); клик и клавиатура — сразу. Кадры `ZhkCard menu` — `loading="lazy"`; на первый `pointerenter`/`focusin` пункта им ставится `loading = 'eager'`, чтобы загрузка шла во время задержки 150 мс.
- В шторках `overscroll-behavior: contain`; фон не скроллится: `html:has(dialog[open]:modal) { overflow: hidden }` (03 §13) и `html { scrollbar-gutter: stable }` — страница не прыгает на ширину полосы. Шторки с `pushState` (03 §2.2): «назад» вызывает тот же `close()` и ту же анимацию.
- Каскада пунктов меню нет. Ручки у шторки нет (жест — P1; нерабочая ручка обманывает).

### §40.6.6 Кнопки, ссылки, поля, вкладки, аккордеон (M25)

| Элемент | Переход |
|---|---|
| Кнопка | подложка, цвет, рамка `--dur-2` (всегда); `:active` `scale: .98` `--dur-1` (`no-preference`); Tertiary — стрелка `translate: 4px 0` `--dur-2` |
| Ссылка | `text-decoration-thickness` 1→2 px и цвет `--dur-2` |
| Поле | `border-color` `--dur-1`; ошибка — мгновенно (`triangle-alert` + текст), без shake |
| Загрузка | спиннер 16 `rotate` 1turn 800 мс linear infinite + «Отправляем…» + `aria-busy` (04 §7.1); при `reduce` его останавливает страховка §40.3 |
| Вкладка (`tab-set`, APG) | панель `[role="tabpanel"]:not([hidden])` `@starting-style { opacity: 0 }` → 1 за `--dur-2`; индикатор свой у каждой вкладки, не «едет» |
| Аккордеон (FAQ, `<details>` формы показа D86) | шеврон `rotate: 180deg` `--dur-2`; высота — ниже, где есть `::details-content`, иначе мгновенно |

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

- **Чип** (checkbox + `:has(:checked)`, 04 §7.1): подложка, цвет, рамка `--dur-1`. ✓: состояние вне media (`opacity: 0; scale: .6` → 1 при `:checked`), переход `--dur-1` — в `no-preference`. Ширина не анимируется (место под ✓ — 30). Ноль (`aria-disabled`) — только цвет.
- **Ползунок:** без переходов, ручка и `<output>` идут за пальцем; гистограмма перекрашивается мгновенно.
- **Счётчики** «Показать 37 квартир», «Найдено {n}»: текст — мгновенно на каждом `input`; `role="status"` — debounce 400 мс (07 §4.2).
- **Шторка `#filters`** (< 64em) — M16; пока открыта — только фасеты и счётчик, выдачу не рендерим (03 §6.3). **Любое закрытие (✕, Esc, «назад», фон, «Показать») = «Показать»** (D91 п. 2); сброс — только «Сбросить». Фокус при открытии — на `<legend>` группы, кнопкой которой открыли, иначе на заголовок шторки.
```ts
const yieldToMain = (): Promise<void> => (globalThis as any).scheduler?.yield?.() ?? new Promise((r) => setTimeout(r, 0));
sheet.addEventListener('close', async () => {   // одно событие на все способы закрытия
  await yieldToMain();                           // выход шторки стартует в кадре закрытия — INP меряет до рендера
  renderResults(state);                          // клон <template id="tpl-lot-{variant}">, ≤ 24 узла за кадр (60 §60.8.2)
  resultsHeading.focus({ preventScroll: true }); // H2 «Найдено {n}»
  resultsHeading.scrollIntoView({ block: 'start' });
});
showBtn.addEventListener('click', () => sheet.close());
```
- **Новые карточки** (клиентский рендер, «Ещё 24»): `.is-live` на контейнере выдачи с первого клиентского рендера, SSR-карточки не анимируются; `.results.is-live > * { animation: m-fade var(--dur-2) var(--ease-out) both }` в `no-preference`, `@keyframes m-fade { from { opacity: 0 } }`.
- **Ожидание:** `aria-busy="true"` сразу; скелетон `chalk-100` без shimmer — через 300 мс (04 §7.6); заход с `?` — `min-block-size` по SSR (ядро §3 п. 8). **Ошибка JSON** (D91 п. 3) — строка `status-warn` и [Повторить] мгновенно.
- **Активные фильтры:** новый чип `@starting-style { opacity: 0; scale: .96 }` → 1 за `--dur-1`; удаление мгновенно. Пустой результат — мгновенно. Переключателя «Плитка · Список» в MVP нет (P1).

### §40.7.2 Шахматка (lot; D43, D91)

- **Ячейки без переходов** (146 ячеек, INP). Hover (`(hover:hover) and (pointer:fine)`) — фон `free-hover` и `outline: 2px solid var(--pine-700); outline-offset: -2px`; фокус — кольцо 04 §7.0.
- **Фильтр** (`<lot-filter mode="chess">`): вид совпавших и не подошедших — D43 (`--cell-muted`, рамка 1 `chalk-300`, текст `stone-700`, `.vh`; штриховка — только `reserved`), без `opacity`; все классы ячеек меняются за один кадр.
- **Тап на touch** (тип — из последнего `pointerdown.pointerType`; мышь и клавиатура идут на лот) открывает `#cell-preview` (D91 п. 6): бар уходит мгновенно (§40.6.4), превью входит снизу за `--dur-3` `--ease-sheet`; выход — ✕ и Esc за `--dur-2` in, фокус — обратно на ячейку. Тап по другой ячейке — содержимое меняется мгновенно, у ячейки кольцо 2 px; повторный тап по той же — переход на лот. Данные не пришли за 300 мс — скелетон с номером и ценой из ячейки. `reduce` — fade 150 мс. Остров `chess-grid` ≤ 3 КБ br.
- **Скролл секции** — когда ширина ячейки по D43 < 32: `scroll-snap-type: x proximity`, тени краёв — `background-attachment: local`, без JS.

### §40.7.3 Планировка и вьюер (plans — SVG, lot — `<plan-viewer>`; D45)

**Слой мебели:** чип-чекбокс «Мебель» (04 §7.1) — `:has(:checked)` показывает слой `plan-*` мебели, 0 JS, работает без JS; `opacity` группы `--dur-2`. Подписи — `<text>` (D77), не скрываются.

**Полноэкранный вьюер** — `<dialog id="plan-viewer">` (вход только `opacity`, §40.6.5), холст с клоном инлайн-SVG (у клона `id` с префиксом `z-`). Остров `src/components/lot/islands/plan-viewer.ts`, `data-load="intent"`, T07, T08, ≤ 2 КБ br.

| Действие | Поведение |
|---|---|
| Масштаб | `s ∈ [1, 4]`; при `s = 1` план вписан (`contain`), сдвиг 0 |
| [+] [−] [Сброс] | `k = 1,5` / `1/1,5` вокруг центра; «Сброс» — текстовая кнопка (D45); анимация `--dur-2` |
| Двойной тап / клик | `s < 1,75` → 2,5 в точке, иначе → 1; `--dur-3`; окно 300 мс, ≤ 24 px |
| Pinch · Pan | `k = dist/distPrev` вокруг середины + сдвиг середины · один указатель при `s > 1` |
| Колесо | `k = exp(−deltaY × 0,002)` у курсора, без анимации; `passive: false` только на холсте |
| Клавиатура (`tabindex="0"`) | `+` `=` `−` — как кнопки, `0` — сброс, стрелки — 48 px |
| За границей | возврат за `--dur-2` |
| Подпись | `<output>` «Масштаб 150 %» в конце жеста |

**Формулы.** `P` — точка от центра холста, `t = (tx, ty)`: `s' = clamp(s·k, 1, 4)`, `t' = P − (P − t)·s'/s`; `|tx| ≤ max(0, (s'·w₀ − W)/2)`, `|ty| ≤ max(0, (s'·h₀ − H)/2)` (`w₀ × h₀` — вписанный план, `W × H` — холст, из `ResizeObserver`); `transform: translate(tx px, ty px) scale(s)`, `transform-origin: 50% 50%`.

**Реализация:** Pointer Events + `setPointerCapture`; `pointermove` пишет координаты, `transform` — раз за кадр в rAF; на жест `will-change: transform` через CSSOM, снять через 150 мс после конца (SVG перерастрируется резко); анимированные действия — класс `.is-animating` (`transition: transform var(--dur-2) var(--ease-out)`), снять по `transitionend`; `touch-action: none` только на холсте (D45), `gesturestart` → `preventDefault()` (Safari); `reduce` — без `transition`; закрытие сбрасывает состояние; параметр `plan_zoom` — 80-conversion.

### §40.7.4 Генплан и схема этажа (plans, lot)

- Корпус генплана и позиция на схеме этажа (классы `plan-*` — у plans): hover и `:focus-visible` — заливка `pine-50`, обводка `pine-700` 2 (04 §8), `fill`, `stroke` за `--dur-2`, толщина мгновенно. Продан — штриховка без hover; `concept` — пунктир без hover. Позиция лота на схеме — статично, без пульсации.
- Генплан лота и превью генплана — файлы `<img>` (D65, D77): без hover и анимации.
- Hash `#k2`, `#k2-e7` на T10 (D29): панель `@starting-style { opacity: 0; translate: 0 8px }` → 0 за `--dur-2`, выход мгновенный.

### §40.7.5 Карточки, ♡ ⇄, тост

- **M6/M7** — в `(hover:hover) and (pointer:fine) and (prefers-reduced-motion: no-preference)`, триггер `:is(:hover, :focus-within)` карточки: фото `ZhkCard` и фото-карточек — `scale: 1.03` `--dur-6` emph; план `LotCard`, `PlanCard` — `scale: 1.02` `--dur-4`; стрелка — `translate: 4px 0` `--dur-2`. Бокс кадра `overflow: clip`; теней нет (04 §6); `.badge--ai` вне `img`.
- **♡ ⇄** (`[data-act]`, `aria-pressed`): pop запускает обработчик клика, не селектор — иначе при восстановлении из `localStorage` сердца «прыгнут» при загрузке. Клик → `aria-pressed="true"` + `.is-pop`, снять по `animationend`; бейдж «♡ 3» — тот же класс. `.is-pop .icon, .badge.is-pop { animation: m-pop var(--dur-3) var(--ease-pop) }` в `no-preference`; `@keyframes m-pop { from { scale: .6 } }`.
- **Тост** — §40.6.5; один за раз, новый заменяет старый без выхода.

### §40.7.6 Калькулятор, квиз, формы (buy, convert)

- **Калькулятор** (`<Raschet>`: `#raschet`, `#rassrochka`): ползунки без переходов; итог и суммы — мгновенно, без «кручения»; `aria-live="polite"` debounce 400 мс; полоса долей (если есть) — `scale`/`translate`, SSR через SVG-атрибуты; порядок в `[data-ad]` не меняем (ядро §6.5), `[data-ad]` на странице один (D85). Липкой сводки нет (D88 п. 4).
- **Квиз** (`#quiz`, шаг — клон `<template id="tpl-quiz-step">`): новый шаг `.quiz-step` — `@starting-style { opacity: 0; translate: 0 8px }` → 0 за `--dur-3`, старый удаляется мгновенно; автопереход — только после выбора указателем (`event.detail > 0`) через 250 мс, с клавиатуры — «Далее»; фокус — `<legend>` шага с `preventScroll`; прогресс «Шаг {n} из {N}» — сегменты, подложка `--dur-2`; результат — `m-fade`.
- **`<LeadForm>`:** успех заменяет форму с `@starting-style { opacity: 0 }` `--dur-2` (пауза `stub` 400 мс — меньше окна `hadRecentInput`, CLS 0); ошибка — мгновенно, фокус на первое поле; `<details>` короткой формы (D86) — аккордеон M25. `reduce` — всё мгновенно.

### §40.7.7 Галерея и стройка (complex)

- **`GalleryStrip` T03** (D89 п. 2): лента `scroll-snap-type: x mandatory`, без острова и автопрокрутки; кадр — ссылка на T13; reveal — только у ленты целиком.
- **Лайтбокс T13** (`<gallery-view>`, `intent`, ≤ 1,5): `.dlg` на `pine-950`, открывается на кликнутом кадре (`items[i].scrollIntoView({ inline: 'start', block: 'nearest' })` сразу после `showModal()`); ‹ › — `items[i ± 1].scrollIntoView({ behavior: motionOK ? 'smooth' : 'auto', inline: 'start', block: 'nearest' })` (размеры в обработчике не читаем); «{i} / {n}» — IO в ленте, порог 0,6 (логика `[data-track]` «Сажени»); pinch нативный.
- **Стройка M22** (T11 — одна страница, 4 месяца, D47; T24; блоки T01/T03): полосы «К1 · 72 %» — SVG §40.6.3, заполнение `data-reveal="draw"`, проценты — текст из `progress`.

---

## §40.8 View Transitions (M8)

### §40.8.1 MVP — только CSS (§1.2 В)

Cross-document VT: root-fade и шапка — своя группа. 0 JS: `vt.ts`, `pageswap`/`pagereveal`, `data-vt` и морф — P1. Только `no-preference`; Firefox — обычная навигация; hash-переходы VT не касаются; назад/вперёд — тот же root-fade.

**CSS — в инлайн-критическом `base.css`** (opt-in нужен до первой отрисовки новой страницы, а `site.css` — в `<body>`), ≈ 0,15 КБ br:
```css
@media (prefers-reduced-motion: no-preference) {
  @view-transition { navigation: auto; }
  ::view-transition-group(*) { animation-duration: var(--dur-vt); animation-timing-function: var(--ease-in-out); }
  .site-header { view-transition-name: site-header; }
}
```
- Кадры root и шапки — штатные UA-кроссфейды (`plus-lighter`): одинаковые пиксели старой и новой страницы не мигают. Свои `@keyframes` с разными кривыми для old/new (как в «Сажени») не берём — сумма прозрачностей ≠ 1 даёт вспышку на светлом фоне.
- Шапка, спрятанная на старой странице (< 64em), въезжает своей группой за `--dur-vt` — допустимо.
- `DemoBar` и бару имя не даём: на прокрученной странице плашка вне экрана — группа «приехала» бы сверху.

### §40.8.2 P1
Морф «кадр `ZhkCard` → hero ЖК» (порт `furniture-site/site/src/scripts/vt.ts` + `pagereveal` из `PREPAINT` «Сажени», группа `zhk-media`, `--dur-4` emph; спайк: LH 100 T01/T03, Safari 18.2); «план → лот» (`lot-plan`, `object-fit: contain`); same-document VT выдачи ≥ 64em (`startViewTransition(render)`, `match-element`, `skipTransition()` при > 24 карточках или пустом результате); морф в лайтбокс; обратный морф. Атрибут для морфа вносит ядро в §7.3 Е вместе с P1.

---

## §40.9 Hero-видео V1 (M4)

**Ядро** (D39, §3 п. 16, §6.1): только V1, только T01, ≥ 64em, **только по клику ▶** (`PUBLIC_HERO_VIDEO=click` до и после Blaze; режим `auto` — P1); **2 файла** — AV1 1080 ≤ 0,9 МБ и H.264 1080 ≤ 1,5 МБ, выбор по `canPlayType`; нет запросов < 64em, при `reduce`, `saveData`, 2g/3g и без клика; кнопка 44 × 44; 3 цикла → кроссфейд в `<picture>`. QA — `ffprobe` + шов «кадр 0 ↔ постер»; фасады и петля — приёмка арт-директора. Генерация — 90 §90.11; композит, AV1 1440/720, `auto`, «День · Вечер», V2 — P1.

### §40.9.1 Разметка и CSS (complex)

Есть запись `V1` в манифесте — hero T01 рендерит остров; нет записи — обычный `<div class="hero__media">` с `<picture>`, без видео и кнопки.
```html
<section class="hero">
  <hero-video class="hero__media" data-load="idle" data-media="(min-width: 64em)">
    <picture>…<img class="hero__img {класс фокуса}" fetchpriority="high" data-lcp …></picture>
    <video class="hero__video {тот же класс фокуса}" width="1920" height="1080" muted playsinline preload="none"
      disablepictureinpicture disableremoteplayback aria-hidden="true" tabindex="-1"></video>
    <template>
      <source src="/video/v1.{sha8}.av1-1080.mp4" type='video/mp4; codecs="av01.0.08M.08"'>
      <source src="/video/v1.{sha8}.h264-1080.mp4" type='video/mp4; codecs="avc1.640028"'>
    </template>
    <button type="button" class="hero__vbtn" aria-pressed="false" hidden><Icon name="play" /><Icon name="pause" /><span class="vh">Фоновое видео</span></button>
  </hero-video>
  <div class="hero__plate">…H1, лид, CTA…</div>
</section>
```
- **Источники — в `<template>`:** до клика инертны (0 запросов в любом браузере, независимо от `preload`); после клика браузер сам выбирает первый `<source>`, чей `type` проходит `canPlayType` (D39) — AV1 в Chromium, Firefox и Safari с аппаратным декодером, иначе H.264. Своих атрибутов с путями нет; пути — из записи `V1`.
- `src` и `poster` у `<video>` нет: постер — `<picture>` под видео, видим всегда. Кадр совпадает: на ≥ 64em hero T01 берёт мастер `vl-EXT` 16:9 без кропа, у `img` и `video` — один класс фокуса (`object-fit: cover` + `object-position` из `focus`). Готовый кроп для hero T01 ≥ 64em не используем — видео и постер разъедутся.
- Кнопка — правый нижний угол кадра, отступ 24; подложка `chalk-50` α 0,84, иконка ink-900 (≥ 7:1, 04 §7.5), фокус 04 §7.0; ▶ — инлайн-символ 1Э (D77), ⏸ — из спрайта; видимый текст подписи — 70 §70.14.6. Метка ИИ кадра (`.badge--ai`) — над видео (`z-index: 2`), не под кнопкой.

`src/styles/zhk/critical/hero.css` (инлайн, T01–T03, ≈ 0,25 КБ br; `.hero__video` должен быть в критическом CSS — иначе бокс 1920 × 1080 до `site.css` даёт CLS):
```css
.hero__media { display: block; position: relative; overflow: clip; }
.hero__video, .hero__vbtn { display: none; }
@media (min-width: 64em) and (prefers-reduced-motion: no-preference) {
  .hero__video { display: block; position: absolute; inset: 0; inline-size: 100%; block-size: 100%; object-fit: cover;
    opacity: 0; pointer-events: none; transition: opacity var(--dur-5) var(--ease-in-out); }
  hero-video.is-on .hero__video { opacity: 1; }
  .hero__vbtn:not([hidden]) { display: grid; place-items: center; position: absolute; inset-block-end: 24px; inset-inline-end: 24px;
    inline-size: 44px; block-size: 44px; z-index: 2; }
  .hero__vbtn[aria-pressed="true"] svg:first-of-type, .hero__vbtn[aria-pressed="false"] svg:last-of-type { display: none; }
}
@supports (animation-timeline: scroll()) { @media (min-width: 64em) and (prefers-reduced-motion: no-preference) {   /* M3: T01, T03 */
  .hero__media { animation: hero-out linear both; animation-timeline: scroll(root); animation-range: 0 100vh; }
  .hero__plate { animation: plate-out linear both; animation-timeline: scroll(root); animation-range: 0 100vh; }
} }
@keyframes hero-out { to { scale: 1.06; } }
@keyframes plate-out { to { translate: 0 -40px; } }
```
M3 масштабирует обёртку целиком (слои не расходятся); `opacity` плиты не трогаем — на ней текст («opacity .6» из 05 M3 не берём). Регресс LH на T01/T03 — M3 выключаем, не чиним.

### §40.9.2 Автомат

- **Пригодность** (один раз в `connectedCallback`; ширину уже проверил загрузчик по `data-media`): `no-preference`, нет `saveData`, `effectiveType` не `slow-2g`/`2g`/`3g`, есть `<template>`. Нет — ничего не делаем: кнопка `hidden`, запросов нет. Да — `button.hidden = false`.
- **Состояния** `idle → playing → ended → playing`, переходы только кнопкой и концом циклов:
  - кнопка в `idle`/`ended` → `playing`: при первом старте в `<video>` клонируется `<template>`; `loop = true`, `currentTime = 0`, `aria-pressed="true"`, `play()`; `.is-on` — на событии `playing` (не на клике: кроссфейд идёт уже из первого кадра);
  - кнопка в `playing` → `ended`; конец 3-го цикла → `ended`: снять `.is-on` (кроссфейд 600 мс в `<picture>`), `aria-pressed="false"`, через 650 мс `pause()`.
- **Циклы:** скачок `currentTime` назад > 1 с — новый цикл; в начале 3-го `loop = false`; кроссфейд стартует при `t ≥ duration − 0,6`. Опоздал (шаг `timeupdate` до 250 мс) — видео стоит на последнем кадре, а он равен первому (петля start = end).
- **Сбои и среда:** `play()` отклонён (нет подходящего `<source>`, ошибка декодера) → `ended` сразу и кнопка `hidden`; `pageshow.persisted` → `ended` сразу; смена на `reduce` → `ended` сразу и кнопка `hidden`.
- Пауза вне вьюпорта и при скрытой вкладке не нужна: ролик идёт ≤ 15 с (3 × 5 с). Кнопка закрывает WCAG 2.2.2.
- Цель `video_play` `{id: 'V1'}` — один раз на первое `playing` (80 §80.14, `goal()` из frame).

### §40.9.3 Реализация (`src/components/zhk/islands/hero-video.ts`, complex, ≤ 0,9 КБ br)

Тег `<hero-video>`, `data-load="idle"`, `data-media="(min-width: 64em)"` (§7.3 Ж); модуль только вызывает `customElements.define`, подписки — через `AbortController` (60 §60.8.2). Эскиз — норматив поведения, не текста:
```ts
const FADE = 0.6; // = --dur-5; goal() — из frame (60 §60.8.1)
customElements.define('hero-video', class extends HTMLElement {
  #ac = new AbortController();
  connectedCallback() {
    const v = this.querySelector('video')!, b = this.querySelector('button')!, t = this.querySelector('template');
    const c = (navigator as any).connection, rm = matchMedia('(prefers-reduced-motion: reduce)');
    if (!t || rm.matches || c?.saveData || /2g|3g/.test(c?.effectiveType ?? '')) return;
    const on = (el: EventTarget, ev: string, f: (e: any) => void) => el.addEventListener(ev, f, { signal: this.#ac.signal });
    let state = 'idle', cycle = 0, last = 0, sent = false;
    const end = (now = false) => { if (state !== 'playing') return; state = 'ended';
      this.classList.remove('is-on'); b.setAttribute('aria-pressed', 'false'); setTimeout(() => v.pause(), now ? 0 : FADE * 1000 + 50); };
    const off = () => { end(true); b.hidden = true; };
    const start = () => { if (!v.firstElementChild) v.append(t.content.cloneNode(true));
      state = 'playing'; cycle = 0; last = 0; v.loop = true; v.currentTime = 0;
      b.setAttribute('aria-pressed', 'true'); v.play().catch(off); };
    on(b, 'click', () => (state === 'playing' ? end() : start()));
    on(v, 'playing', () => { this.classList.add('is-on'); if (!sent) { sent = true; goal('video_play', { id: 'V1' }); } });
    on(v, 'timeupdate', () => { const x = v.currentTime; if (x + 1 < last && ++cycle === 2) v.loop = false; last = x;
      if (cycle >= 2 && x >= v.duration - FADE) end(); });
    on(v, 'ended', () => end());
    on(window, 'pageshow', (e) => e.persisted && end(true));
    on(rm, 'change', () => rm.matches && off());
    b.hidden = false;
  }
  disconnectedCallback() { this.#ac.abort(); }
});
```
Отдельного vitest нет: поведение покрывает e2e `[hero-video]` (§40.12 п. 5).

### §40.9.4 Кодирование (`scripts/media/encode-video.mjs`, media)

**Вход** — ролик, принятый по 90 §90.11 п. 1–3 и 8: `media/raw/v1/v1-loop.mp4`, 24 fps, ровно `N` кадров (120 — петля Kling start = end, кадр 121 отброшен; 108 — петля `xfade`), ≥ 1920 × 1080. Скрипт — Node, вызывает системные `ffmpeg`/`ffprobe` (нет — `exit 1`):
```bash
IN=media/raw/v1/v1-loop.mp4
N=$(ffprobe -v error -count_frames -select_streams v:0 -show_entries stream=nb_read_frames -of csv=p=0 "$IN")
CS="-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv"
VF="fps=24,scale=1920:1080:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p"
ffmpeg -y -i "$IN" -an -frames:v $N -vf "$VF" -c:v libsvtav1 -preset 4 -crf 35 -g $N $CS -movflags +faststart out/av1-1080.mp4
ffmpeg -y -i "$IN" -an -frames:v $N -vf "$VF" -c:v libx264 -preset slow -crf 23 -profile:v high -level 4.0 -g $N $CS -movflags +faststart out/h264-1080.mp4
```
| Файл (`public/video/`, Git LFS — D95) | `codecs` | Бюджет |
|---|---|---|
| `v1.{sha8}.av1-1080.mp4` | `av01.0.08M.08` | ≤ 0,9 МБ |
| `v1.{sha8}.h264-1080.mp4` | `avc1.640028` | ≤ 1,5 МБ |

- `-g N` — один ключевой кадр, на кадре 0 (петля `loop` прыгает на него). `out_color_matrix=bt709` обязателен: иначе swscale делает RGB → YUV по BT.601, а браузер читает HD как BT.709 — цветовой шов кроссфейда.
- Превышение бюджета → `crf += 2`, ≤ 3 повторов, дальше — `exit 1` (решение — 90 §90.11, фолбэк «без видео»).
- `{sha8}` — первые 8 hex `sha256` своего файла; старые `v1.*.mp4` скрипт удаляет; запись `V1` в манифесте и `media/qa/v1.json` пишет он же (§40.9.5, §40.9.6).

### §40.9.5 Манифест и хостинг

Запись `V1` в `src/data/media-manifest.json` — ровно поля канона (§7.3 А5, D95):
```json
"V1": {"kind": "video", "poster": "vl-EXT", "w": 1920, "h": 1080, "fps": 24, "frames": 120, "loops": 3,
  "av1": "/video/v1.3f9a1c2e.av1-1080.mp4", "h264": "/video/v1.8b04d7aa.h264-1080.mp4",
  "bytes": {"av1": 874213, "h264": 1402331}, "ai": true}
```
Результаты QA в манифест не пишем — они в `media/qa/v1.json` (в git, зона media). Хостинг: строка `/video/**` в `FILES` (`lib/routes.ts`, D92) → `hosting.config.mjs` (core): `Cache-Control: public, max-age=31536000, immutable`, `Content-Type: video/mp4`, `Range` → `206` (без него WebKit не играет mp4); CSP `media-src 'self'` (07 §9). На Spark видео скачивают только нажавшие ▶ (D72).

### §40.9.6 QA и приёмка (`encode-video.mjs` → `media/qa/v1.json`)

| Проверка | Как | Порог |
|---|---|---|
| Размеры | `stat` | бюджеты §40.9.4 |
| `ffprobe` | кодек, профиль, уровень, 1920 × 1080, `24/1`, `nb_frames = N`, нет аудио, `color_space = bt709`, `moov` раньше `mdat` в первых 64 КБ | точно |
| Шов «кадр 0 ↔ постер» (D39) | кадр 0 каждого файла против мастера `vl-EXT`, уменьшенного sharp `lanczos3` до 1920 × 1080: `ffmpeg -i out/av1-1080.mp4 -i poster-1920.png -lavfi "[0:v]select=eq(n\,0),format=rgb24[a];[1:v]format=rgb24[b];[a][b]ssim" -f null -`; ΔE00 — среднее по пикселям в Lab (sharp) | SSIM ≥ 0,98, ΔE00 ≤ 2 |
| Фасады и петля | **приёмка арт-директора:** контактный лист (кадры 0, N/2, N−1 и постер рядом, `ffmpeg tile`) + просмотр в Chrome (AV1) и Safari (H.264) на 1440 × 900 — фасады не «плывут», нет псевдотекста, шов петли и кроссфейд в постер не видны | `review: {facade: "ok", loop: "ok", date}` в `media/qa/v1.json` |

Не прошло (шов или приёмка) — ретрай из пула (90 §90.11, ≤ 1), затем фолбэк: записи `V1` нет, hero без видео, решение Антона. Композит (маски, LUT, `phaseCorrelate`) — P1. `media/qa/v1.json`: `{files: {av1: {bytes, crf}, h264: {bytes, crf}}, ffprobe: {...}, seam: {av1: {ssim, dE00}, h264: {ssim, dE00}}, review: null | {...}}`.

---

## §40.10 Браузеры и фолбэки

Версии — MDN BCD на 01.11.2026 (05 §2); всё под `@supports`, фич-детектом или деградирует само.

| Фича | Chromium | Safari | Firefox | Где | Без поддержки |
|---|---|---|---|---|---|
| Cross-doc VT | 126+ | 18.2+ | нет | M8 | обычная навигация |
| Scroll-driven | 115+ | 26+ | 159+ | M3 | статично |
| `@starting-style`, `allow-discrete`, Popover, `:has()`, `linear()`, `translate`/`scale`/`rotate` | Baseline 2022–2024 | | | везде | вход без анимации |
| `overlay` в `transition` | да | нет | нет | выход из top layer | выход мгновенный |
| `::details-content` · `interpolate-size` | да · да | да · нет | по BCD на спайке | аккордеон | мгновенно |
| Invoker `command` · `closedby` | 135+ · 134+ | 26.2+ · нет | 144+ · 141+ | диалоги | фолбэк `dialog-fallback` (07 §4.6) |
| `scheduler.yield()` | да | нет | по BCD | фильтры | `setTimeout(0)` |
| AV1 в `<video>` | да | с аппаратным декодером (A17 Pro, M3+) | да | V1 | `<source>` H.264 |

Руками перед ревью (§6.7): iOS Simulator 18.2 и 26.2 (шторки, меню, подменю ЖК, бар и фокус в поле, превью ячейки); Safari macOS (root-fade VT, H.264, шов и кроссфейд V1); Firefox (M3, диалоги, навигация без VT; Playwright `firefox-1440` — P1). Итоги — в `docs/REPORT.md`.

---

## §40.11 Бюджет производительности

### §40.11.1 JS (br q11; слои — D46, 60 §60.8.1)

| Модуль · зона | Когда | Бюджет |
|---|---|---|
| `header`, `mobilebar` (frame L2) · core | `load` + idle (≤ 2 с) или первый ввод | 1,0 · 0,8 (в L2 ≤ 4,0) |
| `src/components/ui/motion.ts` · core | L3: `[data-reveal]` и `no-preference` | ≤ 0,8 (цель ≈ 0,4) |
| `hero-video` · complex | остров, `idle`, `(min-width: 64em)`, T01 | ≤ 0,9 |
| `plan-viewer` · lot | `intent`, T07, T08 | ≤ 2 (D45) |
| `chess-grid` · lot | `intent`, T09 | ≤ 3 |
| `gallery-view` · complex | `intent`, T13 | ≤ 1,5 |
| VT | — | 0 |

Старт T01: каркас 5,15 (+ 0,85 `cookie-banner` при `PUBLIC_YM_ID`) + `motion` ≈ 0,4 + `hero-video` ≤ 0,9 — ≤ 7,3 ≤ 9 (§6.1). T08: каркас + `motion` ≤ 9. T02, T11, T24, `/o-kompanii/` («прочие» ≤ 6) в демо: 5,15 + ≈ 0,4 ≈ 5,6. Остальные страницы `motion.ts` не грузят (§40.1 п. 8).
CSS: инлайн — VT ≈ 0,15 (`base.css`) + hero ≈ 0,25 (`zhk/critical/hero.css`) + состояния слоёв (`layout.css`); в `site.css` ≤ 1,5 КБ br — reveal, оверлеи, M25, переходы слоёв; движение каталога — в `catalog.css`, калькулятора — в `buy.css`.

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
- В `click`/`input`/`pointerdown` layout не читаем (размеры — заранее из `ResizeObserver` и IO); сначала визуальный отклик, потом `yieldToMain()` и работа (§40.7.1); массовые изменения — за один кадр.
- **INP ≤ 100 мс** — сценарии ядра §6.1, вкл. «открыть вьюер плана»; **LoAF ≤ 50 мс** — в них и на прокрутке до футера T01, T03, T15 (`qa/inp.mjs`, 412 × 823, CPU × 4; D98 п. 5).
- **CLS:** анимация не меняет размер в потоке; слои — fixed/sticky + `translate`; шкалы — SVG с готовой шириной (урок «Сажени»: ручка before/after на `left` — CLS 0,0011); `.reveal-on` раскладку не меняет (§40.6.3).

---

## §40.12 Гейты (зона qa; ошибка `npm run verify`)

1. **`[motion-css]`** в `scripts/lint-styles.mjs` (CSS `dist`, lightningcss): свойства переходов и ключевых кадров — только §40.11.2; нет `transition: all`, `will-change`, `backdrop-filter`; `transition`/`animation` со сдвигом, масштабом или поворотом объявляются только в `no-preference` (кроме `spin`; сами `@keyframes` — на верхнем уровне); литералы `ms`/`s`/`cubic-bezier(` — только в `tokens.css`, кроме `0s`, `.01ms`, `150ms` в блоке `reduce`, `800ms` у `spin`; `@view-transition` и `::view-transition-*` — только в инлайн-критическом CSS.
2. **`[motion-scope]`** в HTML-проходе `verify.mjs`: правила «где можно» и «запрещено» §40.6.3; значения `data-reveal` — только `up·up-1·up-2·up-3·frame·draw`; `frame` ≤ 6 и ровно один `img` в каждом; вложение — только `draw` в `up`; `<video>` — только T01, внутри `<hero-video>`, с `preload="none"`, `muted`, `playsinline`, `aria-hidden="true"`, без `src`, `poster`, `autoplay`; `<source>` — только внутри `<template>`; кнопка острова — с `hidden` и `aria-pressed`.
3. **`[motion-1e]`** в `scripts/qa/first-screen.mjs` (11 вьюпортов 03 §4, `no-preference`; инвариант D98 п. 4): через 1 с после `load` нет запущенных анимаций с `DocumentTimeline` на целях в вьюпорте; нет `.reveal-on` в вьюпорте; 0 запросов к `/video/`.
4. **`[motion-reduce]`** — `e2e/motion.spec.ts`, Chromium 412 и 1440, `reducedMotion: 'reduce'`: прокрутка до футера, шторка фильтров, меню, тап по ячейке, ♡ — в `getAnimations()` нет кадров с `transform`/`translate`/`scale`/`rotate`; нет `.reveal-on`; кнопка видео `hidden`, 0 запросов к `/video/`; переход T01 → T03: `pagereveal.viewTransition === null` (слушатель через `addInitScript`).
5. **`[hero-video]`** — `e2e/motion.spec.ts`, Chromium 1440 × 900 (записи `V1` нет — проверяет только отсутствие `<video>` и 0 запросов): до клика 0 запросов к `/video/` (и в трассе LH desktop T01); кнопка видна после idle; клик → запрос `av1-1080` и `.is-on` ≤ 3 с; второй клик → `aria-pressed="false"`, через 700 мс `paused`; `playbackRate = 8` → после 3 циклов `.is-on` снят и `paused`; 412 × 823, `reduce`, `saveData = true` (`addInitScript`) — кнопки нет, 0 запросов. H.264 — руками в Safari (§40.10).
6. **vitest** `plan-viewer.test.ts` (lot): формулы и границы §40.7.3, двойной тап, колесо.
7. **`[vt]`** — e2e Chromium 1440, `no-preference`: клик по `ZhkCard` T01 → T03 — `pagereveal.viewTransition !== null`, `[no-console]`.
8. **`[video-assets]`** в `verify.mjs`: при записи `V1` — оба файла в `dist`, размеры ≤ §40.9.4, `media/qa/v1.json`: шов ≥ порогов §40.9.6 у обоих файлов, `review.facade` и `review.loop` = `"ok"`.
9. **Печать** — e2e T08 с `emulateMedia({ media: 'print' })`: в `main` нет элементов с `opacity < 1`.
10. **Съёмка:** `qa/shot`, `qa/sheet`, axe, `photocontrast.mjs` — с `reducedMotion: 'reduce'` (§40.3).

---

## §40.13 P1 и P2

Кода под P1/P2 в MVP нет; закладываем только зарезервированное имя `data-frames` (канон).

| Приор. | Что |
|---|---|
| P1 | VT §40.8.2: морф «`ZhkCard` → hero», «план → лот», same-document VT выдачи, морф лайтбокса |
| P1 | V1: режим `auto` (взвод первым вводом: `pointermove` — сразу, `pointerdown`/`keydown`/`wheel`/`scroll`/`touchstart` — через 600 мс; старт при hero ≥ 60 % и `idle`); AV1 1440 (≤ 1,3 МБ) и 720 (≤ 0,5 МБ) с выбором по `innerWidth × DPR`; композит; пауза вне вьюпорта; V2 — hero ЖК `vl` на T03 тем же островом |
| P1 | M21: «День · Вечер» hero ≥ 64em (`vl-DUSK`, гашение видео на «Вечер»), полосы вида лота «Ниже · Ваш · Выше» (90 §90.9); `initFrames` в `motion.ts` |
| P1 | M5 parallax ≤ 3 кадров 21:9, ≥ 64em, `view()` `cover 0% cover 100%`, ±6 %, `scale` 1.12 |
| P1 | M12 hover-поповер ячейки ≥ 64em (anchor), подсветка стояка `:has()` (03 §7) |
| P1 | M16 drag-to-close ≤ 1 КБ (порог 25 % высоты или > 0,5 px/мс) и ручка 36 × 4 |
| P1 | M28 «Солнце на плане»: 3 даты × 3 чипа, азимут классами, `rotate` 250 мс, 0 JS |
| P1 | `FloatWrite` ≥ 64em; «Плитка · Список»; свой зум в лайтбоксе |
| P2 | M9 count-up; кроссфейд M11; рисование размеров M13; «рендер ↔ реальность» M22 (`before-after`); «Закат» M21; «Профиль взгляда» (04 §7.7) |

---

## §40.14 Критерии готовности модуля

1. Токены §40.2 — в `tokens.json`/`tokens.css`; все **MVP**-строки §40.5 реализованы владельцами зон и приняты арт-директором (контактный лист и вживую); под P1/P2 кода нет.
2. Гейты §40.12 п. 1–10 зелёные; LH 100 × 4 на эталонах `templates.json` с включённым движением; CLS ≤ 0,01 при загрузке и прокрутке; INP ≤ 100 мс, LoAF ≤ 50 мс.
3. 1Э неподвижен на 11 вьюпортах; при `reduce` нет сдвигов, масштабов, поворотов и VT; без JS и при печати весь контент виден.
4. V1: 2 файла в бюджетах, `ffprobe` и шов §40.9.6, приёмка арт-директора записана, запись `V1` в манифесте; только по клику; гаснет в `<picture>` после 3 циклов без шва; < 64em, `reduce`, `saveData`, 2g/3g — кнопки нет, 0 запросов. Или задокументированный фолбэк «без видео» с решением Антона.
5. VT: root-fade и группа шапки в Chromium 126+ и Safari 18.2+; Firefox — без ошибок.
6. E2E ядра §6.7 проходят с движением: шторка открывается и закрывается (и по «назад»), любое закрытие = «Показать», превью ячейки встаёт в слот бара, бар на T04, T08, T09 — с первой отрисовки, зум работает жестами, кнопками, колесом и клавиатурой, ♡ pop — только по клику; ручные проверки §40.10 — в `docs/REPORT.md`.

---

## §40.15 Вопросы к ядру — закрыты

| № v1.0 | Вопрос | Решение ядра | Где в модуле |
|---|---|---|---|
| 1 | Превью ячейки в нижнем слое | D88 п. 4: бар · cookie · превью ячейки | §40.6.4, §40.7.2 |
| 2 | Запись видео в манифесте | D95: `V1 {kind: 'video', …}` | §40.9.5 |
| 3 | Набор видеофайлов | D39: 2 файла; 1440/720 — P1 | §40.9.4 |
| 4 | Как читать `reduce` | D102 п. 1 | §40.3 |
| 5 | Момент загрузки каркаса | D46: L2 — `load` + idle (2 с) или первый ввод; `motion` — L3 | §40.4 п. 2, §40.6.2 |
| 6 | INP вьюера, LoAF на прокрутке | D98 п. 5, §6.1 | §40.11.3 |

**Новых вопросов нет.** Две записи для ядра — без новых решений:
- **§7.3 Е, редакционно:** значения `data-reveal` — `up·up-1·up-2·up-3·frame·draw` (так же, как у `data-intent`), чтобы `[contract]` брал их из канона. **Внесено в §7.3 Е** (`docs/reviews/spec-consistency.md`).
- **§8, при переходе на `prod`:** с `cookie-banner` (0,85) старт T02, T11, T24, `/o-kompanii/` ≈ 6,4 КБ > 6 («прочие»). В демо (`PUBLIC_YM_ID` пуст) и в `audit-ym` (LH только T01, T08 с бюджетом 9) гейт проходит; пересчитать «прочие» или грузить `cookie-banner` после `motion` — вместе с включением Метрики.

---

## Журнал ревью

### Ревью спецификации 1.0 → модуль 1.1 (01.11.2026)

Источник: `docs/reviews/spec-review-design-ux.md` DU-25 и журнал ревью ядра 1.1. **✅** — принято, **◐** — частично, **❌** — отклонено.

| № | P | Решение | Что изменено · почему |
|---|---|---|---|
| DU-25 | P1 | ✅ | §40.9 переписан под D39: 2 файла (AV1 1080 ≤ 0,9 МБ, H.264 1080 ≤ 1,5 МБ), выбор по `canPlayType` — нативно через `<source type>` в `<template>`, без DPR-лестницы; только `click`; автомат `idle → playing → ended` и 3 цикла оставлены, взвод (`auto`) — P1; QA — `ffprobe` + шов «кадр 0 ↔ постер» (SSIM ≥ 0,98, ΔE00 ≤ 2), гейты фасада и петли заменены приёмкой арт-директора с записью `review` в `media/qa/v1.json`; связь с `dusk` и §40.9.4 «День · Вечер» удалены; AV1 1440/720 — P1 вместе с V2; `hero-media.test.ts` убран — поведение покрывает e2e `[hero-video]` |

### Приведение к ядру 1.1

| Решение ядра | Что изменено |
|---|---|
| D73, §7.3 | Имена и пути — по канону: остров `components/zhk/islands/hero-video.ts` (`<hero-video>`, `data-load="idle"`, `data-media`) вместо `zhk/hero-media.ts` и `initHeroVideo()`; `plan-viewer` (`components/lot/islands/`, зона lot) вместо `lot/plan-zoom.ts`; `chess-grid` и `#cell-preview` — зона lot; файлы `v1.{sha8}.{av1-1080·h264-1080}.mp4`, скрипт `encode-video.mjs`; запись `V1` — ровно поля канона, QA вынесен в `media/qa/v1.json`. Удалены атрибуты и классы вне канона: `data-hero`, `data-vt`, `data-hero-video`, `data-video-toggle`, `data-av1`, `data-h264`, `data-frame-active`, `data-results`, `data-step`, `html[data-hero-tone]`, `html[data-hero-video]`, `has-hero-cta`, `hero-gone`, `scrolled`, `header-hidden`, `kbd-open`, `preview-open`; вместо них — канонические `cta-in-view`, `hero-passed`, `motion-ready`, `:has()` и внутренние классы зоны (§40.6.1) |
| D74, §1.2 В | VT-морф, `vt.ts`, `pagereveal`, `data-vt` — P1 (MVP: CSS root-fade + группа шапки); M21 «День · Вечер» — P1; `FloatWrite`, drag шторки и ручка, hover-поповер ячейки, «Плитка · Список» — P1; `before-after` — P2; липкой сводки калькулятора нет |
| D46, §7.3 Ж | `motion.ts` — L3 (≤ 0,8), не часть каркаса; импорт при `[data-reveal]` и `no-preference`; VT — 0 JS; таблица §40.11.1 сверена со слоями |
| D88 | Бар виден по умолчанию, прячется по `cta-in-view` (не по отсутствию `hero-passed`); подменю ЖК < 64em — по `scrollY > --header-h`, шапка на `/zhk/**` не возвращается; нижний слой — бар · cookie · превью; клавиатура — через фокус в текстовом поле, без JS |
| D91 | Любое закрытие `#filters` = «Показать» (одно событие `close`), фокус на `<legend>` группы; превью ячейки — немодальный `popover="manual"`, повторный тап — переход на лот |
| D43 · D45 · D77 | Не подошедшие ячейки без штриховки; «Сброс» текстом, двойной тап 2,5×; подписи плана — `<text>`, ▶ — инлайн-символ |
| D89, DU-46 | M26 — `HorizonMeter` `scale` и `block`, `line` статичен; M27 — только в `SectionHeader` `.page--show`, ≤ 6; `GalleryStrip` T03 без острова |
| D95 · D98 · D102 | Манифест; инварианты `first-screen.mjs` и `templates.json.lcp`; трактовка `reduce` |

### Собственные упрощения (не из ревью)

| Что | Почему |
|---|---|
| `data-reveal="meter·bars·line"` → один `draw` на самом заполнении; каскад рядов шкал убран | один механизм вместо трёх, без общих классов `.hm-fill`/`.pg-fill`/`.hz-line` между зонами |
| M2 — два встречных сдвига вместо цветной `::after`-шторки | не нужна переменная фона секции вне канона; работает в `forced-colors` без исключений |
| Reveal — только на `.page--show` (+ `draw` на T08, T11, T24) | «прочие» ≤ 6 КБ (D46); рабочие страницы — статичны (05 §2, «спокойно») |
| Пауза V1 вне вьюпорта и при скрытой вкладке убрана | ролик ≤ 15 с, только по клику; минус код и тест |
| Липкая сводка фильтров на десктопе, «тап по этажу», hover помещения плана убраны | в блоках 20-pages их нет — не плодим сущности |
| «Мебель» — чип-чекбокс с `:has(:checked)` вместо `aria-pressed` + JS | 0 JS, работает без JS |
| VT — штатный UA-кроссфейд с нашими длительностью и кривой | `plus-lighter` не даёт вспышки одинаковых пикселей; меньше CSS |

**Отклонено:** нет.
