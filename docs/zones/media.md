# Зона media — фаза 1, этап 1: импорт кадров в сайт

> Кадры Higgsfield → мастера сайта (LFS), кропы, манифест `src/data/media-manifest.json` по §7.3 А5 / D95, весовые плейсхолдеры, бюджеты картинок.
> Ядро — `docs/spec/SPEC.md` §3 п. 15, §6.8, §7.2–7.3 (А5, З), D80, D95, D118; модули — `90-media.md` §90.9, §90.14–90.15, `60-tech.md` §60.6 п. 5, §60.9, `30-design.md` §30.9.4. Пути — от `site/`. Порт зоны — 4409, `astro dev` — 4309.
> Вход — итоги генерации: `media/manifest.json` (факт: 89 принятых кадров, 274,75 кр. из 290), `media/qa/final.md`, `media/qa/ad-final.json`; исходники — `media/raw/` корня main (только чтение).

## Готовность (03.11.2026)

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
npx vitest run scripts/media
```

`--import` без `--force` не перекодирует мастер с той же меткой (id, sha8 исходника, версия `v1`), но заново меряет бюджеты. Исходники ищутся в `OKOEM_ROOT/media/raw`, иначе в своей `media/raw`, иначе по `git --git-common-dir` (корень main). sha256 исходника сверяется с фактом. Полный импорт — ≈ 70 с при load ≈ 20.

## Что сделано

- **`scripts/media/lib.ts`** — чистые функции: `cropBox` (таблица 90 §90.15.3, `win-*` по раме), `focusInCrop`, `slugOf`/`masterSrc` (90 §90.15.1), `cropSrc`/`recipeOf`, `keyMask`/`blend` (композит), `recordsOf`/`cropsOf`/`sortManifest` (§7.3 А5), `checkManifest`/`altPrefix` (`--check`), `BUDGET`/`budgetPlan`, плейсхолдеры (`phPixels`, `bisectSigma`, `phSrc`, `placeholderRecords`).
- **`scripts/media/import-media.mjs`** — `--import`, `--crops`, `--check`, `--budget`; запись атомарная (tmp + rename), пул 3–4 задачи.
- **`scripts/media/placeholders.mjs`** — prebuild и `--init` (90 §90.15.5).
- **Тесты:** `lib.test.ts` (боксы по таблице, имена, ключ рамы, записи, `--check`, бюджеты, плейсхолдеры); `manifest.test.ts` — контракт настоящего манифеста только по JSON (в чужих worktree мастера — симлинк на main).
- **`src/dev/media.astro`** — витрина: места кадров (hero, feature, вид, отделка, стройка, лента) и листы всех кадров по ЖК.
- **`media/import-log.json`** — журнал импорта: размер, ступень, рецепты кропов, веса мест; **`media/qa/budget.json`** — 260 замеров `--budget`.

## Решения и отклонения (в рамках 90 и 60; ядро не меняют)

1. **Имя кропа** — `.cache/media-crops/{имя мастера}-{suffix}[.{рецепт}].{h8}.jpg`, плоско. 90 §90.15.1 пишет `{папка}/{имя}-{suffix}.jpg`, 60 §60.6 п. 5 — `{sha8 мастера}-{suffix}.jpg`; взято общее: плоская папка — её ищет glob `lib/images` (core), h8 — от sha256 мастера, бокса, рецепта и кодека (кеш общий для worktree, разные версии не затирают друг друга), префикс `{zhkSlug}-`/`okoem-` — его ждёт IPTC-правило `iptc-dist` (90 §90.15.4). Плейсхолдер — `.cache/media-ph/{id}.{h8}.jpg`, h8 — от id, размера, цвета, бюджета и версии генератора.
2. **«Форма мастера» — псевдоним-кроп** (`~3x2` у 3:2, `~16x9` у 16:9, `~4x5` у `vl-DET`) с `src` = мастер: пресет `gallery` (desktop `~3x2`) и cover-правило «16:9-форма» работают на любом кадре, без `[img-crop]` у 3:2.
3. **`focus` — `[x, y]` долями** (90 §90.15.2), у кропа — в его координатах; `caption: null` и `horizonY: null`, где нет значения (все 13 полей всегда есть). Фикстура core писала `"50% 50%"` — см. просьбы core и complex.
4. **Шумоподавление до бюджета.** Мастер вида — ступени плиты до композита (`d0 → m3 → m3s → m5 → m5s`, первая, где влезают все места вида; `~win-21x9` и есть почти весь мастер). Прочие мастера не трогаем: кроп, не влезший в своё место, получает свой рецепт (`m3 → m3b8 → m5`), рецепт — в имени файла, `--crops` воспроизводит его по одной записи. Так `sl-YARD` в B04 остался резким (1440w 145,8/160), а лента `~4x5` — `m3b8` (46,0 → 36,6 КБ; на 540w разницы не видно, проверено глазами). Запас к пределу — 4 % (IPTC в dist ≈ 0,5 КБ). Ступень q42 пресета (core) не понадобилась.
5. **Плейсхолдеры:** шум ячейками ≈ 1,25 px контрольной ширины и по каналам независимо, σ — 2…48 (90 §90.15.5 — 2…24): попиксельный шум мастера при уменьшении до 540w усредняется, и AVIF q50 весит 2–3 КБ вместо 40 (эффект из D118); при ячейке 6 px 40 КБ достигаются при σ ≈ 30.
6. **Кеш в этой worktree — свой.** `zone.sh setup` делает `.cache/media-{crops,ph}` симлинками на main; в `.wt/media` они заменены обычными папками (вне git), чтобы зона не писала в рабочую копию main. После влития манифеста кропы в main и других worktree создаёт prebuild (просьба core № 1). `zone.exclude` (qa) прячет `/site/src/assets/media` и в `.wt/media` — мастера добавлены `git add -f` явным путём (просьба qa).
7. **Нет кадра → записи нет** (90 §90.15.6): `tz-INT2`, `oy-INT2`, `sl-INT2`, `tz-BUILD-1`, `tz-VIEW-{forest,yard,street}-mid`, `oy-VIEW-{yard,street}-mid`; видео `V1` — до решения Антона записи нет. Плейсхолдеров на них не ставлю: tier B/C с решённым фолбэком.
8. **Грейд `tz-VIEW-forest-low`** (`qa/final.md`: «телефонный HDR») — median 3 плиты снял микроконтраст; насыщенность в композите в серии, отдельной правки нет.

## Заглушки

Нет: меток TODO в файлах зоны — 0. Запись `V1` появится с `encode-video.mjs` (этап 2) после решения по тарифу.

## Просьбы другим зонам (отправлены в `.builds/inbox/<зона>.md`)

| Кому | Что |
|---|---|
| core | 1) prebuild: `ph-stub` → `node scripts/media/placeholders.mjs && node scripts/media/import-media.mjs --crops` (порядок важен: кропы плейсхолдеров режутся из них); удалить `scripts/ph-stub.mjs` и `src/lib/media.fixture.json`, снять метку TODO зоны media в `lib/images.ts`. 2) `MediaFrame`: `focus: [number, number]`, `caption: string \| null`, `horizonY: number \| null`, все 13 полей обязательны. 3) `<Img>`: «< 160 px — `size="s"`» сравнивает `sources[].width` — это ширина кадра (≥ 1000), поэтому полная метка 154–165 px рисуется и на 96-px `coverRow`, и на `zhkMenu` и вылезает за кадр (видно на `/dev/media/`: `scrollWidth` 437 при 360). 4) `astro.config.mjs` `ZONES` — добавить `media` (витрина `/dev/media/`). 5) Мелочь: JPEG-фолбэк `<img src>` — 1440w даже у `zhkMenu` [320, 640] (≈ 200 КБ, качают только браузеры без AVIF) |
| complex | `focusY()` (`components/zhk/media.ts`) разбирает `"68% 55%"` — с манифестом молча даст 50 у всех кадров: принимать `[x, y]` (доли); кадров без записи нет — фолбэки 90 §90.15.6 по списку п. 7; `V1` нет (hero без видео, `videoOf()` это уже умеет); «3:2-форма» ленты T13 — `~3x2` есть у всех кадров галереи |
| qa | `zone.exclude` не вешать на `.wt/media` (там мастера, не симлинк); `budget.mjs` `[img]` — правила 90 §90.15.3 уже в `scripts/media/lib.ts` (`BUDGET`, `budgetPlan`), замеры — `import-media.mjs --budget --json`; гейт §6.8 — `import-media.mjs --check` (сейчас красный только `V1`) |

## Входящие

`.builds/inbox/media.md` на начало этапа — нет файла (просьб к media нет). Просьба core из ревью фундамента (иконки `horizon`, `trees` на 16 px) — в этапе 2 вместе со спрайтом 95 иконок.

## Этап 2 (не сделано)

OG × 10 (`make-og.mjs`, `~og` уже есть у 5 EXT), спрайт 95 иконок (`build-icons.mjs`), фавиконы и `site.webmanifest`, `iptc-dist.sh` в postbuild (core), `encode-video.mjs` и запись `V1` — после решения Антона, раздел «Медиа» в `docs/REPORT.md`.

- accept 2026-11-03 19:05 · `92695aa` · verify --zone media: ❌ красный (dist-report/verify.md) — единственный красный гейт `html-validate`: verify зовёт его без `--config`, а сборка зоны в `.builds/media` вне `site/` (qa, `inbox/qa.md` п. 5); с `--config .htmlvalidate.json` — 0 ошибок. Зелёные: check 0/0/0, unit 583/583, zone-guard, contract, build, lint-styles; budget — предупреждение «снять pending T01» (T01 — complex)
