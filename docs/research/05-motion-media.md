# 05. Моушн и медиа (Higgsfield)

> 01.11.2026, ред. 3 (после ревью R2). Higgsfield MCP: Starter, **441,11 кр.**; цены — `get_cost:true` 01.11.2026, списано 0. Портфель и виды — 01 §4, §5.3–5.7; id ЖК из `projects.yaml`: `vl` «Высокий луг», `tz` «Тихий затон», `oy` «Ольховый яр», `sl` «Старые липы», `sg` «Сосновая гряда». Пропорции и бюджеты картинок — 04 §9. База — «Сажень». JS — в br.

---

## 1. TL;DR

1. **Без библиотек:** CSS + свой JS; ядро ≤ 3 KB br с фолбэками Invoker и `closedby` (07, 0,5 KB); каталог, шахматка, планировки ≤ 12 KB br.
2. **В первом экране ничего не движется**, reveal тоже. В окне загрузки — только `transform`/`opacity`.
3. **Бренд-моушн «горизонт»:** M26 горизонт-метр, M27 линия горизонта, M28 «Солнце на плане». 0 кр., ≤ 0,5 KB.
4. **Hero = `<picture>`.** Мобайл — 4:3 кропом мастера, текст под кадром, без видео (04). Десктоп — видео после `pointermove` или первого ввода.
5. **Видео:** финальный мастер → Kling 3.0 pro (start = end) → совмещение → композит со статичным фасадом → 3 цикла → кроссфейд в `<picture>`. H.264 ≤ 1,5 МБ, AV1 ≤ 0,9 МБ.
6. **Паспорт ЖК — из `projects.yaml`** (корпуса, этажи, дома на крыше, фасад, сезон, солнце). Генерация — после сведения 01 и 02.
7. **3D Jutsu-пилот на `vl`:** сцена → массинг EXT → AER, YARD, VIEW через `generate_angles` (2,5 кр.).
8. **Свет в мировых координатах:** 25.08, 07:00 — солнце 89°/12°, «лево/право» — для каждой камеры.
9. **Вид из окна — ядро бренда:** 39 плит (01 §5.6), P1 — 13 полос главной стороны.
10. **Цены:** NB Pro 2K — 2; angles — 2,5; gpt edit — 2,75; Kling pro 5 с — 8,75; `video_deflicker` — 2.
11. **Тиры:** Минимум ≈ 54 · Норма ≈ 149 · **Норма v3 ≈ 256–279 (рекомендую)** · Максимум ≈ 300.
12. **AVIF + JPEG, 768w ≤ 45 КБ;** IPTC; `alt` из паспорта; планировки и генплан — SVG.

---

## 2. Принципы моушна

**«Дорого и спокойно»** ([Vista Properties](https://www.awwwards.com/inspiration/animations-on-scroll-vista-properties)): медленные раскрытия, одна главная анимация на экран — линия горизонта, выход ≈ 70 % входа. На мобиле нет parallax и видео.

```css
:root{
  --ease-out:cubic-bezier(.22,.61,.36,1); --ease-emph:cubic-bezier(.16,1,.3,1);
  --ease-in-out:cubic-bezier(.65,0,.35,1); --ease-in:cubic-bezier(.55,0,1,.45);
  --ease-sheet:cubic-bezier(.32,.72,0,1); --ease-pop:linear(0,.25 8%,.85 20%,1.12 32%,1.04 45%,.99 60%,1);
  --dur-1:120ms; --dur-2:200ms; --dur-3:320ms; --dur-4:450ms; --dur-5:600ms; --dur-6:900ms;
  --dur-sheet:360ms; --stagger:70ms; --reveal-shift:16px;
}
```
Скримов нет: текст на фото не кладём (04 §5.3).

**Reduced motion — opt-in:** движение только в `no-preference`; при `reduce` — `animation-duration: .01ms !important`, `transition-duration` не трогаем. JS видео, count-up и M26 проверяет `matchMedia`.

**Гарды:**
- CLS 0: `aspect-ratio`, `width`/`height` на `<source>`, ширина count-up зарезервирована.
- 1Э: до первого `requestAnimationFrame` одно чтение `getBoundingClientRect` у `.reveal`; пересекающие вьюпорт — сразу `is-in`, остальные — IO. Под мобильным hero 4:3 секция начинается на ≈ 600 px из 844.
- INP < 100 мс: без чтения layout в обработчиках, `scheduler.yield()` с фолбэком `setTimeout(0)`.
- Без статического `will-change` и `backdrop-filter` над hero; `:hover` — в `(hover:hover) and (pointer:fine)`; `clip-path` не анимируем.

**Поддержка** (MDN BCD, 01.11.2026; Firefox 159 вышел 27.10.2026):

| Фича | Chromium | Safari | Firefox | Где |
|---|---|---|---|---|
| Cross-doc VT | 126+ | 18.2+ | ❌ | переходы, улучшение |
| Same-doc VT | 111+ | 18+ | 144+ | лайтбокс, фильтры ≥ 64em |
| `view-transition-class` / `match-element` | 125+ / 137+ | 18.2+ / 18.4+ | 144+ | карточки |
| Scroll-driven | 115+ | 26+ | **159+** | M3, M5, M18, M27 в `@supports` |
| Anchor positioning | 125+ | 26+ | 147+ | M12; до Chrome/Firefox 151 и Safari 27 — partial, `position-anchor` задаём явно |
| Invoker `command` | 135+ | 26.2+ | 144+ | M15, фолбэк 0,3 KB (07 §4.6) |

Гейт: Playwright-прогон M3, M5, M18, M27 в Firefox 159 и Safari 26.

---

## 3. Каталог анимаций (M1–M28)

Цена: **0** — композитно; **н** — перерисовка мелкого SVG; **с** — снимки VT; **в** — декод видео. R — при `reduce`.

| # | Эффект | Триггер | Параметры | Цена | R · мобайл |
|---|---|---|---|---|---|
| M1 | Reveal секций | IO 0, −12 % | 600 мс emph, Y 16 px + opacity, stagger 70 мс ≤ 4 | 0 | сразу · да |
| M2 | Шторка кадров ЖК | IO 25 %, после `decode()` | `::after` scaleY 1→0 900 мс + фото 1.08→1 1200 мс | 0 | нет · 600 мс |
| M3 | Уход hero | `scroll(root)` 0–100vh | фото scale 1.06, плита −40 px, opacity .6; не на видео | 0 | выкл · выкл |
| M4 | Hero-видео | §4 | кроссфейд 600 мс на входе и выходе, JS 0,6 KB | в | нет · нет |
| M5 | Parallax ≤ 3 | `view()` | ±6 %, scale 1.12 | 0 | выкл · выкл |
| M6–7 | Hover карточек | hover/focus | фото 1.03 900 мс / план 1.02, стрелка +4 px | 0 | цвет · всё видно |
| M8 | VT страниц | навигация | root fade 240 мс, морф 450 мс, `pageswap`/`pagereveal` 0,3 KB | с | выкл · да |
| M9 | Count-up KPI | IO 60 %, 1 раз | 1200 мс easeOutExpo, `Intl.NumberFormat('ru-RU')`, `aria-hidden` + `.sr-only` | н | финал · да |
| M10 | Фильтры | `input` | чип 120 мс; ≥ 64em — VT 250 мс, `match-element`, ≤ 24 карточек, `skipTransition()` | с | мгновенно · без VT |
| M11 | «Найдено N» | после фильтра | crossfade 200 мс, `aria-live` 400 мс | 0 | мгновенно · да |
| M12 | Шахматка | hover/focus/tap | подсветка 120 мс; неподходящие — `--cell-muted` + штриховка; Popover + anchor, `@supports not (anchor-name:--a)` — под ячейкой | 0 | без переходов · шторка |
| M13 | Планировка SVG | клик | мебель crossfade 200 мс, размеры draw 600 мс | н | без draw · pinch |
| M14 | Генплан | hover/focus | заливка 0→.35 + обводка 200 мс; у `vl` полигоны из камеры сцены | н | без draw · шторка |
| M15–17 | Меню, шторки, мега-меню | Invoker, тап, hover-intent 120 мс | `<dialog>` 320 мс + 12 px; шторка 360/240 мс; drag ≤ 1 KB | 0 | fade · панель |
| M18 | Шапка | скролл | подложка `scroll(root)` 0–120 px; скрытие 320 мс | 0 | не прячется · да |
| M19 | Моб. бар | `hero-passed` | Y 100 %→0 320 мс; скрыт при клавиатуре | 0 | fade · да |
| M20 | Галерея | свайп/клик | scroll-snap; морф в `<dialog>` | с | fade · свайп |
| M21 | «День · Вечер» (04), «Закат» — P2 | клик | crossfade 600 мс, если контуры ≤ 4 px на 1600w; 2-й кадр — на `pointerenter`/`focus` | 0 | мгновенно · да |
| M22 | Стройка, «рендер и реальность» | IO, клик | прогресс scaleX 900 мс; сравнение — `range` двигает `translateX` обёртки с `overflow:hidden` и обратный сдвиг кадра | 0 | нет · да |
| M23–25 | Калькулятор, избранное, кнопки | `input`, клик | итог 200 мс + `aria-live`; «♡» `--ease-pop`; `:active` .98; `<details>` + `interpolate-size` | 0/н | мгновенно · да |
| **M26** | **Горизонт-метр** | IO 50 %, 1 раз | `scaleX(0 → horizonKm/15)` 900 мс `--ease-emph`, засечки 0/5/10/15; «12 км» — текст в HTML, `role="img"` + `aria-label` | 0 | финал · да |
| **M27** | **Линия горизонта** | `view()` entry 0–40 % | 1 px `scaleX(0→1)` на высоте `horizonY` кадра секции; в hero статична (верх плиты, 04 §12) | 0 | статика · да |
| **M28** | **Солнце на плане** | 3 чипа × 3 даты (03 §360) | `--sun-az` поворачивает SVG-сектор 250 мс `--ease-out` | н | мгновенно · да |

```css
.hm-bar{transform-origin:0 50%;transform:scaleX(var(--k))}      /* --k = horizonKm/15 */
.reveal-on .hm:not(.is-in) .hm-bar{transform:scaleX(0)}
.hm.is-in .hm-bar{transition:transform var(--dur-6) var(--ease-emph)}
@supports (animation-timeline:view()){@media (prefers-reduced-motion:no-preference){
 .hz{animation:hz linear both;animation-timeline:view();animation-range:entry 0% entry 40%}}}
@keyframes hz{from{transform:scaleX(0)}}
.sun-sector{rotate:var(--sun-az);transition:rotate 250ms var(--ease-out)} /* чипы через :has(:checked), 0 JS */
```
M28 — азимуты при сборке (NOAA), утро / день / вечер: 21.03 — 120° / 186° / 249°, 22.06 — 107° / 191° / 265° (09, 13, 17 ч); 22.12 — 146° / 187° / 220° (10, 13, 15:30). «Без учёта затенения»; у `vl` — тени сцены (P2).

**M12/M14 без opacity на тексте** (иначе axe валит посадочные с предфильтром): `.cell[data-match="0"]{background:var(--cell-muted);color:var(--fg-muted)}` (≥ 4,5:1), штриховка — `::before` с `z-index:-1; opacity:.35` в `isolation:isolate`. M2 — `is-in` после `Promise.race([img.decode(), 800 мс])`; `[data-lcp] .reveal-img` — ошибка сборки.

**Гейты:** Lighthouse + axe на 2–3 посадочных с предфильтром; INP — Playwright, 4× CPU, 5 тапов по чипам, < 100 мс. **Запрещено** — список 04 §13, плюс Ken Burns, Lottie, GIF, `opacity` < 1 на тексте.

---

## 4. Hero: видео или кадр

**Мобайл < 64em** (04 §9, §12): кадр 4:3 под шапкой, кроп мастера по `focus`, 0 кр. Кроп 2048 × 1536 из 2752 × 1536: дом из правых 60 % мастера занимает ≈ 81 % ширины. H1 и CTA — под кадром, видео нет. Вариант 4:5 из 03 — опция +14 кр.

**Десктоп ≥ 64em:** `<picture>` 16:9 (ЖК — 21:9), `fetchpriority="high"`, поверх `<video>` с `opacity: 0` и без `src`. При `PUBLIC_HERO_VIDEO=auto` (`once`, `passive`):
- `pointermove` — после `img.decode()` и `load`;
- `pointerdown`/`keydown`/`wheel`/`scroll`/`touchstart` + 600 мс.

Затем проверки: hero ≥ 60 % во вьюпорте, `no-preference`, нет `saveData`, не 2g/3g → `src` → `play().catch(()=>{})` → кроссфейд 600 мс. На Spark (`click`) — кнопка «▶».

**Почему `pointermove` безопасен.** У видео LCP-кандидат — постер или первый кадр, размер — min(видимый, внутренний) ([web.dev/lcp](https://web.dev/articles/lcp)). Бокс видео ≡ боксу картинки → кандидат не крупнее → записи нет; Lighthouse мышь не двигает. Без `pointermove` видео почти не играет: первым идёт `wheel`, и hero уже не ≥ 60 %. Метрика — цель `video_play` (07) с `place=hero`.

**Цикл:** `loop` + счётчик по скачку `currentTime`. На 3-м цикле при `currentTime ≥ duration − 0,6` — кроссфейд видео → `<picture>` 600 мс и `pause()`. Seek на 0 не годится: кадр 0 Kling ≠ постеру. Кнопка 44 × 44 «Остановить видео» (WCAG 2.2.2); пауза вне вьюпорта и на `visibilitychange`. Атрибуты: `muted playsinline preload="none" disablepictureinpicture disableremoteplayback aria-hidden="true" tabindex="-1"`, без `poster`.

**Пайплайн:**
1. **Финальный мастер:** ретушь → `.cube` → шум 1–1,5 % против бандинга. Только потом Kling, иначе убранный псевдотекст вернётся в видео.
2. **Kling pro**, start = end = мастер. 121 кадр → `-frames:v $((N-1))` (проверено: 120). «Замерший» ролик → только `start_image` + петля `xfade` (ниже).
3. **Плита = мастер, уменьшенный lanczos до размера видео.** Кадр 0 совмещаем с ней `cv2.phaseCorrelate` (`opencv-python-headless`): ≤ 0,5 px — как есть, больше — `crop`/`pad`. Дрейф между кадрами > 1 px — брак (в «Сажени» 2 px давали SSIM 0,89). Не сошлось → плита из кадра 0 + `.cube` «кадр 0 → мастер» и повтор ретуши.
4. **Природа** — через `.cube` «кадр 0 → мастер», посчитанный по зоне природы.
5. **Композит:** фасад, стекло, кровля — из плиты; небо, кроны, трава, вода — из видео. Окна не мерцают по построению.

```bash
ffmpeg -i v1-loop.mp4 -loop 1 -i plate.png -loop 1 -i mask.png -filter_complex \
 "[0:v]lut3d=k0-to-master.cube,format=gbrp[v];[1:v]format=gbrp[p];[2:v]format=gray,gblur=sigma=3,format=gbrp[k];[p][v][k]maskedmerge,format=yuv420p" \
 -frames:v 120 -an v1-comp.mp4
# петля без end_image: хвост 12 кадров перетекает в голову, 120 → 108 кадров (проверено, ffmpeg 7.1.1)
ffmpeg -i in.mp4 -filter_complex "[0:v]fps=24,split=3[a][b][c];[a]trim=start_frame=12:end_frame=108,setpts=PTS-STARTPTS[m];\
[b]trim=start_frame=108:end_frame=120,setpts=PTS-STARTPTS,fps=24[t];[c]trim=end_frame=12,setpts=PTS-STARTPTS,fps=24[h];\
[t][h]xfade=transition=fade:duration=0.5:offset=0[x];[m][x]concat=n=2:v=1" -an loop.mp4
```
`gbrp` у всех входов обязателен: в `yuv420p` плоскости маски = 128, цвет смешается 50/50. Маска одна на ролик: у `vl` — ID-проход сцены (0 кр.), иначе `image_decompose` (2) или `sam_3_video` на 1 кадре (≈ 0,01); растушёвка 4–8 px. Страховка от «среза» по кромке кроны и для V3 — `video_deflicker` (2).

| Файл (`-an -pix_fmt yuv420p -movflags +faststart`, 24 fps, `-g 120`) | Кодек | `codecs` | 5 с |
|---|---|---|---|
| 1440p AV1, фасад из мастера 2560 × 1440 | `libsvtav1 -crf 36 -preset 4` | `av01.0.12M.08` | ≤ 1,3 МБ |
| 1080p AV1 | `-crf 35` | `av01.0.08M.08` | ≤ 0,9 МБ |
| 720p AV1 | `-crf 38` | `av01.0.05M.08` | ≤ 0,5 МБ |
| 1080p H.264 | `libx264 -crf 23 -preset slow -profile:v high -level 4.0` | `avc1.640028` | ≤ 1,5 МБ |
| 720p H.264 | `-level 3.1` | `avc1.64001F` | ≤ 0,9 МБ |

Уровни по MaxPicSize: 1280 × 720 > 665 856 (L3.0) → L3.1; 2560 × 1440 = 3,69 млн > 2,23 млн (L4.0) → L5.0. Статичная зона в AV1 почти бесплатна; 1440p убирает падение резкости на ретине при старте.

**Выбор:** AV1 при `canPlayType('video/mp4; codecs="av01.0.08M.08"')==='probably'` ([AV1 на Apple](https://bitmovin.com/blog/apple-av1-support)); `innerWidth × DPR` ≥ 2400 → 1440p, ≥ 1600 → 1080p, иначе 720p. H.264 — 1080p/720p.

**QA:** постер ↔ кадр 0 после композита — ΔE00 ≤ 2 в среднем, SSIM ≥ 0,98; фасад кадр ↔ кадр после кодирования ≥ 0,995; природа первый ↔ последний ≥ 0,90. Факт разрешения Kling — в манифест. Firebase: `Range` → `206`, `immutable`.

---

## 5. Higgsfield: модели и цены

| Задача | Модель | Кр. | Как |
|---|---|---|---|
| Мастера, интерьеры, плиты `tz`–`sg` | **`nano_banana_pro`** 2K | **2** | ≤ 14 референсов; 16:9, 21:9, 4:5 нативно ([help](https://higgsfield.ai/creator-hub/help-center/ai-models/how-do-i-use-nano-banana)) |
| Ракурсы по рендеру сцены | **`3d_jutsu_angles`** (Seedream 5.0 Pro) | **2,5** | рендер + **один** `referenceMediaId`; 16:9, 21:9, 3:2; до 2K |
| Правки по маске | `nano_banana_2_1` | 1,5/2/3 | `seed`, `is_inpaint` + `mask` ([NB 2.1](https://higgsfield.ai/nano-banana-2-1-intro)) |
| Правка > 10 %, DUSK | `gpt_image_2_5` edit high/2k | 2,75 | лучше всех следует инструкции |
| Апскейл hero | `upscale_image` / `topaz_image` | 2 / ? | у Topaz `get_cost` → 422, мерить `balance` |
| Маска | `image_decompose` / `sam_3_video` | 2 / 1,13 за 120 кадров | хватает одного кадра |
| **Петли** | **`kling3_0` pro** 5 с, без звука | **8,75** | start + end |
| A/B V1 | `minimax_h3` 2K 5 с | 10 | если Kling pro < 1080p |
| Антимерцание | `video_deflicker` | 2 за 5 с | страховка, не основной метод |

**Не берём:** `reframe` (25,5–63 кр.), `upscale_video` («кипение» фактур), `depth_anything_video` (7,5 кр. ради одной маски), Veo 3, `marketing_studio_*`, `cinematic_studio_*`, outpaint для мобильного hero.

**Расход:** `get_cost:true` и `balance` до/после на каждую новую модель; цену сценовых операций 3D Jutsu MCP не публикует — `balance` вокруг первой. В манифест — факт, `plan`, `license` ([pricing](https://higgsfield.ai/blog/higgsfield-pricing-explained)). Перегенераций ≤ 2 на кадр, у `generate_angles` ≤ 1. Видео последними, при балансе ≥ 2 × цена + 10. `use_unlim` — с согласия Антона. После 429 и таймаута не пересабмитить, пока исход неизвестен.

**Кропы NB Pro 2K.** Из 16:9 (2752 × 1536): 4:3 — 2048 × 1536, 3:2 — 2304 × 1536, 21:9 — 2752 × 1179, 4:5 — 1229 × 1536. Из 3:2 (2528 × 1696): 4:5 — 1357 × 1696, 21:9 — 2528 × 1083.

---

## 6. Консистентность и шот-лист

### 6.1 Паспорт из данных

`passport.mjs` собирает `docs/spec/zhk/{id}.yaml` из `projects.yaml` и `catalog.config.ts`, азимут фасада и рельеф берёт из `genplan.json`. `ARCH_{id}` (60–90 слов, EN) — шаблон с подстановкой чисел. `passport_check` сверяет этажи, корпуса и павильоны на кадре с yaml.

```yaml
id: vl
houses: [{id: D1, floors: 4, roofHouses: 2}, …]   # 5 домов, 6 домов на крыше
townhouses: {blocks: 5, units: 22}
floorH: 3.6               # 01 §4; у tz, oy (потолки 2,9–3,15) — сверить
relief: {bankM: 38}
facadeAzimuth: 150        # главный фасад на ЮЮВ, к долине
season: late-august       # 04 §14: конец лета, зелёные яблоки, луг до покоса
sun: {morning: [89, 12], sunset: [284, 3], dusk: [297, -5], winter: [155, 11]}
views: {main: valley, km: {L: 8, M: 12, roof: 14}, openSectorDeg: [150, 220]}
```

| `id` | 01 §5.3 | 02 §3.2 |
|---|---|---|
| `vl` | 5 клубных домов 4 эт. + 6 домов на крыше + 22 ТХ; берег 38 м; известняк, дуб, бронза | Д5 «каскад 4 + 3 эт.», домов на крыше нет |
| `tz` | 6 корпусов 7–9 эт. к воде, песочный кирпич, пирс | совпадает |
| `oy` | 6 корпусов 6–9 эт. к оврагу | ⚠️ 9 корпусов, 6–12 эт. |
| `sl` | 2 корпуса 5–6 эт., неоклассика, флигель | совпадает |
| `sg` | 14 клубных домов 4–5 эт. + 36 ТХ, клинкер, бор | совпадает |

**Генерацию не запускать, пока SPEC не сведёт 01 и 02** (`oy`; Д5 и дома на крыше `vl`). Полосы общие: **L 1–3 · M 4–7 · H 8–12**. Подпись — шаблон 01: «Иллюстрация вида с {4–7} этажа. Фактический вид может отличаться».

### 6.2 Солнце и стороны света

Все кадры — один «съёмочный день» **25 августа**: 04 §14 требует конец лета и солнце 8–15°. NOAA, Звенигород (55,73° с. ш., 36,86° в. д.); по МО (55,5–56,1°) разброс ≤ 1°.

| Кадр | Дата, МСК | Азимут | Высота |
|---|---|---|---|
| EXT, AER, YARD, VIEW | 25.08, 07:00 | 89° | 12° |
| SUNSET | 25.08, 19:15 | 284° | 3° |
| DUSK (окна 2700 K) | 25.08, 20:15 | 297° | −5° |
| WINTER | 20.01, 11:00 | 155° | 11° |
| *Сверка ревью* | 05.06: 08:00 / 09:00 / закат 21:11 | 95° / 108° / 315° | 31° / 39° / 0° ✓ |

**Правило:** `rel = ((sunAz − camAz + 540) mod 360) − 180`; минус — солнце слева, плюс — справа, |rel| > 90° — за камерой; тени — на `sunAz + 180`.
- `vl-EXT`, камера на 320°: rel = +129° — солнце за правым плечом, тени влево и от камеры, фасад в скользящем свете справа.
- `vl-VIEW-valley`, камера на 150°: rel = −61° — солнце спереди слева, контровая дымка.
- `SUNSET`: rel = −36°, солнце у левого края за берегом. Фасад (нормаль 150°) в тени, свет контровой по кромкам. Edit не должен освещать фасад.

QA: тени сверять со стрелкой азимута на генплане (у `vl` — с рендером сцены).

### 6.3 3D Jutsu: пилот на `vl`

**Зачем.** Перепад 38 м, 5 домов, 6 павильонов, 22 ТХ, река: текстовый референс NB Pro не удержит высоты и число павильонов в 10 кадрах. В MCP есть хостинговый Blender (`bpy` 5.2); сценарий `location-new-angles` требует «avoid chains of generated masters» и свет от мирового источника.

1. **Сцена из `genplan.json`:** рельеф, 5 коробок 4 × 3,6 м, ритм окон 3,6 м, павильоны с отступом 3 м, блоки ТХ, кроны-прокси, река, гряда в 12 км; Sun 89°/12°.
2. **Камеры:** `CAM_EXT` (луг, 1,6 м, 24 мм, на 320°), `CAM_AER` (45°, 130 м, 35 мм), `CAM_YARD`, `CAM_VIEW_{side}_{band}` (высота глаза §10). Рендер Workbench/EEVEE 1K.
3. **`vl-EXT` — NB Pro** (стиль-якорь); рендер `CAM_EXT` — референс 2 «follow footprints, heights and rooftop pavilions exactly». Заменяет `massing.mjs`.
4. **AER, YARD, VIEW × 7 — `generate_angles`:** рендер + финальный `vl-EXT` как `referenceMediaId`; порядок картинок — по ответу инструмента.
5. **Бесплатно сверху:** полигоны M14 через матрицу `CAM_AER`, `horizonY` для M27, тени для M28, ID-маска композита.

**Тайм-бокс 2 итерации:** не прошло `passport_check` — фолбэк NB Pro + рендер массинга. Бюджет: 9 × 2,5 = 22,5 вместо 18 (**+4,5**) и ≤ 1 ретрай на ракурс (до **+22,5**). Перед стартом — `get_cost` и `balance`. Борд в `generate_angles` не подать: один референс.

### 6.4 Метод для остальных кадров

1. **Мастер `{id}-EXT`** 16:9 по §6.2; у `vl` — 3 варианта, `vl-EXT` — цель цвета.
2. **Материал-борд (0 кр.):** sharp режет 4–6 патчей 256² (камень, дерево, рама, стекло, посадки) в борд 1024² — референс 2 во все производные NB Pro. HEX в тексте модели держат плохо, картинку — хорошо.
3. **Производные:** `[{id}-EXT, board]` + *«Reference 1 is the same building: keep its massing, floors, materials, window rhythm and colours exactly; reference 2 shows its materials; change only the camera.»*
4. **Вариации — от одной базы:** SUNSET, DUSK, WINTER, BUILD, RR — edit мастера, FIN-n — edit `INT1`. Проверка — наложение 50 %.
5. **`tz`–`sg`:** `vl-EXT` в референсах + *«Match only the photographic style, light and grading of reference 1; the building and site are different.»* Протекает массинг — без референса.
6. **Цвет:** грейд — только `STYLE_*`. `grade-norm.mjs` → `.cube` к `vl-EXT` (a\*/b\* нейтралей + L по p5/50/95, ≤ ±3 %); `grade-check.mjs`: |Δb\*| ≤ 4, ΔL\* p50 ≤ 3.

### 6.5 Шот-лист

| ID | Кадр | Ratio · реф | Prio |
|---|---|---|---|
| `{id}-EXT` | Мастер: 20–40 м, 1,6 м (`tz`/`oy` — дрон 15 м), 24 мм tilt-shift → hero 16:9 и 4:3, карточки, OG | 16:9 · стиль `vl` | P1 |
| `{id}-AER` | Аэро 45°, 120–150 м, 35 мм → hero ЖК, генплан, «Локация» | 16:9 · EXT / сцена | P1 |
| `{id}-YARD`, `-LOBBY` | Двор без машин; лобби (`sl` — флигель) | 3:2 · EXT + борд | P1 / P2 |
| `{id}-INT1..3` | Кухня-гостиная, спальня, ванная | 3:2 · стиль `vl-INT1` | P1/P2/P3 |
| `vl-FIN-0..4` | INT1: бетон → предчистовая → чистовая → дизайн A → B | 3:2 · edit INT1 | P2 |
| `{id}-VIEW-{side}-{band}` | Плита пейзажа без рамы | 16:9 · AER / сцена | **P1** главная, P2 прочие |
| `G-FRAME-premium`, `-business` | Рама, стекло #00FF00: бронза (`vl`, `sl`) / графит (`tz`, `oy`, `sg`) | 16:9 | P1 |
| `{id}-DUSK`, `vl-SUNSET` | Синий час (gpt edit, 04); закат по §6.2 | 16:9 · edit EXT | P1 у `vl`, иначе P2 |
| `{id}-TH`, `-DET` | Таунхаусы `vl`/`sg`; портал, фактура | 3:2, 4:5 · EXT + борд | P2 |
| `{id}-BUILD-yyyy-mm` | Стадия по `progress` (`tz`, `oy`) | 16:9 · edit EXT | P2 |
| `{id}-RR-n` | «Визуализация ↔ сейчас» (`sl`, `sg`) | 3:2 · edit EXT/YARD | P2 |
| `{id}-WINTER`, `-AMEN` | Двор 20 января; фитнес, лаунж | 3:2 · edit YARD | P3 |

**Общие:** P1 — `G-OFFICE` (с макетом, без людей), `G-NAT-SUM`, `G-NAT-WIN`; P2 — `G-COM`, `G-PARK`, `G-STOR`; P3 — `G-TEAM` (руки, чертежи), `G-MAKET`, `G-KEYS`. Обложки новостей — типографика, 0 кр.

**Видео** (8,75): `V1` — hero главной на `vl-EXT`, движется только природа, P1; `V2` — hero ЖК на `vl-AER`, кроп 21:9 1920 × 823, P2; `V3` — интерьер, движется свет, P3; `V5–V8` — hero `tz`–`sg`, P3. **V4 удалён.**

### 6.6 Тиры

| Тир | Состав | Кр. |
|---|---|---|
| **Минимум** | `vl`: EXT × 3, AER, YARD, LOBBY, INT1, VIEW-долина-M (16) · `tz`–`sg`: EXT + AER (16) · OFFICE, NAT × 2 (6) · перегенерации (4) · gpt (2,75) · V1 (8,75). Без 3D | **≈ 53,5** |
| **Норма** | `vl`: EXT × 3, AER, YARD, LOBBY, INT1, FIN × 3, DUSK, TH, VIEW-M (26,75) · `tz`, `oy`: EXT, AER, YARD, LOBBY, INT1, VIEW главной H и M, BUILD × 4 (по 22) · `sl`, `sg`: 5 кадров, VIEW-M главной, RR (по 14) · общие без STOR + 2 рамы (14) · перегенерации 10 % (11,28) · 2 gpt (5,5) · V1 + V2 (17,5) · маска (2) | **≈ 149** |
| **Норма v3** ★ | `vl` с 3D: EXT × 3, LOBBY, INT1–2, FIN × 5, DUSK, DET, TH + AER, YARD, VIEW × 7 по 2,5 (51,25) · `tz`, `oy`: EXT, AER, YARD, LOBBY, INT1, VIEW × 12, BUILD × 4 (по 42) · `sl`, `sg`: 5 кадров, VIEW × 4, RR (по 20) · общие + 2 рамы (16) · перегенерации 20 % на EXT и VIEW, 10 % на прочее (25,48) · маски (2) · 3 gpt (8,25) · V1 + V2 (17,5) · SUNSET (2) · ещё по паре RR (4) · тест апскейла (≈ 4) · deflicker (2) · ретраи 3D 0–9 × 2,5 | **≈ 256,5 … 279** |
| **Максимум** | Норма v3 со всеми ретраями + A/B V1 (10) + V3 (8,75) + deflicker V3 (2) | **≈ 299,7** |

**Выбор по `balance`:** ≥ 320 — Норма v3 (остаток ≥ 41); 200–320 — Норма; < 200 — Минимум. Максимум — решение Антона (остаток ≈ 141). Опции: hero 4:5 из 03 (+14), V5–V6 (+17,5).

### 6.7 Порядок

SPEC сводит 01/02 → yaml → сцена `vl` → `vl-EXT` × 3 → ретушь → мастер, борд → `generate_angles` → `tz`–`sg`-EXT → производные (нижние полосы — edit от верхней) → интерьеры, FIN, SUNSET, DUSK, BUILD, RR, рамы → QA, апскейл-тест → V1 → композит → V2 → импорт.

---

## 7. Сведение с соседями ред. 2

| Тема | Соседи | Решение 05 |
|---|---|---|
| Корпуса | 01 §5.3 ≠ 02 §3.2 по `oy` и `vl` | паспорт из yaml, генерация ждёт SPEC |
| Мобильный hero | 04 §9: 4:3, 0 кр.; 03: 4:5 / 1:1, H1 на скриме; 07 §6: «4:5» | **4:3 по 04**; 4:5 — опция +14; 07 поправить |
| Зоны кадра | 04 §9: дом справа 60 %, низ-лево 45 × 50 %, верх 15 % — небо | §8, верх — 22 % |
| LCP | 04, 07: 768w ≤ 45 КБ, `[640, 768, 1080]` | так же, без 828w |
| Видео | 07: ≤ 1,5 МБ, ≤ 3 циклов; 03/04: мобайл без видео | ≤ 1,5 / 0,9 МБ; V4 удалён |
| Вид из окна | 01 §4, §5.6: ядро бренда, 39 кадров; 02 §3.3: ≈ 19 | 39 плит, P1 — 13 |
| Фотостиль | 04 §14: утро, солнце 8–15°, конец лета; DUSK — gpt edit | 25.08, 89°/12° |
| «Солнце на плане» | 03 §360: 3 даты × 3 времени | M28 |
| Стройка | 01 §7.18: 6–12 фото/мес. | 4 × 1 (`tz`, `oy`), от базы |
| Подписи, OG | 08 §2.5, §7; 04 §9: 57 OG без цен | плашки в HTML; OG с «Демо» |
| Закон об ИИ | 08 §314 | §9 п. 6 |

Пропорции и бюджеты — только 04 §9 (hero 768w ≤ 45 КБ, 1920w ≤ 150; карточка 540w ≤ 40; мега-меню 320w ≤ 12; вид ≤ 90). От 05 — источник в px (§5), `focus` и `horizonY`. `width`/`height` — на каждом `<source>`, иначе CLS.

---

## 8. Промпты

**Формула:** `SUBJECT (60–120 слов: сцена → объект → свет в мировых координатах → зоны → камера) + ARCH_{id} + STYLE + NEGATIVE`. Edit — только инструкция. Запреты — по возможности позитивом: «clean, empty sky», «quiet site with only landscaping», «blank limestone facade».

**Зоны (04 §9):** *«The houses occupy the right 60% of the frame; the lower-left 45% of the width and 50% of the height is calm, evenly lit meadow without high-contrast detail; the top 22% is bright, evenly lit hazy sky.»* 22 %, а не 15: на 360 × 640 шапка 56 px закрывает 21 % кадра. QA: верх 22 % — L\* p5 ≥ 70 (04 §14).

**`ARCH_vl`** (числа — из yaml):
```
A premium club quarter of five 4-storey houses with 3.6 m floors on a high bank 38 m above the Moskva river, a wide meadow below. Six single-storey glazed rooftop pavilions with planted terraces sit on the roofs, set back 3 m from the parapet. Honed light limestone facades (#D9D0C1) with vertical oiled-oak lamellas (#8B6B4A) on every second 3.6 m bay; floor-to-ceiling windows in slim bronze-anodised frames (#5A4636); a deep planted terrace for every apartment. Flat green roofs, ground-floor gardens behind low hedges, 22 townhouses in five short rows along the orchard. Meadow grasses, an apple orchard, gravel paths, a car-free site.
```
**`STYLE_EXT`** (единственное место творческого грейда):
```
Editorial architectural photography for a premium residential developer, one photographer, full-frame camera, tilt-shift lens: perfectly vertical lines, natural perspective. True material texture, believable scale, physically correct soft shadows, natural dynamic range. Moscow region context: Scots pines, birches, meadows. Warm-neutral white balance, saturation about ten percent lower, slightly lifted blacks, gentle S-curve, subtle film grain, photorealistic.
```
**`STYLE_INT`:** *«Editorial interior photography of a finished show apartment by the same photographer: 24mm tilt-shift, camera 1.2 m, straight verticals, soft window daylight, oak, limestone, linen, bronze, minimal styling, same grading.»*

**`NEGATIVE`** — 6 пунктов. Длинные списки «no X» скорее подсказывают объект; Higgsfield советует избегать «unrelated negative lists».
```
No text, letters, numbers or logos anywhere. No close-up faces. No recognisable real landmarks. No inconsistent floor count between houses. No curved or leaning vertical lines. No CGI or 3D-render look.
```
Во дворе можно *«two or three small distant figures seen from behind, under 5% of frame height»*.

**`vl-EXT`** (реф. 2 — рендер `CAM_EXT`):
```
Eye-level architectural photograph of the club quarter from the meadow below the houses, 35 m away, camera 1.6 m, 24mm tilt-shift, slight three-quarter view, looking north-north-west. Reference 2 is a massing render from this exact camera: follow its footprints, heights, rooftop pavilions and terrain exactly. Three of the five houses are fully visible stepping up the bank. [Zones.] Late August, 7 a.m.: low sun from the east, 12 degrees high, behind the camera's right shoulder, raking across the facades from the right; long soft shadows fall to the left and away. Light haze over the valley, dew on the grass, green apples in the orchard, clean empty sky. The frame must work as the first and last frame of a locked-off video where only nature moves.
```
**`vl-VIEW-valley-M`** (`generate_angles`: рендер камеры + `vl-EXT`):
```
Image 1 is a render of the new camera, image 2 is the approved photograph of the same place. Camera at a 4th-floor terrace edge, eye height 50 m above the river, looking south-south-east, 35mm, level horizon in the upper third, no railing in view. Layout from image 1: the river bend 38 m below, meadow and orchard in the lower foreground, forested far bank, a low ridge on the horizon exactly 12 km away. Late-August morning sun from the east, 12 degrees high, front-left of the camera; soft backlit haze. Keep the palette and white balance of image 2.
```
**`G-FRAME-premium`:** *«Interior edge of a premium living room at window height: slim bronze-anodised frame on the right and top, light oak sill at the bottom, edge of a linen curtain on the left, soft daylight. Everything through the glass is flat uniform chroma green (#00FF00) without reflections. 35mm, straight verticals.»* `-business` — графитовая рама (#3A3D3F), подоконник из светлого камня.

**`tz-BUILD-2026-10`** (edit `tz-EXT`, реф. 2 — соседний готовый месяц):
```
Same photograph, same camera, composition and light. Reference 2 shows the site one month later: keep crane and scaffolding positions consistent with it. Show October 2026: buildings 1-3 have finished brick facades with green safety mesh on scaffolding over the top two floors; buildings 4-6 are bare monolithic concrete frames at 6 of 9 floors with formwork on top; one tower crane with a plain boom; a row of white site cabins; a neat fence; bare soil instead of landscaping. Keep the sky, the trees and the camera.
```
**`vl-FIN-1`:** *«Same photograph, camera and light. Show this room with pre-finish: primed white walls, levelled screed floor, no furniture. Change nothing else.»* **`sg-RR-1`:** *«Same camera. Turn this photograph into the pre-construction marketing visualisation: young 3 m trees, fresh lawn, spotless facades, idealised light. Do not change the architecture.»*

**V1** (start = end = финальный `vl-EXT`):
```
Locked-off camera on a tripod, no camera movement, zoom or rotation. Only nature moves: meadow grass and apple trees sway gently in a light breeze, thin morning haze drifts slowly over the river, soft clouds drift to the right. The houses are perfectly rigid and unchanged. No new objects. The last frame is identical to the first. Photorealistic, calm, 24 fps.
```
**Почему запреты:** лица — риск случайного сходства с реальным человеком (ст. 152.1 ГК) и артефактов; псевдотекст выдаёт ИИ; ориентиры и рендер против декларации — недостоверная реклама ([Эксперт](https://expert.ru/nedvizhimost/nelzya-byt-krasivym-takim)).

---

## 9. Пост-обработка

1. **QA кадра:** `passport_check` (этажи, корпуса, павильоны); прямые вертикали; нет псевдотекста; перила и балконы целы; в стекле нет «второго дома»; нет бандинга; зоны §8 спокойны; тени по азимуту §6.2; edit — наложение 50 %; DUSK — Canny-diff ≤ 4 px на 1600w (04 §14).
2. **Ретушь:** NB 2.1 inpaint или локально, `*.orig.png` рядом; мастера — до производных и видео («Сажень»: 54 кадра — 14 ретушей, 4 перегенерации). Мастер — JPEG q90, 4:4:4, sRGB, без EXIF.
3. **Апскейл — только hero главной** (04: ≥ 3840 px). На `vl-EXT` сравнить `upscale_image` (генеративный) и `topaz_image` «High Fidelity V2» / «CGI» (не генеративный). Критерий — сетка окон и кладка на зуме 200 %. Hero ЖК 21:9 (2752 px) закрывает 2560w без апскейла.
4. **Сборка (sharp):** AVIF q45–50 в `<source>`, JPEG q75 одним кандидатом 1440w в `src` (07 §6). WebP нет. Яндекс AVIF не индексирует ([Яндекс](https://yandex.ru/support/images/indexing.html)) → JPEG в `src`, JSON-LD, image-sitemap. Бюджеты 04 §9 — после IPTC, превышение → q42.
5. **IPTC:** `iptc-dist.sh` метит JPEG и AVIF (`trainedAlgorithmicMedia`) с `-api Compact=NoPadding,NoIndent,Shorthand`: +0,49 КБ вместо +2,9 (exiftool 13.55). CI без exiftool — `exit 1`.
6. **Закон** (с 08). 243-ФЗ от 26.07.2026 принят из правительственного законопроекта № 1271570-8. Общие нормы — с 01.09.2026, ст. 9 — с 01.03.2027. Ч. 1 ст. 9 — право пометить аудио и видео; ч. 3 обязывает площадки > 500 тыс. пользователей в сутки дать такую возможность. Картинки метим добровольно. Обязательная маркировка: № 1069302-8 отклонён 10.06.2026; № 1317978-8 (КПРФ) внесён 17.08.2026, в комитете с 12.10.2026 ([workspace.ru](https://workspace.ru/blog/zakon-ob-ii-s-1-sentyabrya-2026-goda-chto-uzhe-rabotaet-i-chto-dozhdetsya-2027-go/), [Skillbox](https://skillbox.ru/media/marketing/prinyali-zakon-o-razvitii-ii-vklyuchayuschiy-polozhenie-o-markirovke-ii-kontenta/)). До прода — сверка на pravo.gov.ru (сейчас не открывается).
7. **Контраст на фото:** `photocontrast.mjs` «Сажени» на 390 × 844, 768 × 1024, 1440 × 900, 1920 × 1080. Фон — пиксели под bbox логотипа и пунктов прозрачной шапки, плашки «Визуализация · ИИ», переключателя «День | Вечер»; p5 ≥ 4,5:1. Lighthouse контраст на картинках не считает.
8. **Планировки для фидов:** `plans/*.json` → SVG → PNG 2000 px (`@resvg/resvg-js`), белый фон, один на геометрию (≈ 45–60). Фид Яндекса: PNG — первым `<image>` с `tag="plan"` ([требования](https://yandex.ru/support/realty/ru/requirements/requirements-sale-new)).
9. **Манифест** «Сажени» + `passport_check, seed, mask, resolution_fact, plan, license, focus, horizonY, sun, camera, alt, caption`. `alt` — шаблон из паспорта: «Визуализация: клубные дома ЖК «Высокий луг» на берегу Москвы-реки, утро» (SEO картинок и a11y). OG — по 04 §9 с «Демо · Визуализация · ИИ» (08).

---

## 10. Вид из окна, стройка, RR, иконки, SVG

**Вид из окна — композит «плита + рама».** 39 плит 16:9: `sg` 4, `sl` 4, `tz` 12, `oy` 12, `vl` 7. P1 — все полосы главной стороны (13): `vl` долина L / M / крыша — 8 / 12 / 14 км; `tz` вода L / M / H — 1,4 / 4 / 7; `oy` овраг — 0,3 / 1,5 / 3; `sl` парк L / M — 0,4 / 1,8; `sg` лес — 0,2 / 0,6.
- **В промпт — числа:** высота глаза `h = (этаж − 1) × floorH + 1,6 + рельеф`; у `vl` M (4 эт.): 3 × 3,6 + 1,6 + 38 ≈ 50 м → 3,57·√50 = 25 км, гряда ближе — 12 км. Плюс `horizonKm`, `openSectorDeg`, азимут стороны. 35 мм (54° по горизонтали) — центр сектора.
- **Генерация:** `vl` — `generate_angles`; у остальных верхняя полоса — NB Pro (AER + `LANDSCAPE_{id}` из 04 §14), нижние — edit от верхней, без цепочки M → L.
- **Сборка:** рама (§6.5; стекло — хромакей, ключ и despill в sharp) сверху, кроп 21:9 / 16:9 / 3:2; лот берёт свои `side` и `band`; подпись — шаблон 01. Итого ≈ 86 кр. (7 × 2,5 + 32 × 2 + 4).

**Стройка.** Месяц — запись `progress` (дата, % по корпусам, 1–3 фото), можно без фото; один кадр под двумя датами нельзя. Демо: 4 месяца `tz`, `oy`, каждый — edit от `{id}-EXT` с соседним месяцем референсом 2: цепочка «edit от edit» копит потери. Реалии РФ: зелёная сетка на лесах, бытовки, кран без надписей, монолитный каркас. Плашка «ИИ-изображение, не реальная съёмка». На проде — только реальные фото: ход стройки раскрывается в ЕИСЖС ([214-ФЗ, ст. 3.1](https://legalacts.ru/doc/214_FZ-ob-uchastii-v-dolevom-stroitelstve-mnogokvartirnyh-domov-i-inyh-obektov-nedvizhimosti/statja-3.1/)), сгенерированная стройка — недостоверная реклама.

**Рендер и реальность (`sl`, `sg`):** «сейчас» — EXT/YARD, «визуализация» — edit (§8), слайдер M22, подпись «В демо оба кадра созданы ИИ».

**Фоны** — токены и SVG «изолинии рельефа» (≤ 3 КБ), AI-растра под текстом нет. **Иконки** — SVG-спрайт (24, штрих 1,5, `currentColor`): Lucide + свои по 04 §10, в том числе «горизонт».

**Планировки, генплан, шахматка, карта — SVG из JSON:** точность ДДУ, 0 кр., подписи текстом, 3–8 КБ gzip; PNG для фидов — из того же SVG. Генплан `vl` — проекция сцены, остальные — обводка по AER. Карта — по клику.

---

## 11. Решения для SPEC

1. JS: ядро ≤ 3 KB br с фолбэками 07 (0,5 KB); модули ≤ 12 KB br на своих шаблонах.
2. 1Э неподвижен (reveal — сразу `is-in`); загрузка — `transform`/`opacity`; reduced motion opt-in; каталог M1–M28 закрыт.
3. Бренд-моушн M26–M28: 0 кр., ≤ 0,5 KB, M28 без JS.
4. Hero: мобайл 4:3 кропом, без текста на фото и видео; десктоп — `pointermove` после `decode()`+`load` или ввод + 600 мс; `PUBLIC_HERO_VIDEO=auto|click`; цель `video_play`.
5. Видео: мастер → Kling pro → `N−1` → совмещение ≤ 0,5 px → LUT природы → композит gbrp → 3 цикла → кроссфейд в `<picture>`; гейты ΔE00 ≤ 2, SSIM 0,98 / 0,995 / 0,90; H.264 ≤ 1,5 МБ, AV1 1080p ≤ 0,9.
6. VT и scroll-driven — в `@supports`; Firefox 159 и Safari 26 в гейте; приглушение без opacity на тексте, axe, INP < 100 мс.
7. Паспорт из `projects.yaml` + `passport_check`; генерация — после сведения 01/02.
8. Один съёмочный день 25.08, `facadeAzimuth`, правило `rel`, QA теней.
9. 3D Jutsu-пилот `vl` с тайм-боксом; вариации от одной базы; борд в производные NB Pro.
10. Модели и расход — §5; тир по `balance`: ≥ 320 — Норма v3 ≈ 256–279.
11. Промпты §8: зоны 04, NEGATIVE — 6 пунктов.
12. Картинки — AVIF + JPEG, бюджеты 04 §9; апскейл — только hero главной; IPTC, `alt`/`caption` из паспорта.
13. Вид из окна — 39 плит, P1 — 13, 2 рамы. Стройка — от базы, с плашкой; на проде — реальные фото.
14. SVG из JSON — планировки, генплан, шахматка, карта, иконки; PNG 2000 px — первым `<image tag="plan">`.

---

## 12. Риски

- ⚠️ **01 ≠ 02** по `oy` и `vl` — генерация заблокирована до SPEC.
- ⚠️ **3D Jutsu:** цена сценовых операций не опубликована; один референс, до 2K, размер вывода неизвестен.
- ⚠️ **Kling pro:** разрешение неизвестно; < 1080p → A/B `minimax_h3`; сдвиг кадра ловит гейт совмещения.
- ⚠️ **Композит:** тень кроны на кромке маски → растушёвка, deflicker. **4K на Starter:** NB Pro 4K — отказ; NB 2.1 4K проверить.
- **Дрейф геометрии** `tz`–`sg` — паспорт, борд, QA. **Spark** — видео по `click` до Blaze.
- **К юристу:** рендеры против декларации, ЕИСЖС, RR, текст 243-ФЗ и № 1317978-8.
- **Не проверено:** фиды Циан и Авито. WebSearch в этом ходе исчерпан — факты сверены через MCP, MDN BCD и WebFetch первоисточников.

---

## 13. Журнал ревью (раунд 1)

7,5/10, все P1 приняты (Kling pro, композит, без opacity на тексте, PNG-планировки, тиры). R2 отменил тест моб. hero, V4, 828w, скримы и ошибку «`video_deflicker` нет в MCP».

---

## 14. Журнал ревью (раунд 2)

7,5/10, P0 нет, P1 — 7, P2 — 17. Перепроверено 01.11.2026: MCP (`balance`, `models_explore`, `get_cost`: deflicker 2, angles 2,5, decompose 2, `sam_3_video` 1,13, depth 7,5, NB Pro 21:9 — 2, Topaz → 422; `/3d-jutsu`, `location-new-angles`), MDN BCD, web.dev/lcp, workspace.ru, NOAA-расчёт, ffmpeg 7.1.1 (`xfade`).

| # | Итог | Комментарий |
|---|---|---|
| P1-1 сведение | ✅ | 4:3 по 04; HOME-M, `HERO-M`, скримы, V4 удалены (−24,75); 768w ≤ 45; видео ≤ 1,5 / 0,9; 4:5 — +14. **Иначе:** небо — верх 22 %, не 15 (моб. шапка — 21 % кадра); L\* p5 ≥ 70 по 04, 4,5:1 проверяет `photocontrast` |
| P1-2 паспорта | ✅ | Из `projects.yaml`, павильоны в `ARCH_vl`, блок до SPEC. Найдено ещё: Д5 «4 + 3» в 02 |
| P1-3 виды | ✅ | 39 плит, P1 — 13, формула высоты; в «Норме» — верхняя полоса у всех 5 ЖК |
| P1-4 видео | ✅ | Порядок, совмещение, LUT природы, кроссфейд, гейты; плюс брак при дрейфе > 1 px |
| P1-5 3D Jutsu | ✅ + | Сверх ревью: рендер `CAM_EXT` — массинг для самого EXT; маска и `horizonY` из сцены |
| P1-6 солнце | ✅ иначе | Поля и правило приняты, июньские цифры сверены. **Сезон — конец августа:** 04 §14 требует солнце 8–15°, а июнь в 08:00 — 31°. **Ошибка в примере ревью:** камера на СЗ, солнце на 100° — за *правым* плечом (rel = +145°) |
| P1-7 бренд-моушн | ✅ | M26–M28; M27 в hero статична, M28 без JS |
| P2-1, 2, 3 | ✅ | deflicker в §5; поддержка по BCD + гейт Firefox 159; право §9 п. 6 (+ ч. 3 ст. 9) |
| P2-4, 5, 6, 7 | ✅ | ст. 152.1 ГК; NEGATIVE — 6; борд — только NB Pro; A/B апскейла |
| P2-8 нативные 21:9 | ✅ частично | hero ЖК хватает кропа 2752 px |
| P2-9 `pointermove` | ✅ | Цель `video_play` из 07 вместо новой |
| P2-10 BUILD | ✅ частично | От базы + соседний месяц, реалии РФ. Геометрия из сцены — P3: 3D только у `vl` |
| P2-11, 12, 13 | ✅ | reveal в 1Э; 3 тира + v3, ошибка 303,75 ушла с тиром, порог ≥ 320; рама business |
| P2-14 запас | ✅ иначе | 20 % на EXT и VIEW, 10 % на прочее (25,48); ракурсы `vl` — правило ≤ 1 ретрая |
| P2-15, 16, 17 | ✅ | `alt`; маска — сцена / decompose / `sam_3_video`, не depth (7,5 кр.); Invoker в ядре, M12, M22, петля `xfade`, AV1 1440p |

**Отклонено:** ничего. Иначе, с аргументом: сезон, зона неба и порог L\*, распределение запаса, геометрия стройки.

---

## Источники
- Higgsfield MCP 01.11.2026 (`balance`, `models_explore`, `get_cost`, `/3d-jutsu`, `location-new-angles`) · [цены](https://higgsfield.ai/blog/higgsfield-pricing-explained) · [Nano Banana](https://higgsfield.ai/creator-hub/help-center/ai-models/how-do-i-use-nano-banana) · [NB 2.1](https://higgsfield.ai/nano-banana-2-1-intro)
- MDN BCD: [animation-timeline](https://raw.githubusercontent.com/mdn/browser-compat-data/main/css/properties/animation-timeline.json) · [view-transition-name](https://raw.githubusercontent.com/mdn/browser-compat-data/main/css/properties/view-transition-name.json) · [position-anchor](https://raw.githubusercontent.com/mdn/browser-compat-data/main/css/properties/position-anchor.json) · [button](https://raw.githubusercontent.com/mdn/browser-compat-data/main/html/elements/button.json) · [firefox.json](https://raw.githubusercontent.com/mdn/browser-compat-data/main/browsers/firefox.json)
- [web.dev/lcp](https://web.dev/articles/lcp) · [AV1 на Apple](https://bitmovin.com/blog/apple-av1-support) · [WCAG 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html) · [Яндекс: картинки](https://yandex.ru/support/images/indexing.html) · [фид новостроек](https://yandex.ru/support/realty/ru/requirements/requirements-sale-new)
- 243-ФЗ: [workspace.ru](https://workspace.ru/blog/zakon-ob-ii-s-1-sentyabrya-2026-goda-chto-uzhe-rabotaet-i-chto-dozhdetsya-2027-go/) · [Skillbox](https://skillbox.ru/media/marketing/prinyali-zakon-o-razvitii-ii-vklyuchayuschiy-polozhenie-o-markirovke-ii-kontenta/) · [214-ФЗ ст. 3.1](https://legalacts.ru/doc/214_FZ-ob-uchastii-v-dolevom-stroitelstve-mnogokvartirnyh-domov-i-inyh-obektov-nedvizhimosti/statja-3.1/)
- Солнце — NOAA, расчёт в scratchpad. «Сажень»: `media-qa.md`, `manifest-interiors.json` (SSIM кадра 0 — 0,95; сдвиг 2 px → 0,89), `encode-video.sh`, `iptc-dist.sh`, `photocontrast.mjs`
- Соседи ред. 2: 01 §4, §5.3–5.7; 02 §3.2–3.3; 03 §4, §360; 04 §9, §12, §14; 07 §4.6, §6; 08 §314
