# Зона media — фаза 1: импорт кадров (этап 1), OG, иконки, фавиконы, видео V1 (этап 2)

> Ревью r1 — правило объёмов кропов, бюджеты по пресетам (лайтбокс, lab, IPTC), иконки, OG-линии, витрина. Этап 1 — кадры Higgsfield → мастера сайта (LFS), кропы, манифест `src/data/media-manifest.json` по §7.3 А5 / D95, весовые плейсхолдеры, бюджеты картинок. Этап 2 — 10 OG (D62), спрайт 95 иконок (D77), фавиконы и `site.webmanifest`, IPTC в dist, V1.
> Ядро — `docs/spec/SPEC.md` §3 п. 15, §6.8, §7.2–7.3 (А5, З), D39, D62, D77, D80, D82, D95, D118; модули — `90-media.md` §90.9, §90.11, §90.14–90.15, `30-design.md` §30.9.4, §30.15–30.16, `70-legal.md` §70.15, `60-tech.md` §60.6 п. 5, §60.9. Пути — от `site/`. Порт зоны — 4409, `astro dev` — 4309.
> Вход — итоги генерации: `media/manifest.json` (факт: 89 принятых кадров, 284,75 кр. из 290 после V1), `media/qa/final.md`, `media/qa/ad-final.json`, `media/qa/v1-qa.json`; исходники — `media/raw/` корня main (только чтение).

## Ревью r1 — правки (03.11.2026)

Отчёты — `docs/reviews/zone-media-r1-{design,perf}.md`: 2 P1, 10 P2, P0 нет. Сделано 11, частично 1 (раскладка OG — ждёт core).

| # | Находка | Итог |
|---|---|---|
| 1 · P1 | `~4x5` у `vl-EXT`, `sg-EXT` режет главный корпус | ✅ **правило объёмов** вместо ручных фокусов: в паспорте 10 кадров (`media/manifest.json` → `volumes`: EXT × 5 — главный корпус и ближние, YARD × 5 — ближние; края замерены по сетке 0,5 % мастера). `fitBox` (`lib.ts`): бокс по фокусу, если главный корпус целиком с полем 2,5 % и у края нет обрубков, иначе — ближайший годный сдвиг в px; `cropFocus` паспорта — поверх фокуса мастера (арт-дирекция, правило всё равно действует). `vl-EXT~4x5` 0,457–0,903 → **0,526–0,972** (корпус 0,598–0,961 целиком, сосед 16 %), `sg-EXT~4x5` 0,397–0,843 → **0,527–0,973** (`cropFocus` 0,75: корпус и бор без соседа за соснами; решатель давал 0,454 — сосед 15 % вплотную к корпусу). Сдвиг — в имени кропа `.x{X}y{Y}`: `--crops` режет по одной записи, канон 13 полей не тронут. Сдвинуто 15 кропов (`~4x5` × 9, `~1x1` × 5, `tz-EXT~m115`); `[crop-volume]` в `--check`, тесты — `lib.test.ts` (6) и `manifest.test.ts` «bbox главного объёма внутри бокса» по всем кропам 10 кадров. Глазами — `~4x5 · ~1x1 · ~m115 · ~4x3 · ~16x9` всех 20 cover-кадров (листы на 360 и 1440 и витрина `#crops`) |
| 2 · P2 | обрубки корпусов у края `~4x5` дворов | ✅ тем же правилом: обрубок у края — ≥ 15 % ширины кропа или 0; кулиса (корпус у края мастера) годна и при ≥ ½ своей ширины — так проходит симметричная рамка `oy-YARD~4x3` (по 62 % кулис), а 3–6 % — нет. `vl-YARD~4x5` кулиса 3 % → **15 %** (0,170: кулиса, корпус, аллея), `sg-YARD~4x5` 6 % → **0** (0,268); `tz-YARD~4x5` 7 % башни → 0; допуск замера стены соседа — 0,004 мастера |
| 3 · P2 | `mcd`, `trade-in`, `storage`, `facade-select` на 16–20 | ✅ `mcd` — сплошная `M2 12h20` + 3 залитые станции r 1,75; `trade-in` — один дом в круговой стрелке; `storage` — стеллаж: 2 полки, 2 коробки 5,5; `facade-select` — **2 × 2 окна по 4 ед.** (не 3 × 3 по 2,5: штрих 1,5 px не масштабируется, и на 16 px квадрат 2,5 ед. = 1,7 px — сплошной, выбранное не отличить; 4 ед. — просвет 1,2 px против залитого). `MIN_SIZE` в `icons.ts`: `trade-in`, `storage` — от 20 (витрина бледнит меньшее; `[icon-size]` в `<Icon>` — просьба core). Глазами в Chrome при DPR 1 на 16/20/24/40, светлый и pine |
| 4 · P2 | бренды во весь бокс 0–24 | ✅ поле во viewBox символа (`BRAND_FIELD`, без `transform`): `telegram` 20 ед. (`-2.4 -2.4 28.8 28.8`), `vk` 19 ед. — квадрат на 1 ед. меньше |
| 5 · P2 | точки Lucide `h.01` при non-scaling-stroke | ✅ `parseIcon`: нулевой отрезок → `<circle r=".9" fill="currentColor" stroke="none">` (без `vector-effect`): 1,2 px на 16, 3 px на 40; 15 точек в 7 иконках (`info`, `list`, `triangle-alert`, `calculator`, `baby`, `door-open`, `cctv`) |
| 6 · P2 | `max` — выдуманный знак бренда | ✅ `ALIAS: { max: 'message-circle' }` — символ `i-max` = облачко Lucide, файла `max.svg` нет (95 символов из 94 файлов); «MAX» уже текстом на всех кнопках потребителей («Написать в MAX») |
| 7 · P2 | линии OG в превью 480 px | ✅ `OG_LINE`: горизонт 2 px (`zhk-*`, `razdel-*`), кольцо razdel 3 px при 70 % — в превью 0,8–1,2 px, знак читается (проверено на 480). Отклонение от чисел 30 §30.16.3 (1,5) — на ратификацию core |
| 8 · P2 | OG: «ИИ» дважды, пустота в плите, фасад `sl` под плитой | ◐ сразу: вторая строка — «Демо-проект · компания вымышленная» (`DEMO_LINE` = строка razdel). Раскладка (блок к горизонту, окно 680 × 630 по `focus`) — правка 30 §30.16.3 и 90 §90.15.3 `og`, вопросы ревьюер отправил core, ответа нет — без решения ядра не трогаю |
| 9 · P2 | витрина `/dev/media/` | ✅ листы `repeat(auto-fill, minmax(15rem, 1fr))` и `sizes` под ячейку (328 px на 360, 243 на 1440; было 63–87), подписи без капса с `overflow-wrap: anywhere`, «82 кадра и 326 кропов» (`plural`), иконки — на светлом и `.surface--dark`, фавиконы — тоже, новый раздел «Кропы фасадов и дворов» (правило объёмов). Замер: `scrollWidth` = 360 / 1440 (было 437 / 1466), меток ИИ за кадром 0 из 94 (было 82), битых 0 из 149. Стили — `src/assets/media/dev.css` (селекторы `data-dev`, классов нет: у media нет префикса) |
| 10 · P1 | `--budget` не видит 4 места | ✅ `BUDGET` переписан по пресетам `IMG`: у правила `presets`, все кандидаты места на контрольной ширине (самый тяжёлый — тоже), сверку держит `budget-presets.test.ts` (каждый пресет IMG — с правилом, кропы = кропы пресета, ширина — из ширин пресета, q — пресета). Добавлены лайтбокс T13, feature `~4x5` и мастер на 1080w, hero tab `~3x2`, B04 mob `~4x5`, обложка T22/T23 (`~16x9` 1440w ≤ 120 и 768w q45 ≤ 42, только `use ∋ cover`), строка 96 × 72, OfferCard 3:2. **Лайтбокс — q42** (90 §90.15.3 «превышение → q42 для пресета места»: при q50 7 из 69 > 260) — просьба complex `LIGHTBOX.q`; три тяжёлых мастера не шумлю, а уменьшаю (ступени `s2432`, `s2304`, решение 17): `sg-TH` 2304 → 237,5, `sl-YARD` 2304 → 245,1, `sg-YARD` 2432 → 233,7 КБ. Рецепты кропам — сам импорт: `sg-EXT~4x5` m3 (новый бокс 67,6 / 90), `sl-YARD~16x9` m3 (93,2 / 120), `sl-YARD~4x5` m3b8. Итог: **487 замеров, сверх предела 0** (было 260 и 9 скрытых превышений) |
| 11 · P2 | контрольные ширины ≠ ширины LH | ✅ `lab` у правила — ширина, которую LH mobile (412 @1,75) берёт по `sizes` места, если больше контрольной; тест считает её из пресета (разбор `sizes` и `calc()`). `--budget`: lab-строки в `--json` (`lab: true`) и ⚠ без exit 1 — 94 замера, тяжелее предела 17 (лента 4:5 на 720w, max `oy-AER~4x5` 60,2 / 40). Вопрос контрольной ширины ленты — core (ревью perf) |
| 12 · P2 | `--budget` без IPTC | ✅ вес AVIF = кодирование + `IPTC_AVIF_BYTES` 517 Б (замер ревью на dist); запас импорта — 0,98 от предела уже с IPTC (было 0,96 без него) |

Accept — две записи в конце файла: красные гейты только чужие (`seo-assert`, `link-graph` — дефект verify у qa-gates). Проверки: `vitest scripts/media` — 6 файлов, 156 тестов + 1 пропуск (лайтбокс complex; было 103); `astro check` 0 / 0 / 0 (289 файлов); `import-media --check` — 408 записей, 0 ошибок; `--crops` с нуля воспроизводит сдвинутые кропы по имени; `build-icons --check` чист; zone-guard чист.

## Этап 2 — готовность (03.11.2026)

| Проверка | Итог |
|---|---|
| OG × 10 (D62) | ✅ `make-og.mjs` → `public/og/` (вне git): `zhk-*` × 5 и `default` 97–107 КБ, `razdel-*` × 4 20–28 КБ, все q82 ≤ 120, 1200 × 630; раскладка 30 §30.16.3 (плита chalk-50 0–520, вордмарк 40, имя SS4 64/68, локация, слоган `--zhk-fg`, линия y 430, Dz + строка ИИ до y 585; razdel — pine-950, горизонт во всю ширину и тонкое кольцо знака); текст — resvg + TTF, `loadSystemFonts: false`; XMP `trainedAlgorithmicMedia` у 6 файлов с кадром; повтор — те же байты; `--cached` 0,2 с |
| Спрайт 95 (D77) | ✅ `src/assets/media/icons.svg`: 78 Lucide 1.66.0 как есть + 14 своих + 3 бренда, 38,0 КБ / **5,3 КБ br** (≤ 12), 5 символов 1Э — **1 372 Б** (≤ 1 536); штрих 1,5 и `non-scaling-stroke` на каждой фигуре — 1,5 px на 16 и на 40; в сборке зоны `<Icon>` берёт его (29 ссылок на главной), иконки вьюера lot — есть |
| P2-14: horizon и лес на 16 px | ✅ проверено при DPR 1 и 2 (7 вариантов `horizon`): дуга с засечкой — «зонт», плоская дуга — «крышка»; принято **кольцо знака, рассечённое горизонтом** (`circle 12/11 r7` + `M2 13.5h20`) — чётко на 16 и в языке бренда. Лес — `trees` Lucide (core уже ставит его вместо `tree-pine`) — читается |
| Фавиконы, манифест (30 §30.16.2) | ✅ `favicon.svg` (pine-700 / chalk-50 в тёмной теме), `favicon.ico` 16 (кольцо с хинтингом 2 px) + 32, `favicon-120.png` на chalk-50, `apple-touch-icon.png` 180, `icon-192/512.png` (знак 60 %), `icon-maskable-512.png` (50 %) — RGB без альфы; `site.webmanifest`; все 200 из сборки зоны |
| IPTC в dist | ✅ `iptc-dist.sh` (exiftool, без него — exit 1): проверен на копии сборки — 10 AVIF/JPEG `vysokiy-lug-*` + 6 OG; вызов в postbuild — просьба core |
| V1 (Higgsfield) | ❌ → фолбэк. `models_explore`: со start + end и в остатке ≤ 15 кр. на starter — `kling_o3_flf` std (5), `kling3_0` std (7,5), `minimax_h3` 2K (10); прочие 16–80 кр. 2 задания `kling_o3_flf` (первое + 1 ретрай, 10 кр., `use_unlim: false`, `get_cost` и `balance` до и после: 166,36 → 156,36) — оба **rejected**: ffprobe-гейты зелёные (av1 0,25 МБ, h264 0,66 МБ), но шов SSIM 0,848 < 0,98, ΔE00 2,87 > 2 (std отдаёт 1284 × 716) и **движения нет** (|ΔY| кадров 0/60 = 1,48–1,50, соседние кадры ≈ 0,1) — «▶» ничего не меняет. Запись `V1` в манифесте сайта не создана, hero без видео (90 §90.11 п. 7, §90.15.6); `--check` — 0 ошибок |
| Кредиты | ✅ факт 284,75 ≤ 290, баланс 156,36 ≥ 151,11; `jobs[]` — 152 задания (2 новых), `media/qa/v1-qa.json` — замеры обеих попыток |
| `vitest` · `astro check` | ✅ media — 103 теста (`lib` 57, `manifest` 7, `icons` 17, `og` 11, `video` 11) · 0 / 0 / 0 |
| Сборка зоны · глазами | ✅ `zone.sh build media` (через `slot.sh`); главная 360 и 1440 — иконки шапки, бейджей, бара из нового спрайта; `/dev/media/` 360 и 1440 — 95 иконок на 16/20/24/40, фавиконы, 10 OG; OG и фавиконы — каждый файл глазами |
| Lighthouse mobile `/` | ✅ 100 / 100 / 100 / 100, LCP 916 мс, TBT 0, CLS 0, критические 62,5 КБ (`[lcp-element]` — Dz: главная core без hero, T01 — pending у complex, как на этапе 1) |

## Этап 1 — готовность (03.11.2026)

| Проверка | Итог |
|---|---|
| Мастера | ✅ 82 публикуемых кадра (89 принятых − 5 бордов − 2 рамы) → `src/assets/media/{zhkSlug}/{zhkSlug}-{slug}.jpg`, общие — `obshchee/okoem-{slug}.jpg`; JPEG q85 4:4:4 mozjpeg, ≤ 2560 lanczos3 без апскейла, sRGB, без EXIF, XMP `Iptc4xmpExt:DigitalSourceType = trainedAlgorithmicMedia` + метка импорта; 45,6 МБ в Git LFS |
| Виды из окна | ✅ 34 плиты — композит с рамой (`G-FRAME-premium` — `vl`, `sl`; `business` — прочие) по 90 §90.9: ключ `smoothstep(40, 100, G − max(R, B))`, растушёвка 1,5 px, despill; кромка стекла без зелёной каймы (100 % кроп) |
| Манифест | ✅ 408 записей = 82 кадра + 326 кропов (244 из шот-листа + 82 «формы мастера»); ровно 13 полей канона, ключи по алфавиту, формат prettier; повтор `--import` — тот же sha256 файла и всех мастеров |
| Кропы | ✅ 244 файла в `.cache/media-crops/` (вне git) — `--crops` воспроизводит их побайтно с нуля (26,6 с, 4 потока) |
| Бюджеты 90 §90.15.3 | ✅ `--budget`: 260 замеров (AVIF как у `astro:assets`), сверх предела — 0. Ближе всего: `oy-BUILD-4` 57/60, `sl-YARD~4x5` 36,6/40, `tz-VIEW-yard-low~win-21x9` 79,6/90 |
| 11 видов > 90 КБ (`qa/final.md`) | ✅ решено на импорте: рама закрывает 25–30 % кадра → 9 из 13 рисковых влезли без обработки (58–79 КБ на 1440w); `tz-VIEW-forest-low`, `tz-VIEW-yard-low`, `oy-VIEW-ravine-low`, `oy-VIEW-yard-low` — median 3 плиты до композита (60,7–79,6 КБ, было 205–238 КБ голой плиты). Ступени и веса — `media/import-log.json` |
| `--check` | ◐ 1 ошибка — `[tier-a] V1` (видео заблокировано тарифом Higgsfield, решение Антона, `qa/final.md`); прочее зелёное: alt с префиксом D80, cover-кропы, sha256 мастеров, кредиты 274,75 ≤ 290, плейсхолдеров 0 |
| Плейсхолдеры | ✅ `placeholders.mjs`: σ — бисекцией до бюджета ±10 % (проверено: вид 89,0/90 КБ на 1440w, интерьер 37,1/40, стройка 41,8/40 на 540w); в манифесте сейчас 0 |
| Сборка зоны | ✅ `zone.sh build media` (audit · open): 2 страницы, 22 кодирования из настоящих кадров (главная + `ZhkCard menu` в мега-меню) |
| Глазами | ✅ главная 360 и 1440 (сборка зоны): `vl-EXT` мастером и `~4x5` с фокусом; витрина `/dev/media/` 360 и 1440: hero `~m115`/`~21x9`, `feature`, вид `~win-*`, отделка, стройка, лента; все 82 кадра — 94 `<img>`, битых 0 |
| Lighthouse mobile `/` | ✅ 100 / 100 / 100 / 100, LCP 998 мс, TBT 0, CLS 0, критические 57,7 КБ (`[lcp-element]` — Dz: временная главная core без hero, T01 — pending у complex) |
| `zone.sh accept media` | ◐ красный только `html-validate` без `--config` (дефект verify, qa п. 5); с конфигом — 0 ошибок; check, unit 583/583, zone-guard, contract, build — зелёные |
| `vitest` · `astro check` | ✅ media — 63 теста (`lib.test.ts` 56, `manifest.test.ts` 7), весь проект 583 (один чужой `spike-lib` падает по таймауту 5 с при load ≈ 23 и проходит отдельно) · 0 / 0 / 0 |

## Как запускать

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd site
node scripts/media/import-media.mjs --import [id…] [--force]   # media/manifest.json → мастера + манифест + media/import-log.json
node scripts/media/import-media.mjs --crops                    # кропы в .cache/media-crops/ (шаг prebuild, любая машина)
node scripts/media/import-media.mjs --check                    # гейт 90 §90.15.2 п. 3 (exit 1)
node scripts/media/import-media.mjs --budget [--json f]        # веса мест 90 §90.15.3 (exit 1 при превышении)
node scripts/media/placeholders.mjs                            # prebuild: JPEG для записей placeholder: true
node scripts/media/placeholders.mjs --init [id…]               # записи плейсхолдеров для позиций без кадра
node scripts/media/build-icons.mjs [--check]                  # спрайт 95 + фавиконы + site.webmanifest (--check — exit 1, если отстали)
# --budget: замеры с IPTC, lab-строки (ширина LH 412 @1,75) — ⚠ без exit 1; --check: + [crop-volume] по объёмам паспорта
node scripts/media/build-icons.mjs --sync                      # 78 файлов Lucide из lucide-static@1.66.0 → src/assets/media/icons/
node scripts/media/make-og.mjs [--cached]                      # 10 OG → public/og/ + .cache/og/og-layout.json (prebuild: --cached)
bash scripts/media/iptc-dist.sh [dist]                         # postbuild: IPTC в _astro/{zhk|okoem}-* и og/{zhk-*,default}
node scripts/media/encode-video.mjs [--in f] [--out d] [--manifest] [--report f.json]  # V1: 120 кадров → av1/h264, гейты, запись V1
npx vitest run scripts/media
```

`encode-video.mjs` без `--in` ищет `media/raw/V1.mp4` (как import-media); провал гейтов — exit 1 и ничего в `public/video`; `--manifest` пишет запись `V1` только после зелёных гейтов.

`--import` без `--force` не перекодирует мастер с той же меткой на первой ступени (id, sha8 исходника, версия `v1`, `d0`), но заново меряет бюджеты; мастер на ступени выше — снова лестница с d0 (решение 17). Витрина `/dev/media/` до `ZONES` core: временный конфиг в `.cache/` (вне git) с `injectRoute('/dev/media/')` поверх `astro.config.mjs` и `astro dev --config ./.cache/… --ignore-lock`. Исходники ищутся в `OKOEM_ROOT/media/raw`, иначе в своей `media/raw`, иначе по `git --git-common-dir` (корень main). sha256 исходника сверяется с фактом. Полный импорт — ≈ 70 с при load ≈ 20.

## Что сделано

- **`scripts/media/lib.ts`** — чистые функции: `cropBox` (таблица 90 §90.15.3, `win-*` по раме), `focusInCrop`, `slugOf`/`masterSrc` (90 §90.15.1), `cropSrc`/`recipeOf`, `keyMask`/`blend` (композит), `recordsOf`/`cropsOf`/`sortManifest` (§7.3 А5), `checkManifest`/`altPrefix` (`--check`), `BUDGET`/`budgetPlan`, плейсхолдеры (`phPixels`, `bisectSigma`, `phSrc`, `placeholderRecords`).
- **`scripts/media/import-media.mjs`** — `--import`, `--crops`, `--check`, `--budget`; запись атомарная (tmp + rename), пул 3–4 задачи.
- **`scripts/media/placeholders.mjs`** — prebuild и `--init` (90 §90.15.5).
- **Тесты:** `lib.test.ts` (боксы по таблице, имена, ключ рамы, записи, `--check`, бюджеты, плейсхолдеры); `manifest.test.ts` — контракт настоящего манифеста только по JSON (в чужих worktree мастера — симлинк на main).
- **`src/dev/media.astro`** — витрина: места кадров (hero, feature, вид, отделка, стройка, лента) и листы всех кадров по ЖК.
- **`media/import-log.json`** — журнал импорта: размер, ступень, рецепты кропов, веса мест; **`media/qa/budget.json`** — 260 замеров `--budget`.

**Этап 2:**

- **`scripts/media/icons.ts`** — набор 30 §30.15 по группам (`ICONS`, 95), `parseIcon` (фигуры первого уровня, атрибуты с цифрами), `symbolOf`, `buildSprite` (лишний или недостающий файл — `[icon-set]`), бюджеты 12 КБ br и 1,5 КБ 1Э. **`brand.ts`** — `faviconSvg`, `markIcon` (доля знака, непрозрачный фон), `hintSmall` (кольцо 16 px), `icoOf`, `webmanifest`. **`build-icons.mjs`** — `--sync`, сборка, `--check`; растр — resvg.
- **`src/assets/media/icons/`** — 95 SVG + `LICENSE.md`; свои 14 нарисованы на сетке 24, бренды — Simple Icons (CC0) и условный знак MAX.
- **`og.ts`** — перенос (`wrap`, U+00A0 и U+2011 не рвутся), `layoutZhk`, `layoutRazdel`, `bboxOf`, `checkLayout` (безопасная зона, плита, линия), `overlaySvg`, `adsProblems`; **`og.config.mjs`** — строки (70 §70.15, OG_ALT, D82); **`make-og.mjs`** — кадр `{z}-EXT` боксом `og` от мастера, метрики fontkit, слой resvg, лестница q82 → 78 → 74 (не понадобилась), XMP, кеш, `og-layout.json`.
- **`video.ts`** — варианты 90 §90.11 п. 4, лестница CRF, `trimFilter`, `probeErrors`, `moovBeforeMdat`, CIEDE2000 и sRGB → Lab, шов и движение (`seamErrors`), `v1Record` (п. 6); **`encode-video.mjs`** — мезонин ffv1 → два варианта → ffprobe → шов с постером → отчёт и запись. **`iptc-dist.sh`** — postbuild.
- **`lib.ts`** — `checkManifest({ rejectedVideo })`: `V1` со статусом `rejected` и фолбэком в `media/manifest.json` — не ошибка `[tier-a]`; запись видео не проверяется на `alt` (`<video>` — `aria-hidden`).
- **`src/dev/media.astro`** — разделы «Иконки · 95», «Фавиконы», «OG · 10».
- **`media/manifest.json`** — 2 задания V1 в `jobs[]`, `video.attempts` с замерами, `status: rejected`, `_meta` (284,75 кр.); **`media/qa/v1-qa.json`** — отчёты `encode-video.mjs`.

**Ревью r1:**

- **`lib.ts`** — объёмы (`Volumes`, `VOLUME_RULE`, `volumeIssues`, `fitBox`, `cropPlan`), сдвиг в имени кропа (`originOf`, `boxOfRecord`), `[crop-volume]` в `checkManifest`; `BUDGET` по пресетам (`presets`, `lab`, `cover`), `IPTC_AVIF_BYTES`; ступени размера мастера (`LONG`, `MASTER_LADDER.photo`). **`import-media.mjs`** — бокс кропа из паспорта (импорт) или из имени (`--crops`, `--budget`), паспорта в `--check`, lab-строки ⚠. **`budget-presets.test.ts`** — правила ⇄ `IMG`, lab-ширина по `sizes`.
- **`icons.ts`** — `ALIAS` (`max`), `BRAND_FIELD`, `MIN_SIZE`, точки → круги, `viewBoxOf`; 4 своих иконки перерисованы. **`og.ts`** — `OG_LINE`; **`og.config.mjs`** — `DEMO_LINE`. **`src/dev/media.astro`** + **`src/assets/media/dev.css`** — витрина заново.
- **`media/manifest.json`** — `volumes` у 10 кадров, `cropFocus` у `sg-EXT`; мастера `sg-TH`, `sl-YARD` (2304), `sg-YARD` (2432) перекодированы; **`media/qa/budget.json`** — 581 строка (487 + 94 lab).

## Решения и отклонения (в рамках 90 и 60; ядро не меняют)

1. **Имя кропа** — `.cache/media-crops/{имя мастера}-{suffix}[.{рецепт}].{h8}.jpg`, плоско. 90 §90.15.1 пишет `{папка}/{имя}-{suffix}.jpg`, 60 §60.6 п. 5 — `{sha8 мастера}-{suffix}.jpg`; взято общее: плоская папка — её ищет glob `lib/images` (core), h8 — от sha256 мастера, бокса, рецепта и кодека (кеш общий для worktree, разные версии не затирают друг друга), префикс `{zhkSlug}-`/`okoem-` — его ждёт IPTC-правило `iptc-dist` (90 §90.15.4). Плейсхолдер — `.cache/media-ph/{id}.{h8}.jpg`, h8 — от id, размера, цвета, бюджета и версии генератора.
2. **«Форма мастера» — псевдоним-кроп** (`~3x2` у 3:2, `~16x9` у 16:9, `~4x5` у `vl-DET`) с `src` = мастер: пресет `gallery` (desktop `~3x2`) и cover-правило «16:9-форма» работают на любом кадре, без `[img-crop]` у 3:2.
3. **`focus` — `[x, y]` долями** (90 §90.15.2), у кропа — в его координатах; `caption: null` и `horizonY: null`, где нет значения (все 13 полей всегда есть). Фикстура core писала `"50% 50%"` — см. просьбы core и complex.
4. **Шумоподавление до бюджета.** Мастер вида — ступени плиты до композита (`d0 → m3 → m3s → m5 → m5s`, первая, где влезают все места вида; `~win-21x9` и есть почти весь мастер). Прочие мастера не трогаем: кроп, не влезший в своё место, получает свой рецепт (`m3 → m3b8 → m5`), рецепт — в имени файла, `--crops` воспроизводит его по одной записи. Так `sl-YARD` в B04 остался резким (1440w 145,8/160), а лента `~4x5` — `m3b8` (46,0 → 36,6 КБ; на 540w разницы не видно, проверено глазами). Запас к пределу — 4 % (IPTC в dist ≈ 0,5 КБ). Ступень q42 пресета (core) не понадобилась.
5. **Плейсхолдеры:** шум ячейками ≈ 1,25 px контрольной ширины и по каналам независимо, σ — 2…48 (90 §90.15.5 — 2…24): попиксельный шум мастера при уменьшении до 540w усредняется, и AVIF q50 весит 2–3 КБ вместо 40 (эффект из D118); при ячейке 6 px 40 КБ достигаются при σ ≈ 30.
6. **Кеш в этой worktree — свой.** `zone.sh setup` делает `.cache/media-{crops,ph}` симлинками на main; в `.wt/media` они заменены обычными папками (вне git), чтобы зона не писала в рабочую копию main. После влития манифеста кропы в main и других worktree создаёт prebuild (просьба core № 1). `zone.exclude` (qa) прячет `/site/src/assets/media` и в `.wt/media` — мастера добавлены `git add -f` явным путём (просьба qa).
7. **Нет кадра → записи нет** (90 §90.15.6): `tz-INT2`, `oy-INT2`, `sl-INT2`, `tz-BUILD-1`, `tz-VIEW-{forest,yard,street}-mid`, `oy-VIEW-{yard,street}-mid`; видео `V1` — до решения Антона записи нет. Плейсхолдеров на них не ставлю: tier B/C с решённым фолбэком.
8. **Грейд `tz-VIEW-forest-low`** (`qa/final.md`: «телефонный HDR») — median 3 плиты снял микроконтраст; насыщенность в композите в серии, отдельной правки нет.

**Этап 2:**

9. **`horizon` — кольцо знака.** 30 §30.15 описывает дугу с засечкой; ревью P2-14 просило дугу площе и без засечки. На 16 px при DPR 1 обе дуги — пятно 5 px высотой («зонт», «крышка»); кольцо, рассечённое горизонтом ниже центра (пропорция `mark.svg`: 4/11 радиуса), читается и связывает `HorizonMeter` с брендом «Дом с горизонтом». Свои `mcd` (станции r 2,75) и `facade-select` (окна штрихами, не точками) — тоже после проверки на 16.
10. **Концы и стыки `round` — от `.icon`**, не от символа: с ними 5 символов 1Э — 1 607 Б > 1,5 КБ (D77). `fill`, `stroke`, `stroke-width` символ несёт сам, `vector-effect` — каждая фигура (свойство не наследуется).
11. **MAX — условный знак** (облачко с «M» вырезом): пресс-кита с лицензией нет, по 30 §30.15 подпись «MAX» — в тексте кнопки. Simple Icons в `package.json` нет (npm install запрещён) — пути `telegram`, `vk` — CC0, как во временном спрайте core; версию прибьёт core при добавлении пакета.
12. **OG: строка ИИ** — «Изображение создано с помощью ИИ» под Dz `og`; у `zhk-vysokiy-lug` и `default` (кадр `vl-EXT`) — третья строка D82 «Дома 2-й очереди показаны условно». Заголовки razdel = `OG_ALT` core: alt называет то, что написано на картинке. Локация 24/32 — Onest 500 (TTF 400 в `build-fonts.sh` нет; resvg берёт ближайший вес), различие — цветом (stone-700 против `--zhk-fg`). Кадр — бокс `og` от мастера (не кроп из `.cache`): make-og не зависит от порядка шагов prebuild.
13. **razdel — кольцо знака** r 150, штрих 1,5 pine-300 55 % справа, горизонт y 430 проходит на 4/11 радиуса ниже центра — знак «Окоёма» в масштабе кадра; заголовок ограничен x 60–740, чтобы не заходить под кольцо.
14. **`og-layout.json` — в `.cache/og/`**, не в `public/og/`: отчёт гейта не уезжает в dist.
15. **V1 — модель и брак.** Kling pro на starter — «Requires plus plan»; в остатке 15,25 кр. и с `end_image` (петля без композита) — `kling_o3_flf` std за 5 кр.: остаётся на ретрай. Оба ролика почти статичны — со start = end модель держит кадр (второй промпт с явным движением травы, листвы, тумана и облаков ничего не изменил). Гейт движения (|ΔY| кадров 0/60 ≥ 2,5) добавлен к шву 90 §90.11 п. 5 как замер приёмки АД («▶» должен что-то показать). Третьей попытки нет: ≤ 1 ретрая (п. 7), а `kling3_0` std 7,5 и `minimax_h3` 10 — выше остатка 5,25.


**Ревью r1:**

16. **Правило объёмов, не ручные фокусы.** Ревью просило `cropFocus` двум кадрам; обрубки нашлись ещё у `tz-EXT~4x5` (сосед 9 %), `sl-EXT~4x5` (8 %), `tz-YARD~4x5` (7 %), `oy-EXT~4x5` (главный корпус срезан на 33 px). Объёмы в паспорте + решатель закрывают все cover-кропы и любые будущие; `cropFocus` оставлен для арт-дирекции (`sg-EXT~4x5`). Дальние корпуса в дымке в объёмы не входят: на hero `~m115` они — глубина, не обрубок.
17. **Лайтбокс: q42 и меньший мастер, не шумоподавление.** Сравнение в 100 % на `sg-TH` 2560w: d0 q50 и d0 q42 — кирпич и листва те же; median 3, median 3 + blur 0,8, median 5 и даже gaussian 0,6 (у sharp ступень: σ ≤ 0,55 — без изменений, 0,58 — −25 %) кирпич стирают. Мастер 2304 при 2560-px экране тянется ×1,1 — текстура остаётся. Лестница мастера фото — `d0 → s2432 → s2304 → m3 → m5`, вида — прежняя; повтор `--import` без `--force` перекодирует только мастер не на первой ступени (кодирование детерминировано — те же байты).
18. **Витрина без своего класса.** У media `css: []`, а классы чужих зон в моём файле дают `[css-owner]` — стили `src/assets/media/dev.css` на атрибутах `data-dev`; подключает только `src/dev/media.astro` (в сборку не попадает).

## Заглушки

Нет: меток TODO в файлах зоны — 0. Запись `V1` нет по фолбэку (решение Антона — тариф Plus и `kling3_0` pro 8,75 кр. или `minimax_h3` 2K 10 кр.; пайплайн `encode-video.mjs` готов). Ждут другие зоны (их метки TODO media): `Head.astro` (фавиконы, OG), `icons.ts` и `components/ui/stub/` (спрайт), `lib/images.ts` и `ph-stub.mjs` (prebuild этапа 1) — просьбы core ниже.

## Просьбы другим зонам (отправлены в `.builds/inbox/<зона>.md`)

| Кому | Что |
|---|---|
| core | 1) prebuild: `ph-stub` → `node scripts/media/placeholders.mjs && node scripts/media/import-media.mjs --crops` (порядок важен: кропы плейсхолдеров режутся из них); удалить `scripts/ph-stub.mjs` и `src/lib/media.fixture.json`, снять метку TODO зоны media в `lib/images.ts`. 2) `MediaFrame`: `focus: [number, number]`, `caption: string \| null`, `horizonY: number \| null`, все 13 полей обязательны. 3) `<Img>`: «< 160 px — `size="s"`» сравнивает `sources[].width` — это ширина кадра (≥ 1000), поэтому полная метка 154–165 px рисуется и на 96-px `coverRow`, и на `zhkMenu` и вылезает за кадр (видно на `/dev/media/`: `scrollWidth` 437 при 360). 4) `astro.config.mjs` `ZONES` — добавить `media` (витрина `/dev/media/`). 5) Мелочь: JPEG-фолбэк `<img src>` — 1440w даже у `zhkMenu` [320, 640] (≈ 200 КБ, качают только браузеры без AVIF) |
| complex | `focusY()` (`components/zhk/media.ts`) разбирает `"68% 55%"` — с манифестом молча даст 50 у всех кадров: принимать `[x, y]` (доли); кадров без записи нет — фолбэки 90 §90.15.6 по списку п. 7; `V1` нет (hero без видео, `videoOf()` это уже умеет); «3:2-форма» ленты T13 — `~3x2` есть у всех кадров галереи |
| core (этап 2) | `Head.astro`: 5 `<link>` фавиконов и манифеста вместо `markUrl`, снять метки TODO media у OG и фавиконов; prebuild — `make-og.mjs --cached`; postbuild — `iptc-dist.sh $OUT_DIR`; удалить `components/ui/stub/` и фолбэк в `icons.ts`; `.icon` хранит `round` концов и стыков; `ZONES` + `media` |
| qa-gates (этап 2) | `[og]` bbox — `.cache/og/og-layout.json`; IPTC у OG уже в файлах; `[icon-set]` — `ICONS` и `build-icons.mjs --check`; `[favicon]` — 8 файлов в `public/` |
| complex (этап 2) | V1 rejected — записи нет, hero без видео, `PUBLIC_HERO_VIDEO` не включать |
| core (r1) | хвост prebuild `make-og.mjs --cached`, удалить `ph-stub` и фикстуру (п. 1); `render()` — ширины к источнику (мастера 2304/2432); ратификация OG-линий 2/3 px, второй строки и лайтбокса q42; `[icon-size]` по `MIN_SIZE` |
| complex (r1) | `LIGHTBOX.q = 42`; кропы со сдвигом — без действий |
| qa (r1) | `budget.mjs [img]` — `BUDGET` с `presets`, `lab`, `cover`, `IPTC_AVIF_BYTES`; lightbox q42 |
| qa | `zone.exclude` не вешать на `.wt/media` (там мастера, не симлинк); `budget.mjs` `[img]` — правила 90 §90.15.3 уже в `scripts/media/lib.ts` (`BUDGET`, `budgetPlan`), замеры — `import-media.mjs --budget --json`; гейт §6.8 — `import-media.mjs --check` (сейчас красный только `V1`) |

## Входящие

Ревью r1 (ящик `.builds/inbox/media.md`):

- **синхронизация — откат zone/media → main (prebuild):** ✅ снято — main влил zone/media (`66d6a74`) с интеграционной правкой `c4fd987`: prebuild `placeholders.mjs && import-media.mjs --crops` (просьба core № 1). Хвост — `make-og.mjs --cached`, удаление `ph-stub` и фикстуры — у core (`inbox/core.md`, блок r1). `--crops` на сдвинутых кропах r1 проверен с нуля: те же байты по имени.
- **qa-gates — IPTC и входы OG:** `scripts/media/iptc-dist.sh` и `og.config.mjs` есть в zone/media (в main — после слияния). `og.config.mjs` без `export default`: `lint-ads` берёт `mod.default ?? mod` — пространство имён с теми же строками; новая вторая строка `DEMO_LINE` = `RAZDEL_NOTE`.
- **lot — `share-2`, `printer`:** ✅ оба в спрайте (Lucide 1.66.0, группа actions) — `hasIcon()` в `LotPage.astro` вернёт `true`, ↗ и слово «Печать» можно снять.
- **core — OG-привязка, lot — иконки вьюера:** закрыты на этапе 2 (ниже).

Этапы 1–2:

Этап 1: `.builds/inbox/media.md` — нет файла. Этап 2:

- **core — OG-привязка (D62) и alt:** ✅ 10 файлов `public/og/*.jpg` с именами `ogFile()`; `og:image:alt` кадров = `alt` `{z}-EXT` / `vl-EXT` (на картинке — имя ЖК и строка ИИ), у razdel заголовок картинки = `OG_ALT` (сверяет `og.test.ts`). Фавиконы — в `public/`, `<link>` — просьба core.
- **lot — иконки вьюера плана:** ✅ `maximize-2`, `zoom-in`, `zoom-out` в спрайте (Lucide 1.66.0) — `hasIcon()` в `LotPlan.astro` вернёт `true`, лупу `search` и знаки «+ −» можно снять.
- **core (ревью P2-14) — `horizon` и лес на 16 px:** ✅ решение 9.

## Не сделано (вне зоны или ждёт решения)

- `V1` — решение Антона (тариф или модель), затем `encode-video.mjs --manifest`.
- Раздел «Медиа» в `docs/REPORT.md` — файл не в `zones.json` media; факт для него: этот файл, `media/manifest.json._meta`, `media/qa/final.md`, `media/qa/v1-qa.json`.
- Простановка `<link>`, prebuild и postbuild — core (просьбы выше).

- accept 2026-11-03 19:05 · `92695aa` · verify --zone media: ❌ красный (dist-report/verify.md) — единственный красный гейт `html-validate`: verify зовёт его без `--config`, а сборка зоны в `.builds/media` вне `site/` (qa, `inbox/qa.md` п. 5); с `--config .htmlvalidate.json` — 0 ошибок. Зелёные: check 0/0/0, unit 583/583, zone-guard, contract, build, lint-styles; budget — предупреждение «снять pending T01» (T01 — complex)

- accept 2026-11-03 19:48 · `a33bbbf` · verify --zone media: ❌ красный (dist-report/verify.md) — 4 красных гейта, все вне зоны media: `html-validate` — тот же дефект verify (без `--config`, сборка вне `site/`: 84 сообщения правил по умолчанию `no-redundant-role`, `tel-non-breaking`, вывод 174 КБ рвёт JSON; с `--config .htmlvalidate.json` — 0, qa `inbox/qa.md` п. 5); `seo-assert` — `/404.html` title и og:title (core, в `known.json` qa); `feeds-assert` — T08 не сдан (lot); `link-graph` — `#menu` → `/zhk/` нет в футере 404 (core). Зелёные: check 0/0/0, unit 772/773 (1 пропуск), zone-guard (382 файла, меток TODO 0), contract, build, lint-styles, uniqueness; `import-media --check` — 0; LH mobile `/` 100/100/100/100 (LCP 916 мс, `[lcp-element]` — главная core без hero)

- accept 2026-11-03 22:16 · `be279e3` · verify --zone media: ❌ красный (dist-report/verify.md) — до слияния свежего main: `lint` — 3 новых `no-duplicate-selectors` в `layout.css`/`ui.css` core (в main qa уже внёс их в `known.json`), дальше этапа 2 verify не пошёл

- accept 2026-11-03 22:18 · `be4f902` · verify --zone media: ❌ красный (dist-report/verify.md) — после `git merge main` (`66d6a74` zone/media влита, `c4fd987` prebuild, `068fd7c` qa): красные только `seo-assert` (20) и `link-graph` (9) — дефект `deliveredFn()` verify (шаблон «сдан», если сдан любой вариант): несданные `T27` content (`/o-kompanii/`, `/faq/`, `/dokumenty/`, `/o-proekte/`, `/vladelcam/`) и `T27:kontakty|zapis-na-prosmotr|partneram` convert на `/karta-sayta/` core и в `llms.txt`/sitemap — уже в `inbox/qa-gates.md` (от другой зоны), файлов media среди них нет. Зелёные: check 0/0/0, lint (3 известных core), lint-styles, unit 1559/1561, zone-guard (27 файлов, TODO 0), contract, build (prebuild с `--crops`), html-validate, url-lock, media, contract dist; budget, feeds, uniqueness — предупреждения. LH mobile `/` × 3: 100/100/100/100, LCP 937 мс, TBT 0, CLS 0, крит. 62,8 КБ (`[lcp-element]` — Dz: главная core без hero, T01 — complex). Глазами: `vl-EXT~4x5` на главной 360 — корпус с угловой секцией и террасой целиком
