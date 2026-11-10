# Зона data

> Легенда, каталог, генератор, zod-контракт данных, загрузчик, индексы и проекции, цены, клиентский JSON, посадочные, фиды, токены юр. текстов.
> Ядро — `docs/spec/SPEC.md` §2, §3 п. 3–4, §6.6, §7.2–7.3 А; модуль — `docs/spec/10-data.md`. Пути — от `site/`. Порт зоны — 4402.

## Ревью r2 (повторный) — правки (10.11.2026)

Отчёты: `docs/reviews/zone-data-r2-{spec,adversary}.md`. Находок 6: 1 P1 (adversary) и 5 P2 (2 spec, 3 adversary), P0 нет. Сделаны все 6, отклонённых нет. Два места, где ревью ждало букву ядра, сделаны по ядру SPEC, которое главнее модулей: потолки ТЗ — по §2 Б, порог VIP — по D52. Просьбы поправить модули 10 и 80 — в `inbox/core.md`. Мутаций 32, убиты все 32.

| № | Находка | Итог |
|---|---|---|
| 1 P2 spec | `similar()` не по букве B20: свой ЖК раньше других, у ступени другого ЖК ± 20 % цены и «сданный — к сданным» | ✅ Ступени по 20 §20.10 (B20): 0 — тот же ЖК и вид, ± 15 % площади, ± 20 % цены (10 §10.26); 1 — другой ЖК, тот же вид и `roomsLegal` (у студии `roomsLegal` = null — студия к студиям), без пределов цены и стадии; 2 — свой ЖК и вид; 3 — свой ЖК, другой вид. Внутри ступени — ближе по цене. Правило «сданный — к сданным» снял: в B20 его нет, а `[built]` (`lint-ads`) карточки строящихся очередей не считает. `sg-k7-6` → `sg-k10-4`, `sg-k14-6`, `sg-k9-36`, `tz-k3-16` (было `sg-k10-5`, 2-комн.). Тест считает ступени своим кодом по тексту B20 у всех 670 лотов. Добор из других ЖК — у 20 лотов, все карточки — тот же вид и комнатность; у 15 лотов СГ и СЛ есть строящиеся карточки. У всех 670 — ровно 4. lot может переходить на `similar()` (ящик lot) |
| 2 P2 spec | входящие complex r1: потолки ТЗ ≠ §2 Б, у `minsToMkad` нет даты; витрина после синка core | ✅ **Потолки:** L17 = 3,15 (`catalog.config.ts`). Основание — SPEC §2 Б: ТЗ «3,0–3,15»; канон главнее 10 §10.6 «L17 3,2». Итог: `zhkFacts/ZhkView('tz').ceiling` = [3,0; 3,15] = `classSpec.ceilings`. Потолок — производное `load.ts`, поэтому лоты, цены и статусы не изменились; в каталоге сменился только `configSha256`. `legendSync()` теперь сверяет потолки лотов по таблице Б (`LEGEND.ceilings`, эталон 136 → 146 чисел) и строку `classSpec.ceilings`. **Дата дороги:** новое поле `Project.minsToMkad.asOf` (`legendDate`). Значение — 2026-10-29: четверг, последний день окна «вт–чт, медиана 4 недель». Дата сдвигается с эпохой. Поле передаётся в `ZhkView.minsToMkad.asOf` и `ZhkFacts.minsToMkad.asOf`. Изменение аддитивное; ратификация `contracts-v1.N` — у ядра. Правило «= `poi.source.asOf`» не взял: у POI другой метод. **Витрина:** `import.meta.glob('../components/ui/kit/data-table.css', { eager: true })` — до синка core файла нет, glob пуст, сборка не падает. В таблицу ZhkView добавлены колонки «Потолки» и «До МКАД … на 29.10.2026» (скриншоты 360 и 1440) |
| 3 P1 adv | `landings.mjs` не ловит исключение `epoch()`: с `legend.ts` core «аргументы» → exit 1; `LEGEND_EPOCH=garbage` → стек | ✅ `guard()` оборачивает `siteEpochs`, `landingsAt` и `landingsDrift`: исключение → `[landings] …`, exit 2, одна строка, файл не тронут. Пустой lock = ANCHOR, как в core и `astro.config`. Тест: `LEGEND_EPOCH` 2026-02-30, garbage, 2026-1-1, 2026-13-01 × (`--check`, запись) → exit 2, stdout пуст, stderr — одна строка с датой; lock 2026-13-01 в open → exit 2; пустой lock → ок. С `legend.ts` из `zone/core` 3e31cfa — 12 из 12 |
| 4 P2 adv | гейт посадочных вне публикации только предупреждает, даже если в посадочной 0 лотов | ✅ `landingsDrift()`: у снятых — `{path, count, min, fail}`. `count` считается выборкой самой посадочной на эпохе сборки (T05 — ЖК + тип, T05t — ТХ ЖК, T16 — подборка). Причины — как у `near`; если строки нет в `near`, причина — `count`. `landingsGate()`: `count` (меньше `tipMin`/`facetMin`, тем более 0) — **ошибка в любой сборке**; доли, `zhks` и корпуса — ошибка только в публикации, иначе предупреждение. Строка гейта: «− /kvartiry/sdacha-2027/ — не проходит D94: лотов 0 < 5». CLI: closed на 2027-06-17 → exit 1, на 2027-06-16 → предупреждение. Verify на ANCHOR при lock 2028-03-25 → exit 1 (`sdacha-2029`). Снимать такие посадочные в `published()` или нет — решает ядро |
| 5 P2 adv | корзины квиза вне демо нарушают «в не-VIP ≥ 3», правило 1,15 × выбрасывает порог VIP; тест не отличает `round` от `ceil` | ✅ `bucketsOf()`: граница ≤ минимума цены выпадает; `vipThreshold` — граница всегда и при < 1,15 × вытесняет предыдущий квантиль (D52: VIP — «бюджет ≥ порога»). `quizIssues()` проверяет: 5–9 корзин, в не-VIP ≥ 3 лотов, VIP-ветка ровно с порога. `quizBuckets()` при нарушении бросает исключение; вызов стоит в prebuild (`client.mjs`, «квиз: 7 корзин …»). `quizRound()` вынесен. Края: 31 → 30 (`ceil` дал бы 35), 43 → 45 (`floor` — 40, шаг 1 — 43), 22,4 → 22, 29,6 → 30. Цены 60–250 млн → [80, 100, 120, 180]; P80 = 75 → [20, 30, 50, 80], VIP с 80; порог 100 — тоже граница. Демо не изменилось: [14, 18, 21, 25, 50, 80]. Важнее ли квантиля 50 и 120 — вопрос ядру |
| 6 P2 adv | 8 мутаций на краях спецификации живы; в `invariants()` своя копия «акция идёт» | ✅ Один `isActive()` (`schema.ts`, реэкспорт из `indexes`) — в инвариантах (2 места), генераторе и клиентском JSON (`activeOffers`). Синтетика: акция `start`/`end` ± 1 день — `activeOffers`, `chipOffers`, `lotView().promo`; инварианты в день старта (пусто) и в последний день (только «< 7 дней»); эскроу декларации ?? `company.bank` (у dkp — null); потолок 3,29 / 3,3 / 3,31; цена `limit − 1` / `limit` / `limit + 1` (ТХ не попадают); датированная подборка в одном корпусе (≥ 10 лотов → `buildings`, в двух — нет); два старта за 30 дней → последний при любом порядке очередей. Все 8 мутаций отчёта (B7, Z3, O1–O3, G1, G3, G4) убиты |

### Проверки (r2, 10.11)

| Проверка | Итог |
|---|---|
| `git merge main` | ✅ `f46c144`: синки qa, qa-gates, plans, 128 файлов; конфликтов нет; `catalog/check`, `landings --check` чисты |
| `astro check` · `prettier` | ✅ 0 ошибок (361 файл) · чисто |
| vitest data (`src/lib/catalog`, `pricing`, `scripts/catalog`, `src/pages/feeds`, `scripts/docs`, `icons`) | ✅ 19 файлов, 410 + 1 пропуск (было 397 + 1) |
| `landings.test.ts` с `legend.ts` из `zone/core` 3e31cfa | ✅ 12 из 12 (было 1 ✗) |
| Мутации | ✅ 32 из 32 убиты: `similar` 4, квиз 9, акции и эскроу 5, подборки и D94 3, `salesStart` 1, гейт и CLI 5, потолки 3, дата дороги 2 |
| `catalog/check` · `landings --check` · `client.mjs` | ✅ 6 файлов = генерация (`manifest`: `configSha256`) · 27 посадочных + 10 у порога · квиз 7 корзин, VIP с 80 |
| `zone-guard data` | ✅ чисто: 25 файлов, TODO 0, ждут зону 0 |
| `accept data` (`95a512a`) | ✅ **зелёный** со второго прогона (531 с). Первый прогон при нагрузке 78 упал в `unit` на чужом `scripts/feeds-assert.test.ts` (qa-gates): тайм-аут `afterAll` 30 с на `rmSync`; все 78 тестов файла зелёные, отдельно при той же нагрузке — так же. Второй прогон (нагрузка ≈ 36): check 0 (361 файл), unit 3 065 из 3 068 (84 файла), zone-guard, contract, build (prebuild чист: квиз 7 корзин), html-validate, budget, url-lock, media, glyphs — зелёные; feeds-assert 0 ошибок (653 `[feed-url]`: T08 не сдан); lint-ads 0 ошибок (5 «юристу», D37); e2e — 27 известных. Красные чужие гейты r1 (seo-assert, link-graph, lint-content, iptc) в `main` стали предупреждениями |
| Скриншоты | `/dev/data/` (astro dev, 360 и 1440): ZhkView — ТЗ «3,0–3,15 м», «До МКАД 35 / 50 мин на 29.10.2026» |

### Входящие (r2, 10.11)

`.builds/inbox/data.md` прочитан целиком. Новое после r1 (10.11):
- **complex r1 (spec) — потолки и дата дороги:** п. 2.
- **core — `legend.q()`, проверка эпохи, витрина:** `landings.mjs` ловит исключения `epoch()` (п. 3), витрина — через glob (п. 2).
- **qa-gates — сверки по контракту фида, `floors-total` ТХ:** к сведению; по `.builds/data` 0 ✗.
- **complex r1 (design) — бейдж стадии ≠ hero T03:** `zhkStage()` следует букве 30 §30.10 («Строится · {quarter}», квартал `keysByDdu`). Формулировку с «ключи» передал ядру с предложением «Строится · ключи в III кв. 2027»; complex попросил hero не трогать.
- **convert — `quizBuckets()` одна функция:** ок. Ответ — о самопроверке и двух правилах.
- Ответы — в ящиках core, lot, complex, convert и qa-gates.

### Как запускать (r2, 10.11)

```bash
INDEXING_MODE=closed LEGEND_EPOCH=2027-06-17 node scripts/catalog/landings.mjs --check  # sdacha-2027 без лотов → exit 1 в любой сборке
LEGEND_EPOCH=garbage node scripts/catalog/landings.mjs --check                          # кривая эпоха → exit 2, одна строка
node scripts/catalog/client.mjs                                                         # catalog.json + самопроверка корзин квиза
```

## Ревью r1 (повторный) — правки (10.11.2026)

Отчёты: `docs/reviews/zone-data-r1-{spec,adversary}.md`. Находок 11: 3 P1 (две — один гейт D94 × D7) и 8 P2, P0 нет. Сделаны все 11, отклонённых нет. Ядро ждут три буквы: ратификация гейта D94 × D7, поправка D93 (конец акции) и владение `similar`/`quizBuckets` — вопросы в `inbox/core.md`. Мутаций — 50, убиты все 50 (16 из отчётов + 34 по новым правилам).

| № | Находка | Итог |
|---|---|---|
| 1 P1 · 6 P1 | гейт посадочных D94 × D7 краснит unit после re-anchor и verify при Δ ≥ 46; края CLI | ✅ `landingsGate()` (`scripts/catalog/landings-drift.ts`): расхождение путей — **ошибка** только в публикационной сборке (`INDEXING_MODE` open/prod и `PUBLIC_SITE_ENV ≠ audit` — предикат D7-проверки lock из `astro.config.mjs`), в verify, зонах и closed — **предупреждение** со списком −/+, exit 0. `siteEpochs(site, env)`: lock и эпоха сборки — одной `epoch()` из одного `site/` (`OKOEM_SITE_DIR`, иначе каталог скрипта), ложного drift из чужого cwd нет; prettier без плагинов — запуск из любого каталога. `--epoch` без даты, `--epoch 2026-02-30`, лишний аргумент, кривая `LEGEND_EPOCH` — exit 2, файл не тронут. Тест: эпоха файла = lock ?? ANCHOR; drift — на подборке ANCHOR, не на файле; CLI — на копии `seo/` (lock нет / lock 2026-12-20, verify на ANCHOR — зелёный с предупреждением, open demo на 2026-12-17 — exit 1). Ратификация — у ядра |
| 2 P2 | `quizBuckets`/`sameLayoutOtherFloors`/`similar` не по 80 §80.10.2 и D90, без потребителей | ✅ **квиз** — по букве: nearest-rank, ≤ 30 млн — до 1 млн, ∪ {50, 80, 120} млн, без < 1,15 × и > максимума, VIP — нижняя граница ≥ `vipThreshold`; `bucketsOf(prices, vipFrom)` — чистое ядро. Демо: [14, 18, 21, 25, 50, 80], 7 корзин, VIP `[80, ∞)`, в не-VIP ≥ 3 лотов (было [14, 18, 20, 25], VIP нет). **similar** — ступени: 0 — буква 10 §10.26 (+ тот же вид), 1 — ЖК и комнатность, 2 — другой ЖК ± 20 % (сданный — к сданным), 3 — ЖК, 4 — другой вид ЖК; у всех 670 ровно 4 (было < 4 у 18). **На других этажах** — этаж ≠ свой, стояк → корпус → прочие, «№ · этаж» без повторов: строк того же этажа 1 552 → 0. Тесты по букве + края `bucketsOf` (nearest-rank, 30 млн, 1,10 ×, = максимуму). lot и convert попросил перейти на функции data, владение — вопрос ядру |
| 3 P2 · 11 P2 | `feedProd()`/`coordsAllowed()` и `geo` без тестов | ✅ `feedProd(mode = INDEXING_MODE, demo = SITE_DEMO)`: `endpoint.test.ts` — матрица 4 режима × демо (true только prod вне демо), по умолчанию демо-проект в prod координат не открывает. `geo`: 9 случаев — в диапазоне, края ±90/180, вне по каждой оси, лишний ключ, нет поля, строка; поля нет у офисов демо |
| 4 P2 · 11 P2 | `updatedAtOf` без конца + 1 закончившейся акции | ✅ `promoPriceDates(promoIds, offers)` → старт и конец + 1 каждой акции лота, отбор ≤ asOf — в `updatedAtOf()`. Края: до старта / старт / последний день / конец + 1 / позже. Свой расчёт по всем лотам на двух эпохах — с концом + 1. Поправка D93 — у ядра |
| 5 P1 | `client.test.ts` не держит 5 из 18 колонок; `familyLimitPrice()` без `cat` | ✅ тест «каждая строка»: строка, раскрытая через словари, = проекция `LotView` **по всем 18 колонкам** (тип `Record<колонка, …>` держит полноту) + `zk` = `ZhkView`; `pm` — ровно один бит, его номер → `dict.pm` = `[slug, chip, end]` акции; словари `b`/`fp` без лишних, `pm` = идущие акции. `fam: familyLimitPrice(cat)`; мок `getCatalog()` в тесте бросает — второй каталог больше не грузится |
| 7 P2 | проекции без тестов значений (10 мутаций) | ✅ блок «проекции: значения = свой расчёт из данных»: `zhkFacts` (ввод — ближайший, РВЭ сданных; края ТЗ/ОЯ min ≠ max), `zhkView` (ключи, ввод, «от — до», ₽/м², вид офиса — все три вида), `planView` × 50 (цена presale — 11 планировок ВЛ, этажи, корпуса, счётчики), `similarPlans` × 50 (правило различимо: «< 1 комнаты» меняет 44, 25 % — 4), `buildingView` × все корпуса (секции по `inSale`, у ВЛ 0), сотки ТХ (`sg-t2-1` «3,1», `sg-t6-4` «1,7»). 10 из 10 убиты |
| 8 P2 | инварианты не держат правила генератора | ✅ `invariants()`: `priceOld` ⇒ идущая акция из `promoIds`; `area` кратна 0,1; `ppm` кратен 100; у жилья `price = round(area · ppm)`. В «порча → ошибка» 6 строк (без акции, акция кончилась, ещё не началась, 48,04, 348 650, +4 001 ₽); коммерцию формула жилья не держит (10 §10.15) — проба в тесте |
| 9 P2 | управляющие символы в атрибутах XML | ✅ `serialize` бросает на `CONTROL` в атрибуте, `parse` — на `CONTROL` и сыром `<` в атрибуте; `spec.test.ts`: `\u0001`, `\uFFFE`, `<` в `internal-id` и `\u0008` в тексте → `checkYrl` — ошибка; `\t` — не ошибка |
| 10 P2 | `zhkStage` гасит «Старт продаж» в день старта | ✅ `ZhkView.salesStart`: presale — ближайший старт; sale — старт очереди за последние 30 дней (`SALES_START_DAYS`), иначе null; `zhkStage` — brand и для sale со стартом. Тест: vl-1 стартовала 0 / 30 / 31 день назад → brand / brand / neutral; у СГ, СЛ, ТЗ, ОЯ даты нет. complex попросил перевести свои копии бейджа на `zhkStage()` |

### Проверки (r1, 10.11)

| Проверка | Итог |
|---|---|
| `git merge main` | ✅ fast-forward до `0e751fb` (синк plans), конфликтов нет; `catalog/check` — 6 файлов = генерация, `landings --check` и `make-pdf --check` чисты |
| `astro check` · `prettier` | ✅ 0 ошибок (343 файла) · чисто |
| vitest data (`src/lib/catalog`, `pricing`, `scripts/catalog`, `src/pages/feeds`, `scripts/docs`, `icons`) | ✅ 19 файлов, 397 + 1 пропуск (было 18, 361 + 1) |
| Мутации | ✅ 50 из 50 убиты (скрипт: правка → свои тесты → откат) |
| `zone-guard data` | ✅ чисто, TODO 0 |
| `accept data` | ❌ только чужие гейты `main`, те же, что в r1–r4; файлов data в ошибках нет: `seo-assert` 20 и `link-graph` 9 — T27 «в published(), нет в dist», `lint-content` 4 — «трейд-ин» в `/404.html`, `/llms.txt` (core) и латиница `og.config.mjs` (media), `iptc` 38 — XMP кадров (media). Зелёные: check 0 (343), unit 2 296 из 2 299 (78 файлов), zone-guard, contract, build (prebuild чист), html-validate, url-lock, lint-ads, feeds-assert 0 ошибок (653 `[feed-url]`), pdf-check 0 ошибок, media |
| Скриншоты | не нужны: на 3 страницах сборки зоны вывод не меняется (квиз, похожие, бейдж старта — у потребителей) |

### Входящие (r1, 10.11)

`.builds/inbox/data.md` прочитан целиком. Новое после r3:
- **lot (P3) — `PlanView.explication` ≠ номиналу до 0,04:** ✅ `explication(d.rooms, layout, areaNominal)` — как у лота, последняя строка добирает остаток: Σ строк + Σ `part` = `areaNominal` точно у 50 из 50 (поправка у 25, ≤ 0,04 м²). Тест — точное равенство, строки до последней = геометрии.
- **core — `url.*` без таблицы, `url.offer`:** в `zone/core` `url.lot = lotPath`, `url.offer` — шаблонная строка; `lotSlots()` после синка core → main станет лёгким сам, правка в data не нужна.
- **qa-gates — «часы солнца не сверяю»:** ответ в ящике — `LotView.view.sunHoursMarch`, строка `viewLine()`.
- **синхронизация `dc08b67`:** main подтянут.
- Просьбы этого раунда: convert (`quizBuckets`), lot (`similar`, `sameLayoutOtherFloors`, экспликация), complex (`salesStart` 30 дней → `zhkStage`), core (D94 × D7, D93, контракт `salesStart`, владение), qa-gates (солнце).

### Как запускать (r1, 10.11)

```bash
node scripts/catalog/landings.mjs --check                                                  # verify/зоны: drift — предупреждение
INDEXING_MODE=open PUBLIC_SITE_ENV=demo LEGEND_EPOCH=2026-12-17 node scripts/catalog/landings.mjs --check  # публикация без re-anchor → exit 1
npx vitest run src/lib/catalog scripts/catalog src/pages/feeds                             # data
```

## Ревью r3 — правки (04.11.2026)

Отчёты: `docs/reviews/zone-data-r3-{spec,adversary}.md`. Находок 11: 2 P1 и 9 P2, P0 нет. Сделаны все 11. Решения ядра ждут три буквы спецификации: D93 (старт акции), 10 §10.5 (шаблоны ТЗ), 10 §10.24 (POI зала). Код по ним в зоне уже готов или вопрос задан с вариантами.

| № | Находка | Итог |
|---|---|---|
| 1 P1 | ветка отстаёт от `main` на 5 коммитов media, красные build и accept | ✅ `git merge main` (`5777f0c`) без конфликтов, prebuild `import-media --crops` чист, icons 96 → 95. Попутно — причина «178 удалённых файлов» в worktree: при слиянии слетели биты skip-worktree у `src/assets/media/**` (симлинк на main). Вернул их и поставил `sparse.expectFilesOutsideOfPatterns=true` в конфиг worktree, как у catalog. Синк data → main (`finishUpgrades`, `minsToMkad.method`, `azimuthDeg`, `accreditation`, `promoChips`, `yrlDates` и правки r3) — за агентом синхронизации |
| 2 P2 | вопросы qa-gates r1 и plans r1 без ответа | ✅ qa-gates: у ТХ `floors-total` = уровни дома (`LotView.levels`; у блока `floors` — максимум уровней, `block()`), проверку для ТХ можно вернуть. plans: схема верна, разбор и варианты — у ядра (п. 7) |
| 3 P2 | три метки «ждёт data» в чужих ветках | ✅ `Company.salesOffices[].geo?: {lat, lng}` (`.strict()`, диапазоны; в демо пусто). POI зала убран (п. 7). «CRM» — по букве 10 §10.23 до решения ядра: data готова одной строкой, content попросил перевести метку на ядро |
| 4 P2 | проекция не отдаёт засчитанную площадь наружного | ✅ `LotView.outdoor[]` и `PlanView.outdoor[]` — `OutdoorRow` с `part = outdoorPart(o)`. Тест: Σ `explication` + Σ `part` = `area` у всех лотов с геометрией (в сотых, точно). У T07 номинал геометрии сходится в пределах D75: ± 0,01 у 9 фикстур, ± 0,1 у прочих. `LotBadgeInput` берёт из наружного только `type` (подходит и сырой лот) |
| 5 P2 | prod-ветка фидов не защищена | ✅ `checkYrl(xml, { prod })`: в prod (`feedProd()`: `INDEXING_MODE=prod`, не демо) `yandex-building-id`/`yandex-house-id` = «0» или не `[1-9]\d*` — ошибка сборки. Координаты оффера ЖК YML — в список §8 (ящик core): в данных нет `Project.geo` |
| 6 P2 | дата цен дважды в описании YML у 12 из 26 | ✅ `feedTailDated()` (indexes): у строящихся дата — только в концовке D92, факты без «на {asOf}»; у сданных (СЛ) — в фактах. Тест: у 26 из 26 офферов дата ровно один раз; снапшот `tz-2-komnatnye` обновлён (одна строка) |
| 7 P1 | 5 просьб ящика без ответа; запись r2 «новое — только buy» неверна | ✅ ответы в 6 ящиков (core, content, complex, plans, qa-gates, lot). **POI:** `vl-showroom` (`kind: shop`) удалён: зал — офис продаж (`office-vl`, `showroom: true`), у ВЛ 5 POI. Тест — «у ВЛ 5, демонстрационного зала среди POI нет»; plans попросил пин `office-vl` на схеме района ВЛ. **Шаблоны ТЗ:** на 54 этажах `L06TR` и `L14TB` вместе, это 54 лота TR (9 со страницей: 7 свободных и 2 в брони), вид по фасаду R. Генератором проверил варианты. (А) `L06TR` → `L06BL` на том же `pos`: у 54 лотов вид «двор/улица», ppm −2,4 % в среднем (до −3,9 %), иначе всего 77 лотов из 626 (статусы), номера и стояки те же. (Б) перестановка `pos`: иначе 216 лотов. (В) оставить букву как допущение. Предложил ядру (А), таблицу 10 §10.5 до решения не трогаю |
| 8 P2 | `landings.json` прибит к ANCHOR, гейта нет | ✅ `landings.mjs`: эпоха файла — эпоха публикации (`seo/epoch.lock`, иначе ANCHOR), `--epoch` — пересчёт для re-anchor. `--check` в prebuild сверяет пути `landingsDrift(файл, эпоха сборки)`: при расхождении exit 1 «нужен re-anchor» со списком −/+. Тест `scripts/catalog/landings.test.ts`: Δ 45 — чисто, Δ 46 — `− sdacha-2027` (82 лота одного ЖК: `zhks`, `zhkShare`), +365 — `− sdacha-2027 + sdacha-2028`, CLI — коды выхода и текст. В core — следствие для `deploy-demo --closed` с 17.12.2026 и ошибка `epoch.mjs` (до и после читают один `landings.json`, 301 для `sdacha-*` не появятся) |
| 9 P2 | 8 неэквивалентных мутаций живы, 3 края без теста | ✅ **20 из 20 убиты:** 8 из ревью и 12 по правкам r3. По ревью: потолок `>=`, `lay.ceiling ??`, `similar` ±25 %, квиз P25, YML `<company>`, аккредитация > asOf, `LEGEND_TOKEN_RE`, `round` → `floor`. По правкам: `yrlDates` без salesStart и lock, `updatedAtOf` `<`, старт акции, 30 → 31 день, дата YML ×2 и ×0, JPEG ≥ 1, prod-ID, `part` сырой, drift ×2. Ожидания — своим расчётом: потолок — из `LAYOUTS`/`BUILDINGS` (таблица фида больше не берёт `v.ceiling`), `similar()` — у всех лотов со страницей, квиз — ещё и на ровной сетке цен (на данных демо P20 и P25 округляются в один миллион), `finishOptions` — у всех лотов и на половине рубля, 30 дней — края −30/−31, `{{x 2026}}`, `{{Y …}}`, `{{dd …}}`, `{{d 14.11.2026}}` |
| 10 P2 | `updatedAt` не видит старт акции | ✅ `updatedAtOf(statusDate, [шаги цены очереди, старт идущей акции лота], asOf)`. У 34 лотов `tz-terrasy-5` получилось 2026-11-01 = эпоха (было 2026-10-04 у 30). `lastmod` и `last-update-date` следуют сами, `[lastmod]` (≤ эпохи, = эпохе при источнике с этой датой) соблюдён. Тест: края функции и все лоты своим расчётом на двух эпохах. Букву D93 попросил дописать у ядра |
| 11 P2 | мёртвый `TOKEN_LIKE_RE`; нет минимума 2 JPEG в YRL | ✅ `TOKEN_LIKE_RE` удалён (не используется ни в одной зоне). `checkYrl`: после плана 2–4 JPEG (`YRL_JPEG`), план — `.png`, кадры — `.jpe?g`; кадр не из манифеста теперь роняет сборку, а не только `feeds-assert` |

### Проверки (r3)

| Проверка | Итог |
|---|---|
| `astro check` · `prettier` | ✅ 0 ошибок (340 файлов) · чисто |
| `vitest` data (`src/lib/catalog`, `pricing`, `scripts/catalog`, `src/pages/feeds`, `scripts/docs`) + `scripts/media/icons.test.ts` | ✅ 18 файлов, 361 + 1 пропуск (было 17 файлов, 348 + 1) |
| Мутации | ✅ 20 из 20 убиты (скрипт — правка, прогон своих тестов, откат) |
| `catalog/check` · `landings --check` | ✅ каталог перегенерирован (`manifest.json`: новый `configSha256` из-за `projects.yaml`, лоты те же) · 27 + 10, эпоха 2026-11-01 |
| Сборка (`slot.sh … build data`) | ✅ prebuild чист (`import-media --crops`, `landings --check` «эпоха 2026-11-01, сборка 2026-11-01»). YRL — 627 офферов, у каждого план и 3 JPEG; у 33 офферов `last-update-date` = дата фида (30 из них — старт акции). YML — 26 описаний, дата цен в каждом ровно один раз |
| `feeds-assert --zone data` | ✅ 653 оффера, 0 ошибок (653 предупреждения — T05/T07/T08 не сданы) |
| `zone-guard data` | ✅ `1922aec`: 33 файла, TODO 0 |
| `accept data` (`1922aec`) | ❌ только чужие гейты `main`, те же, что в r2; файлов data в ошибках нет. `seo-assert` 20 и `link-graph` 9 — T27 content/convert «в published(), нет в dist». `lint-content` 4 — «трейд-ин» в `/404.html` и `/llms.txt` (core), латиница в `scripts/media/og.config.mjs` (media). `iptc` 38 — XMP кадров media. Зелёные: check 0 (340 файлов), unit 1 916 из 1 919, zone-guard, contract, build, html-validate, url-lock, lint-ads, feeds-assert 0 ошибок, pdf-check 0 ошибок, media |
| `verify --zone data --keep-going --skip unit,build` | ✅ по зоне: overflow-360, transfer, inp, glyphs, photocontrast, LH mobile/desktop 100 × 4 (LCP 942/252 мс, TBT 0, CLS 0). Красные — те же 4 чужих; e2e — 13 известных (`dialogs.spec`, `known.json`) |

### Входящие (r3)

`.builds/inbox/data.md` прочитан целиком, заново с r1. Правка к записи r2: новыми были не только просьба buy, но и вопросы qa-gates r1 (`floors-total` у ТХ), plans r1 (шаблоны ТЗ), core r1 (`geo` офиса), content (роль «CRM»), complex r1 (POI зала) и core r2 perf (`lotSlots` → `lotPath`). Ответы — в ящиках, сводка — п. 2, 3 и 7. `lotPath()` пока есть только в `zone/core`: `status.ts` переведу после синка core → main. Для `url.offer` в `promoHref` спросил у core лёгкий путь.

### Как запускать (r3)

```bash
node scripts/catalog/landings.mjs --check                        # prebuild: файл воспроизводим + пути на эпохе сборки
LEGEND_EPOCH=2026-12-17 node scripts/catalog/landings.mjs --check # → exit 1 «нужен re-anchor»: − /kvartiry/sdacha-2027/
node scripts/catalog/landings.mjs --epoch 2027-11-01             # пересчёт для re-anchor (D7), до записи epoch.lock
```

## Ревью r2 — правки (04.11.2026)

Отчёты: `docs/reviews/zone-data-r2-{spec,adversary}.md` — 13 находок (3 P1, 10 P2; P0 нет). Сделано 12, № 7 (P1) — в зоне сделано всё, остальное — поправка D93 у ядра (с аргументом ниже).

| № | Находка | Итог |
|---|---|---|
| 1 P1 | ветка отстаёт от `main` на 26 коммитов, конфликт снапшота | ✅ `git merge main` (`f5a597a`), снапшот — версия зоны (маска `living-space`/`kitchen-space`). На слитом дереве: `catalog/check` 6 файлов ✅, `landings --check` 27 + 10 ✅, каталог на 43 геометриях |
| 2 P2 | гейт `docView().size` и `outdoorPart` без тестов | ✅ `docView(doc, cat, files?)` — манифест параметром: та же эпоха и файл → «75 КБ»; другая эпоха, чужой `file`, нет записи, нет манифеста → `null`. `outdoorPart`: сетка 0,50–60,00 м² × k 0,3/0,5/1 = десятичное «половина вверх» (17 853 точки); пример в комментарии был неверный (4,03 × 0,5 = 201,5 ровно) — теперь 2,01 × 0,5 → 1,01 (без поправки 1,00) |
| 3 P2 | просьба buy r1: дата аккредитации | ✅ `Declaration.accreditation: {bankId, date}[]` (`projects.yaml`, легенда) → `QueueLegal.accreditation: {bankId, name, date}[]` (имя — `creditors` `mortgage-programs.json`; у dkp `[]`); инвариант: банк — кредитор, дата — от декларации до asOf. Ответ — ящик buy; ратификация — ящик core |
| 4 P2 | `locality-name` = округ у СГ, СЛ, ТЗ (255 офферов) | ✅ `Project.feed.locality` (СГ «Павловская Слобода», СЛ «Жуковка», ТЗ «Пестово»; ОЯ/ВЛ — из `locality`), `locality` карточек не тронут; «г. о.» в `locality-name` — ошибка сборки фида. Тест: 627 офферов, ни одного округа. Топонимы — на ратификацию core |
| 5 P2 | нет предстартового чипа «−3 % · с {start:date}» | ✅ `promoChips(o) → {before, after, start, end}` (`status.ts`, без zod) и `chipOffers()` (`end ≥ asOf`: идущие и будущие). Тест на 3 акции: «с 14.11.2026 → до 15.12.2026», «с 01.11.2026 → до 01.03.2027», «с 01.11.2026 → до 31.03.2027»; витрина — раздел «Акции — пара чипов». Как выводить — ящик complex |
| 6 P2 | «этажи 1», «этажи 2» у строк-планировок | ✅ один этаж — «2-й этаж», диапазон — «этажи 1–2»; тест по всем строкам СГ/СЛ |
| 7 P1 | даты YRL против D93 и `feeds-assert` при lock | ◐ в зоне: одна формула `yrlDates()` (`status.ts`, реэкспорт из `indexes.ts`, как `feedBuildingState`) — для фида и для гейта; тесты: lock = эпоха у всех 627 → creation = last-update = дата фида, самопроверка чиста; сетка входов → `creation ≤ last-update ≤ generation`, T10:00 у прошлых дней. **Букву D93 не беру:** при lock на эпоху она даёт создание позже и обновления (626), и даты фида (627) — фид противоречит сам себе. Поправка D93 с формулой — ящик core; `feeds-assert` → `yrlDates()` — ящик qa-gates |
| 8 P1 | `invariants()` и `legendSync()` без отрицательных тестов | ✅ `schema.test.ts`: таблица «порча копии → ошибка» — 25 правил инвариантов (дубли, даты, priceOld, акции, pricing, коридор, бюджет, стояк, экспликация, ввод, РВЭ, concept, ДДУ, рассрочка, РНС→ЗОС, стройка, процент, 7 дней, аккредитация ×2). `legendSync(cat, ref?)`: подмена каждого из 136 чисел эталона SPEC §2 — расхождение у всех; порча данных (продан лот, статус очереди, документ) |
| 9 P2 | 4 из 8 мутаций фидов живы, кадры чужого ЖК | ✅ JPEG YRL и `picture` ЖК — `/_astro/{zk}-…` своего ЖК; факты описания у 627 (этаж из этажности, участок в сотках, корпус, ЖК, вид, отделка); порог 19/20/21 (null / 20 / 21); двойной счёт — ошибка `ymlCoverage` |
| 10 P2 | самопроверка `spec.ts`: 12 из 12 удалённых правил не ловятся | ✅ `spec.test.ts` — 86 тестов: значение не по формату на каждое правило `YRL_OFFER` (28), обязательные (23) и необязательные (6), повтор, картинки, rooms/studio, корень; YML — магазин, категории, сеты, 7 обязательных ×0/×2, оффер, param; покрытие ключей `YRL_OFFER` и `YML_VALUES` сверяется по именам |
| 11 P2 | ход стройки отчёта считается дважды | ✅ `reportProgress(doc)` — одна проекция для сводки T14 и таблицы PDF (квартал, конец квартала, месяц ≤ конца, строки); `progressAt()` без месяца ≤ даты → `null` (было — поздний месяц); «Этажей возведено» у корпусов после каркаса — этажность (корпуса 1–3 ТЗ — 9/8/9 вместо «—»; PDF глазами, стр. 2) |
| 12 P2 | опечатки токенов уходят в текст | ✅ `fillTokens()`: после подстановки любая `{`/`}` вне `{{d\|m\|q\|y …}}` — ошибка (`strayBraces()`); 11 форм в тесте, вкл. 6 из ревью; скан текстов `legal-tokens.test` — по значениям YAML/JSON и телу .md, значения сборки content `{{verified}}` разрешены (тексты ветки content — 10 файлов, 0 находок) |
| 13 P2 | «в Апрелевке — … в Апрелевке» | ✅ оффер ЖК — «ЖК «{name}» {place.text}.» (как core в `lib/seo.ts`); тест у 4 ЖК |

**Мутации:** 38 из 38 убиты — все из ревью (docView ×2, `+1e-7`, `invariants → []`, `legendSync → []`, 4 правила инвариантов, кадры ×2, участок ×10, порог `>`, `ymlCoverage >=`, 12 правил `spec.ts`, «таблица PDF на asOf», запасной месяц `progressAt`) и по правкам r2 (этажность, `strayBraces`, `yrlDates`, `promoChips`, `chipOffers`, аккредитация, место, «этажи N», locality).

### Проверки (r2)

| Проверка | Итог |
|---|---|
| `astro check` · `prettier` | ✅ 0 ошибок · чисто |
| `vitest` data (`src/lib/catalog`, `pricing`, `scripts/catalog`, `src/pages/feeds`, `scripts/docs`) | ✅ 16 файлов, 328 + 1 пропуск (было 196 + 1); весь `vitest run` — 74 файла, 1 850 + 2 пропуска |
| `catalog/check` · `landings --check` · `make-pdf --check` | ✅ 6 файлов (manifest — новый `configSha256` из-за `projects.yaml`, лоты те же) · 27 + 10 · 29 PDF = HTML |
| Сборка (`slot.sh … build data`) | ✅ фиды: `locality-name` 372/236/13/6, «2-й этаж», «ЖК … у лесного оврага в Апрелевке.»; `feeds-assert` — 0 ошибок (653 предупр. — T05/T07/T08 не сданы) |
| Глазами | PDF `tz-report` стр. 2 (pdftoppm) — этажность корпусов 1–3; `/dev/data/` 360 и 1440 — столбец «Аккредитация», раздел «Акции — пара чипов», без горизонтального скролла страницы |
| `zone-guard data` | ✅ `dd9d049`: 28 файлов, TODO 0 |
| `accept data` (`dd9d049`) | ❌ только чужие гейты `main`, файлов data в ошибках нет: `seo-assert` 20 и `link-graph` 9 — T27 content/convert «в published(), нет в dist» (`deliveredFn()` qa-gates считает T27 сданным по любому варианту; уже в ящиках qa-gates и qa от convert, media, core), `lint-content` 4 — «трейд-ин» в `/404.html` и `/llms.txt` (core), латиница в `scripts/media/og.config.mjs` (media), `iptc` 38 — XMP кадров media. Зелёные: check 0 (337 файлов), unit 1 850/1 852, zone-guard, build, html-validate, contract, feeds-assert 0 ошибок, pdf-check 0 ошибок |
| `verify --zone data --keep-going --skip unit,build` | ✅ по зоне: overflow-360, transfer, inp, glyphs, LH mobile/desktop 100 × 4 (LCP 928/245 мс, TBT 0, CLS 0); красные — те же 4 чужих |

### Входящие (r2)

`.builds/inbox/data.md` прочитан целиком. Новое с r1 — только просьба buy r1 (аккредитация) — сделано (п. 3), ответ в ящике buy. Остальное закрыто в r1 или ждёт ядро: `lotPath()` в `routes.ts` (catalog), «Время в пути» (complex), D66, D32 для PDF, форма даты Dz, PDF в `prebuild`. Мелочь complex «Многоквартирные жилые дома: Корпуса» — закрыта в r1 (`housesKind()`).

### Как запускать (r2)

```bash
npx vitest run src/pages/feeds/_lib/spec.test.ts src/lib/catalog/schema.test.ts   # таблицы «поломка → ошибка»
```

## Ревью r1 — правки (03.11.2026)

Отчёты: `docs/reviews/zone-data-r1-{spec,adversary}.md` — 23 находки (5 P1, 18 P2; P0 нет). Сделано 21, отклонена 1 (№ 9, с аргументом), 1 — ратификация у ядра (№ 6).

| № | Находка | Итог |
|---|---|---|
| 1 P1 | `DocView` отдаёт ИНН/ОГРН | ✅ `docRows()` (HTML: T14, `/dokumenty/`, DocCard) — только имя юрлица; `pdfRows()` — первая страница PDF с нулями «(демо)» (юр. документ D32; вопрос границы — в ящике core). Тест: в `docView().{title,line,issuer,summary,rows}` нет `ИНН|ОГРН|0{10}` у 29 из 29; в PDF — у 27 сторон, ключи строк PDF = HTML |
| 2 P1 | экспликация Σ ≠ area у 60 лотов (27 страниц) | ✅ остаток последней комнаты — от Σ `outdoorPart()` = round2(area·k) с поправкой половины вверх (4,03 × 0,5 → 2,02, а не двоичное 2,01); инвариант `schema.ts` — тем же правилом, допуск 0,001. Тест — по всем 608 лотам с экспликацией в целых сотых |
| 3 P1 | снапшот YRL держит площади геометрии plans | ✅ снапшот `tz-k4-118` — структура и теги, `living-space`/`kitchen-space` замаскированы; числа = `lotView()` у всех 627 офферов (таблица ожиданий) |
| 13 P1 | отчёт застройщика датирован раньше конца квартала (66 из 365 эпох) | ✅ `reportQuarter(doc)` — квартал перед кварталом `doc.date`, `docTitle()` подставляет его вместо `{{q}}` (DocView, PDF, Title). Тесты: сетка Δ 0…364 (`quarterEnd(q) < date ≤ quarterEnd(q+1)`), эпоха 2026-12-17 → «за III кв. 2026 … от 15.12.2026», квартал `documents.json` = reportQuarter на якоре |
| 14 P1 | тесты фидов — формат без значений (15 из 21 мутации живы) | ✅ таблица ожиданий: 26 полей YRL у каждого из 627 офферов своим расчётом (building-state, built-year, ready-quarter, rooms/studio, renovation, этажи, площади, district/locality, даты), YML — все param у ЖК, групп и планировок (Число комнат, студия 0, Отделка, Класс, max этажей, Этажи с уровнями); прямые тесты `feedBuildingState()` на границах кварталов, `creation-date` с `firstSeen`, эпоха +15 (РВЭ 2023 при квартале 2022), порог типа 3/2, тип без T05, `forbiddenInYml`. **Мутации: 31 из 31 убита** (21 ревью + 10 по правкам r1) |
| 4 P2 | `promoChip` «1 марта» | ✅ `{end:date}`/`{start:date}` = «01.03.2027» (70 §70.6.2, §70.0); клиентский JSON — тот же текст |
| 5 P2 | `viewLine()` «Меньше 1 ч…» не по D66 | ✅ возвращена ветка D66 буквально («0 ч солнца в марте»); предложение строки — в ящике core |
| 6 P2 | контракт расширен после тега | ⏳ не правка зоны: просьба contracts-v1.N в ящике core — `Company.service.warrantyVisitDays`, `ZhkView.classSpec`/`ukTariff`/`finishUpgrades`/`minsToMkad.method`, `LotView.building.azimuthDeg` (все — аддитивные проекции данных) |
| 7 P2 | `roomsH1()` дублирует H1 core | ✅ удалён: H1 группы — `facetForms(tip, { euro }).h1` (`lib/morph.ts`) |
| 8 P2 | `locality-name` = округ | ✅ `<district>` = `seo.okrug`, `<locality-name>` = населённый пункт из `Project.locality` (ОЯ — «Апрелевка», у СГ/СЛ/ТЗ пункта в данных нет — `locality`) |
| 9 P2 | концовка `built` без «года» и № РВЭ | ❌ отклонено: D92 и 10 §10.25 дают «Дом введён в эксплуатацию {date}.» буквально, а дата уже одной формы с Dz сайта (`disclaimer.ts` — `dateText`, «20 декабря 2022»). «года» + «разрешение № …» удлиняют концовки на 186 байт: `llmsTxt()` (≤ 4 096 байт) теряет пояснения, `seo.test.ts` core красный (4 087 Б). Расхождение 70 §70.0 (`{x:text}` с «года») и Dz — вопрос в ящике core |
| 10 P2 | «дома: Корпуса», блоки ТХ в многоквартирных | ✅ `housesKind()`: «Многоквартирные жилые дома (корпуса 1–6), ЖК …»; ВЛ — «… (дома 1–3) и блокированные жилые дома (блоки Т1–Т3), …»; эталон теста обновлён |
| 11 P2 | отчёт за III кв. считает договоры на asOf | ✅ договоры — `sold` со `statusDate ≤ quarterEnd`, свободно — без продаж, брони и снятия к той дате; подпись «Договоры и свободные квартиры — на 30 сентября 2026 года.»; тест сверяет таблицу и наличие октябрьских продаж |
| 12, 15 P2 | даты и Creator PDF с машины, sha меняется | ✅ `stampPdf()` после `page.pdf()`: CreationDate/ModDate = эпоха 00:00 МСК, Creator «Okoem make-pdf» (та же длина — xref цел), id структуры `node…` → ранги (счётчик DOM Chrome рос между рендерами). Тест: два рендера → один sha256; `--force` — манифест тот же, 29 из 29 |
| 16 P2 | `last-update-date` > `generation-date` | ✅ `offerDate()`: день эпохи — время фида 00:05; `last-update` = max(`updatedAt`, `creation`); тест: `creation ≤ last-update ≤ generation` у всех 627 |
| 17 P2 | опечатки токенов уходят в текст | ✅ `TOKEN_LIKE_RE`: `fillTokens()` бросает на `{asof}`, `{x:Q}`, `{x:q2}`, `{x.y}}`; `legal-tokens.test.ts` ищет остаток в текстах (формы content `{key\|a,b,c}` — только три кириллические формы, комментарии YAML — нет) |
| 18 P2 | ТХ-планировки «Этажи 1» | ✅ «Этажи» — от нижнего этажа до верхнего + уровни − 1 (ТХ — «1–3», двухуровневые — с верхним уровнем); описание ТХ — «3 уровня» |
| 19 P2 | две функции building-state | ✅ одна — `feedBuildingState(state, readyQuarter?, asOf?)` в `status.ts` (реэкспорт из `indexes.ts` для feeds-assert, просьба qa-gates) |
| 20 P2 | манифест PDF не сверяется; тест пишет в `public/` | ✅ `make-pdf.mjs --check` / `checkPdfs()`: версия, эпоха, `html` (sha256 исходного HTML) и sha файла; `docView().size` — только из манифеста той же эпохи. `make-pdf.test.ts` — во временный каталог (кеш общий); `--check` в verify — просьба core |
| 21 P2 | основание отчёта «ст. 19» | ✅ «Отчёт составлен по статье 23 Федерального закона № 214-ФЗ…» (ст. 19 — декларация) |
| 22 P2 | «13 в продаже», РВЭ «Квартиры и таунхаусы» | ✅ `unitsText()`: «11 квартир и 2 таунхауса в продаже»; подписи РВЭ и столбцы «Квартир и ТХ» — по составу очереди |
| 23 P2 | распроданный ЖК роняет YML, лоты пропадают молча | ✅ `feedProjects()` — только ЖК со свободными; `ymlCoverage()` в эндпоинте: Σ «Число объявлений» ≠ свободных ЖК → ошибка сборки со списком неопубликованных T07; тесты: СГ распродан, T07 не опубликованы |

Попутно: обход «наш.дом.рф» в `scripts/docs/html.ts` снят (tp() core его больше не режет); `firstSeen()` подключён в эндпоинт фидов (D93); заголовки столбцов «Квартир и ТХ» в образцах — по составу очередей. По ящику — `LotView.building.azimuthDeg` (lot), `ZhkView.finishUpgrades` и `minsToMkad.method` (complex).

### Проверки (r1)

| Проверка | Итог |
|---|---|
| `astro check` · `prettier` | ✅ 0 ошибок (271 файл) · чисто |
| `vitest` data (`src/lib/catalog`, `pricing`, `scripts/catalog`, `src/pages/feeds`, `scripts/docs`) | ✅ 14 файлов, 196 + 1 пропуск; весь `vitest run` — 59 файлов, 830 + 1 пропуск |
| Мутации (`feeds.ts`, `spec.ts`, `status.ts`, `indexes.ts`, `load.ts`, `sample.ts`) | ✅ 31 из 31 убита (было 6 из 21) |
| PDF | ✅ 29 PDF, Σ 2,05 МБ, max 126,9 КБ; `--force` — тот же манифест (29 из 29 sha); `--check` чист; глазами — РНС ВЛ, отчёт ТЗ стр. 1 и 3, РВЭ СГ стр. 2 (pdftoppm) |
| `zone-guard data` | ✅ 21 файл, TODO 0 |
| `accept data` (`d2fa206`) | ❌ только чужие гейты main: `lint` — 3 дубля селекторов core (`layout.css:415`, `ui.css:439, 458`; уже в ящике core от buy и catalog), из-за него прогон стоит на шаге 2 |
| `verify --zone data --keep-going` (тот же коммит) | ✅ всё зоны: check, unit 830/831, zone-guard, build (фиды: `checkYrl`/`checkYml`/`ymlCoverage` — 0), html-validate, feeds-assert 0 ошибок (653 предупр. — T05/T07/T08 не сданы), overflow-360, transfer, inp, LH mobile/desktop 100 × 4 (LCP 929/248 мс, TBT 0, CLS 0); ❌ чужие — `lint` (core) и `e2e [redirect-chain]` (`/KARTA-SAYTA/` = 200 на APFS — `h2.mjs`, уже в ящике qa) |
| Глазами | витрина `/dev/data/` «Документы-образцы» на 360 и 1440 — сводки без ИНН, горизонтального скролла нет |

### Входящие (r1)

`.builds/inbox/data.md` прочитан целиком; в зоне data сделано всё, кроме того, что ждёт ядро:

- **plans — снапшот `tz-k4-118`:** сделано (п. 3 выше) — площади жилая/кухня не в снапшоте; ответ — в ящике plans.
- **lot — азимут для розы плана:** `LotView.building.azimuthDeg` (= `Building.azimuthDeg ?? Project.views.azimuthDeg`); угол — `roseAngle()` plans у lot.
- **complex — поля ZhkView:** `finishUpgrades`, `minsToMkad.method` — есть (`classSpec` — этап 2). 8 точек «Времени в пути» — новые данные `projects.yaml`, ждут D ядра (вопрос в core).
- **qa-gates — чип акции:** «−5 % · до 01.03.2027» (п. 4); `feeds-assert` — просьба брать `feedBuildingState()` (п. 19).
- **catalog — «0 ч солнца»:** по ревью — D66 буквально; предложение «Меньше 1 ч…» — в core. `lotSlots()` через `lotPath()` — ждёт `lotPath()` в `routes.ts` (core).
- **core — `firstSeen()`:** подключён в `_lib/endpoint.ts`; `seo.test.ts` data удалён ещё на этапе 2.
- **content, buy:** закрыто на этапе 2 (`classSpec`, `ukTariff`, `company.service`, исключение `pages/kvartiry/**`, `familyLimitPrice()`).

### Как запускать (r1)

```bash
node scripts/docs/make-pdf.mjs --check     # без Chrome: манифест той же эпохи, HTML не менялся, файлы = sha256; иначе exit 1
```

## Фаза 1 · этап 2 — PDF-образцы и входящие (03.11.2026)

| Проверка | Итог |
|---|---|
| `make-pdf.mjs` | ✅ 29 PDF, 98 страниц (= `doc.pages` у каждого), 42–127 КБ (max `oy-declaration` 126,9 КБ ≤ 150), Σ 2,05 МБ; холодный прогон 3–5 с, из кеша ≈ 0,3 с без Chrome |
| `vitest` data (`src/lib/catalog`, `pricing`, `scripts/catalog`, `scripts/docs`, `src/pages/feeds`) | ✅ 14 файлов, 173 теста + 1 пропуск (нет `mortgage-programs.json`); новые — `scripts/docs/sample.test.ts` (16), `make-pdf.test.ts` (5); `seo.test.ts` удалён (просьба core); сверка `param` с `yml-sample.xml` теперь идёт. Весь `vitest run` — 54 файла, 746 ✅ |
| `astro check` · `tsc --noEmit` · `prettier` | ✅ 0 · 0 · чисто |
| Сборка зоны (`slot.sh … zone.sh build data`) | ✅ 29 PDF в `.builds/data/files/dokumenty/**`; `h2.mjs`: `application/pdf`, `X-Robots-Tag: noindex`, `max-age=86400` (FILES `/files/**`) |
| Глазами | все 98 страниц листами (pdftoppm), крупно — декларация, РНС, ДДУ, ДКП, отчёт, РВЭ, акты, бронь; витрина `/dev/data/` раздел «Документы» на 360 и 1440 — без горизонтального скролла |
| Lighthouse | эталонов LH у data нет (`zones.json` → `templates: []`), PDF — не страницы; в accept на собранных `/` (T01 pending) и `/404.html` — mobile 100/100/100/100, LCP 928 мс, TBT 0, CLS 0 |
| `accept data` | ✅ `788017d`: 0 красных (check 0, unit 746/747, lint-styles, zone-guard, build, feeds-assert 0 ошибок, overflow-360, transfer, inp, LH); первый прогон `b84c124` красный — `lint-styles` падал на висячем симлинке `src/assets/media` до слияния правки qa из `main` |
| `feeds-assert --zone data` (qa-gates) | ✅ YML: 88 ошибок значений `param` → 0; YRL — 0; предупреждения — только страницы несданных шаблонов |
| `zone-guard data` | ✅ после коммита |

### Сделано

- **`scripts/docs/`** (10 §10.20, D63, 70 §70.15.4):
  - `sample.ts` — один шаблон «Образец документа»: страница 1 — шапка (`issuer`, `title` с раскрытыми `{{q}}`, № и дата), таблица полей `docRows()` и основание документа; дальше разделы по `type` (ТЭП и корпуса, квартирография по `roomsLegal`, эскроу и гарантии D55 через `legalTokens()`, ход стройки `progressAt()` + `STAGE_TEXT`, договоры по очередям, условия брони из `company.sales`, бланки актов). Все числа — из каталога; страниц ровно `doc.pages`, иначе ошибка. `footerText()` — колонтитул 70 §70.15.4 обычным регистром, у документов компании без наш.дом.рф; `{url}` — страница документа (T14 или `/dokumenty/`), origin — `PUBLIC_SITE_URL` или `DOMAIN`.
  - `html.ts` — A4, страница = секция фиксированной высоты: бегущая строка с вордмарком и «Образец · демо», колонтитул и «стр. N из M» на каждой, содержание на первой (≥ 3 стр.), акцент ЖК из `tokens.json`. Текст — SS4, метаданные — Onest 500/600: только **статические TTF** (вариативный woff2 Chrome встраивает Type 3 — поток на глиф, ×2,5 к размеру, 160 КБ на 3 страницы). Декор (`.top`, линейка, номер страницы) — `aria-hidden`, в структуру тегов не идёт.
  - `pdf.ts` + `make-pdf.mjs` — Chrome `page.pdf()` (tagged → `Lang=ru`, `Title` = «{title} № {number} от {date} · Образец · демо»), проверка шрифтов и переполнения страниц до печати, страниц и ≤ 150 КБ после; кеш `.cache/pdf/<sha256(версия + HTML)>.pdf`; раскладка в `public/files/dokumenty/**` (лишние удаляются), манифест `src/.generated/documents.json` (`DocFiles`).
  - `lexicon.ts` — AD_RE + белый список 70 §70.8 и правила 70 §70.9 дословно (предпроверка до гейтов qa-gates); 0 нарушений и по тексту образцов, и по `pdftotext`.
- **Проекции** (`indexes.ts`, типы `DocRow`, `DocView`, `DocFiles`): `docRows(doc)` — таблица полей (одна для PDF и HTML-сводки T14, `brief` — 3–5 строк), `docView()`/`docViews()` — DocCard: `line`, `summary`, `size` («75 КБ», из манифеста; без prebuild — `null`), `docPage()`, `docFiles()`, `fileSize()`, `docCtx()`, `housesText()` («дома 1–3 и блоки Т1–Т3»), `queuesText()`, `andList()`, `notLater()` («не позднее II квартала 2027 года»), `landUse()` (ВРИ по этажности), `progressAt()`, `reportQuarter()`. `status.ts` — `STAGE_TEXT`.
- **Витрина** `/dev/data/` — раздел «Документы-образцы — docView»: строка DocCard, размер и страницы, сводка.
- **По ящику** (ответы — ниже, «Входящие»): YML-значения по справке, `ZhkView.classSpec`/`ukTariff`, `company.service`, словари без zod в `status.ts`, `viewLine()` без «0 ч», исключение `pages/kvartiry/**` из `legal-tokens.test.ts`, `seo.test.ts` удалён.

### Как запускать (этап 2)

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd site
node scripts/docs/make-pdf.mjs [--force]                 # → public/files/dokumenty/** + src/.generated/documents.json
npx vitest run scripts/docs                              # образцы, лексика, 29 PDF через poppler (нет poppler — пропуск)
pdftoppm -r 80 -png public/files/dokumenty/tz/tz-declaration.pdf /tmp/decl   # глазами
```

### Заглушки и границы

- Меток TODO в файлах data — 0. До шага в prebuild (просьба core) PDF попадают в сборку, только если `make-pdf.mjs` запущен вручную; `docView().size` без манифеста — `null`.
- `lotSlots()` — пока `url.lot()` (таблица ROUTES в клиенте), ждёт `lotPath()` core; `creation-date` YRL — ждёт `firstSeen()` в `main`.
- Обход `tp()` для «наш.дом.рф» — в `html.ts` (просьба core); `№` и единицы — узкий неразрывный пробел типографа, как на сайте.
- В SS4 нет «³» — в бланке акта «куб. м»; тест `make-pdf.test.ts` ловит системный фолбэк шрифта (Times) в `pdffonts`.
- Тегированный PDF — ≈ 25 % размера (структура таблиц); запас до 150 КБ у самой тяжёлой декларации — 23 КБ.

### Просьбы (в `.builds/inbox/`)

core — `make-pdf.mjs` в `prebuild`, `scripts/docs` в `test:data`, `tp()` режет «наш.дом.рф»; complex — `docView()`/`docViews()` для DocCard, T14 и `/dokumenty/`, `STAGE_TEXT` для T11; qa-gates — где PDF и манифест, что уже проверено, `lexicon.ts` как основа для PDF в `lint-ads`/`lint-content`.

### Входящие

`.builds/inbox/data.md` появился в 20:06 (на начало этапа его не было); всё в зоне data сделано:

- **core — `seo.test.ts` → `meta()` или удалить:** удалён (`src/lib/catalog/seo.test.ts`): в `main` `meta()` ещё заглушка, нормативные формулы T08/T08t — в `lib/seo.ts` ветки core, проверки 670 лотов — в её `src/lib/seo.test.ts`; две копии формул 50 §50.8 — лишние (D79). Ответы core (`ZONES` + `data`, `test:data`, `tpMeta`, домены в `tp()`, `firstSeen()`) — приняты; обход «наш.дом.рф» в `scripts/docs/html.ts` безвреден и уйдёт после слияния core; `firstSeen()` подключу в `_lib/endpoint.ts`, когда `lib/published.ts` с ним будет в `main`.
- **qa-gates — значения `param` YML:** `Конверсия` = 1, `Тип предложения` = «Продажа» (у всех офферов), `Рынок жилья` = «Первичный», `Число комнат` — целое, студия 0, «4+» → 4, `Число этажей` у оффера ЖК — максимум, `Отделка` — «Черновая · Чистовая · Под ключ» (предчистовой в справке нет — «Черновая», не завышаем), `Площадь` без `unit`. Самопроверка `checkYml()` теперь сверяет и значения (`YML_VALUES` в `_lib/spec.ts`), мутации — в `feeds.test.ts`. Структура (сеты, id, картинки) уже совпадала: ошибок не было. `feeds-assert --zone data` — 0 ошибок.
- **catalog — словари без zod:** `PROJECT_IDS`, `VIEW_IDS`, `NATURE_IDS`, `FEATURES`, `FINISH_IDS` и остальные словари §10.2 живут в `lib/catalog/status.ts` (клиентобезопасный, без zod), `types/catalog.ts` реэкспортирует — копии в `lib/catalog/view.ts` можно заменить импортом из `status.ts` (отдельного `src/types/dict.ts` нет: вне `data.own`).
- **catalog — «0 ч солнца в марте»:** `viewLine()` при `sunHoursMarch < 1` — «Меньше 1 ч солнца в марте»: та же ветка D66 и та же иконка `sun` (`ViewLineKind` не меняется — `horizon.ts` core и `card.ts` catalog не ломаются). Строка стороны («Окна во двор») — четвёртая ветка D66, решение ядра; нужна — пишите core.
- **catalog — `lotSlots()` через `lotPath()`:** жду `lotPath()` в `routes.ts` (просьба catalog → core); как появится — одна строка в `status.ts`.
- **content — `ZhkView.classSpec` и `ukTariff`:** поля есть (`classSpec` = `Project.classSpec` 01 §5.4, `ukTariff: [от, до]` ₽/м² в месяц). **`company.service.warrantyVisitDays: 3`** — в `company.ts` и схеме `Company`; токен `{company.service.warrantyVisitDays}` разрешается `legalTokens()`. **`legal-tokens.test.ts`** не обходит `src/content/pages/kvartiry/**` (словарь посадочной — `landingTokens()` content).
- **buy — `familyLimitPrice()`:** сделано в этапе 1 — `mortgagePrograms()` читает `src/data/mortgage-programs.json`, без файла — `MORTGAGE_REF`; метка заглушки buy снята.

## Фаза 1 · этап 1 — проекции, фиды, спайк d (03.11.2026)

| Проверка | Итог |
|---|---|
| `vitest` (data: `src/lib/catalog`, `pricing`, `scripts/catalog/**`, `src/pages/feeds`) | ✅ 13 файлов, 155 тестов + 2 пропуска по условию (нет `mortgage-programs.json`, нет `seo/fixtures/yml-sample.xml`); весь `vitest run` — 586 ✅, `qa/spike-lib.test.ts` один раз упал по таймауту 5 с при load 29, отдельно — ✅ |
| `astro check` · `tsc --noEmit` | ✅ 0 · 0 |
| Сборка зоны (`zone.sh build data` через `slot.sh`) | ✅ фиды в `.builds/data/feeds/`: YRL 627 офферов (1,56 МБ), YML 26 офферов (36,8 КБ); самопроверка `checkYrl`/`checkYml` по собранным файлам — 0 ошибок; 61 картинка фидов есть в сборке |
| Эталоны калькуляторов 10 §10.18.5 | ✅ все 20 (вкл. P1 IT № 6, 16) на эталонной реализации `scripts/catalog/calc/ref.ts`: платежи до 1 ₽, ПСК 4,500–13,366 · 19,240–19,740 · 6,500–7,000, бюджет № 20, рассрочка № 11 и сроки tz-1 4 · tz-2 10 · oy-1 10 · oy-2 19 |
| Спайк d (1 958 лотов) | ✅ цели 60 §6 — с запасом: холодная 72–96 с (≤ 6 мин), с кешем 39–73 с (≤ 90 с), RSS ≤ 1,0 ГБ (≤ 4) — ниже |
| `zone-guard data` | ✅ после коммита |
| Глазами | витрина `/dev/data/` на 360 и 1440 (скриншоты `qa/shot`), фиды в браузере — XML разбирается; горизонтального скролла на 360 нет, таблицы — регионы со скроллом |
| Lighthouse | — у data нет эталонов LH (`zones.json` → `templates: []`, 60 §60.18: «data — vitest, feeds-assert»); витрина — только `astro dev` |

### Сделано

- **Проекции до конца** (`lib/catalog/indexes.ts`, типы — `types/catalog.ts`): `LotView` + `sectionId`, `pos` (стояк шахматки), `explication` (Σ = area, D90); `PlanView` + `priceTo`, `floors`, `area`, `queues`, `buildings` (корпуса со свободными), `salesStart`; `similarPlans(fp, 4)`; **`BuildingView`** — `buildingView(id)`, `buildingsOf(zhk)` (без concept), `buildingLine()` — строка T09 50 §50.13 («Корпус 4: 9 этажей, 3 секции, 68 из 146 в продаже, ввод IV кв. 2027, отделка предчистовая»), шахматка по гейту D44, `/plans/genplan-{zhk}-k{n}.svg`; **`PremisesView`** — `premisesOf()` (T25, 19 из 26, НДС 22 %); **`ConstructionView`** — `constructionOf(zhk?)` (T11, T24: 8 месяцев); `documentsOf({projectId, phaseId, types})`; `poiOf(zhk)`; `parking`/`storage` по ЖК или `{phaseId}` (блок 7 лота); `companyFacts().ceilingsMin` (70 §70.14.2, 2,9 м).
- **`familyLimitPrice()`** без заглушки: `mortgagePrograms()` — `mortgage-programs.json` (buy), без файла — эталон `MORTGAGE_REF` (`schema.ts`, 10 §10.17); `load.ts` читает файл в `cat.mortgage`. метка TODO buy снята.
- **`legalTokens(scope?)`**, `fillTokens()`, `tokenText()`, `TOKEN_RE` (10 §10.26, 70 §70.18): `company.*` (без офисов), `warranty.*`, `facts.*`, `market.*`, `mortgagePrograms.*`, `asOf`; с областью — `queue.*` (QueueLegal; `contract` → ДДУ/ДКП, `land.kind` → собственность/аренда) и `program.*`, `creditor.*` (только active). Форматы: дата — `text` «18 марта 2024 года» (умолч.) · `date` «18.03.2024» · `iso`; квартал — `q` «II квартал 2027 года» (умолч.) · `qs` «II кв. 2027»; числа — без разрядов до 4 знаков; списки — «3, 3 и 1». Не трогает `{{d …}}` и `${…}`. **`scripts/catalog/legal-tokens.test.ts`**: каждый `{token}` из `src/content/legal/*.md`, `src/content/pages/**`, `components/ui/disclaimer.ts` разрешается хотя бы в одной области (сейчас токенов в них нет — тест зелёный и ждёт content), имена таблицы 10 §10.26, форматы, ошибки.
- **`feedDescription()`** — простой текст (`plainText()`: без U+00A0, U+202F, U+2011, U+2060, 50 §50.7), побуквенно = концовка фидов.
- **Фиды** `src/pages/feeds/`: `yrl-realty.xml.ts`, `yml-realty.xml.ts`; `_lib/feeds.ts` — чистые `yrl(ctx)`, `yml(ctx)`; `_lib/xml.ts` — сборка XML и строгий разбор без зависимостей; `_lib/spec.ts` — **самопроверка структуры** по спецификациям форматов (YRL: корень и xmlns, обязательные теги по категории и стадии, значения-перечисления, план первым, ≤ 1 + 4 картинок, без координат вне prod; YML: shop, валюта, категории и родители, сеты, обязательные поля оффера, `categoryId`/`set-ids` из списков, повтор url и picture в сете, имена `param` = `YML_PARAMS`, запрещённые URL); `_lib/endpoint.ts` — кадры ЖК JPEG 1440w через `render()` core (`{zhk}-EXT, AER, YARD, INT1`), `isPublished()`; **ошибка структуры роняет build**.
  - YRL: 627 офферов = `lotsOf()`, `internal-id` = lot.id, `rooms` = `roomsLegal` / `studio`, `category` квартира · таунхаус (+ `lot-area` в сотках), `deal-status` 214ФЗ · продажа от застройщика, `building-state` по 50 §50.10 (constructed → built, commissioned или прошедший квартал → hand-over), `built-year`/`ready-quarter`, `renovation` по 02 §11, `creation-date` = max(`salesStart`, lock) T10:00 МСК, `last-update-date` = `updatedAt`, `yandex-*-id` = '0', описание = факты + `feedDescription(lot)` ≤ 1 000.
  - YML: сеты `zhk` + `sg, sl, tz, oy`; офферы ЖК (`zhk-{id}`, T03, `price from` = lowPrice, 4 кадра, 8 параметров ЖК); строки-группы у ТЗ и ОЯ (по 5 комнатных T05 из `landings.json`, `price from` = `lotStats().min`, «Число объявлений» = count, картинка — план самого дешёвого лота); строки-планировки у СГ и СЛ (< 20 свободных, T07, ТХ — категория 2). Σ «Число объявлений» = 627.
  - `feeds.test.ts`: структура, «одна правда» с проекциями, суффикс ч. 7, запреты, мутации ловятся проверщиком, эпоха + 92, снапшоты оффера `tz-k4-118` и строки `tz-2-komnatnye`.
- **Калькуляторы — эталонная реализация** `scripts/catalog/calc/`: `ref.ts` (формулы 10 §10.18 дословно: `annuity`, `balance`, `pv`, `parts`, `mortgage`/`byLoan`, `psk`, `pskRange`, `budget`, `maxMonths`, `schedule`), `etalons.ts` (таблица 10 §10.18.5 — общая для ref и боевой реализации buy), тесты `mortgage`, `psk`, `installment`, `programs`. Боевые `lib/{mortgage,psk,installment}.ts` — buy.
- **Витрина** `src/dev/data.astro`: ZhkView, факты, корпуса ТЗ, планировки ТЗ, QueueLegal, фиды, токены, ПСК и эталоны. Маршрут `/dev/data/` появится, когда core добавит `data` в `ZONES` `astro.config.mjs` (просьба в ящике core); проверено локальной обёрткой конфига вне git.

### Спайк d — 1 958 лотов (с qa, 60 §60.19)

Временная страница на каждый лот (не в git): T08-подобная разметка на настоящих `Base`, `Head`, инлайн-`PlanSvg` лота (с зеркалом), `HorizonMeter`, Dz очереди, кадр вида `{zhk}-VIEW-{side}-{band}` (`IMG.view`, 288 файлов), блоки `spike-blocks` до HTML ≈ 29,6 КБ br. Сборка — 1 960 страниц, плейсхолдеры медиа, `concurrency` через обёртку конфига (`SPIKE_CONC`), `/usr/bin/time -l`, через `slot.sh`; машина общая — load average 11 → 38 за серию.

| `concurrency` | холодная (без `.cache/astro`, `.cache/vite`) | с кешем | RSS макс. | load |
|---|---|---|---|---|
| 1 | 73 с | 45 с | 0,90 ГБ | 14 · 20 |
| **2** (как в конфиге) | **72 с** | **39–43 с** | 0,94–1,01 ГБ | 11 · 19–35 |
| 4 | 96 с | 73 с | 0,83–0,85 ГБ | 20 · 38 |

Фазы (по логу): бандл Vite ≈ 10 с · рендер 1 960 страниц 10–15 с · картинки — холодная 32–49 с, с кешем 0,1 с · **postbuild core 24–32 с** (≈ 55 % сборки с кешем). **Итог:** цели (≤ 6 мин / ≤ 90 с / ≤ 4 ГБ) выполняются с запасом ×5 / ×2 / ×4; `concurrency: 2` оставить — 4 не быстрее (рендер упирается не в параллелизм, на общей машине хуже); фолбэки 60 §60.19 (AVIF `effort: 3`, меньше ширин) не нужны. Риски: настоящие мастера media тяжелее плейсхолдеров — холодная вырастет на кодирование (оценка ≤ 3–4 мин); главный резерв — postbuild (хеши CSP и дефисы по 1 960 файлам) — предложено core. Правка `astro.config.mjs` не нужна.

### Как запускать (этап 1)

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd site
npx vitest run src/lib/catalog src/lib/pricing.test.ts scripts/catalog src/pages/feeds   # всё data
npx vitest run scripts/catalog/calc                     # эталоны калькуляторов 10 §10.18.5
npx vitest run src/pages/feeds                          # фиды: структура, одна правда, снапшоты
cd .. && bash /Users/ak/sources/experiments/realty-site/.builds/slot.sh bash site/scripts/qa/zone.sh build data   # → .builds/data/feeds/*.xml
```

### Заглушки и границы

- Заглушек data у потребителей нет; меток TODO в файлах data — 0.
- `creation-date` YRL: `firstSeen(path)` из `seo/published-urls.lock` (D93) — параметр `FeedCtx`, эндпоинт пока не передаёт (lock ещё нет, формат — у core/qa-gates); сейчас = `salesStart` очереди.
- Имена и значения `param` YML — `YML_PARAMS` в `_lib/spec.ts` по 50 §50.10; значения «Конверсия» = «Звонок», «Тип предложения», «Рынок жилья» = «Новостройка» — до образца `seo/fixtures/yml-sample.xml` (qa-gates) не сверены; тест включится сам, когда файл появится.
- Имя строки-группы YML — формула H1 T05 50 §50.8 (`roomsH1()` в `_lib/feeds.ts`), пока `meta()` core — заглушка.
- Без страховки после 180-го месяца в `ref.ts` штраф + 1 п. п. — поверх `min(y + 4, КС + 3)` (при КС 14 оба прочтения дают 17 % и эталон 13,366 %); подтвердить buy.
- `render()` для кадров фидов кодирует и AVIF 1440w (4 × 4 файла, не используются) — `images.ts` не отдаёт JPEG отдельно; цена — доли секунды.

### Просьбы (в `.builds/inbox/`)

core — `data` в `ZONES` (`/dev/data/`), `src/pages/feeds` в `test:data`, `tpMeta()` оставляет U+00A0 (50 §50.7), postbuild — резерв скорости (спайк d), формат lock для `firstSeen`; buy — эталоны и `MORTGAGE_REF`, прочтение штрафа; qa-gates — `yml-sample.xml`, `checkYrl`/`checkYml` для `feeds-assert`; qa — итог спайка d; lot, complex, catalog, content — новые проекции и токены.

### Входящие

`.builds/inbox/data.md` на начало этапа (03.11.2026, 18:46) — пуст.


## Фаза 0 — готовность (03.11.2026)

| Проверка | Итог |
|---|---|
| Повтор генерации | ✅ два прогона — одни sha256 (`generate.test.ts`, `node scripts/catalog/check.mjs`) |
| Счёт SPEC §2 (`legendSync()` = `[]`) | ✅ 1 900 квартир + 58 ТХ (+ 26 помещений, 19 в продаже); свободно 627, бронь 43, страниц лотов 670 (ТХ 3); ВЛ на сайте 90 + 12 |
| Статусы очередей — снимок 02 §8 | ✅ sg-1 3/1/0/212 · sg-2 8/2/0/202 + ТХ 2/1/0/33 · sl-1 6/2/0/64 · tz-1 82/9/15/192 · tz-2 154/9/31/120 · oy-1 140/9/10/141 · oy-2 232/10/48/50 |
| Инварианты §6.6 и 10 §10.10 (`invariants()` в load.ts — иначе сборка падает) | ✅ ppm в коридоре, бюджеты ± 5 %, стояк не убывает, id и номера уникальны, `statusDate`/`updatedAt` ≤ asOf, `priceOld > price`, гейты очередей, стройка |
| `assertCapacity` | ✅ размещение, `placement()`, квартир в корпусе = §10.5, доли ± 2 п. п., 50 FloorPlan (ОЯ 11 · ТЗ 13 · СГ 9 · СЛ 6 · ВЛ 11) |
| Цена — 10 фикстур §10.9 | ✅ точное равенство; «от»: СГ 15,8 · СЛ 60,2 · ТЗ 11,8 · ОЯ 9,8 млн ₽; акция `tz-terrasy-5` — 34 лота, min ppm 316 900 |
| Факты D100 (`companyFacts()`) | ✅ 102 894 → «более 100 000 м²», 9 из 9, передано 1 121, строится 98 313 → «≈ 95 000 м²», 1 354 |
| Посадочные D94 → `seo/landings.json` | ✅ T05 — 17, T16 — 10 (= 10 §10.8 поштучно), у порога — 10 |
| Клиентский JSON (D18) | ✅ 670 строк, 627 свободных, 39,8 КБ → **6,4 КБ br** (≤ 16); `lotSlots` строки = SSR на всех 670 |
| `seo.test.ts` (D90) | ✅ title, H1, description 670 лотов уникальны в `closed` и `open`, title ≤ 60 (в `open` база ≤ 53 + « · демо»), title ≠ H1 |
| Эпоха `LEGEND_EPOCH=2027-02-01` | ✅ каталог грузится, инварианты и `[legend-sync]` зелёные, даты + 92 дня, кварталы + 1 |
| Сверка с прототипом 10-data-proto | ✅ строка-пример §10.14 `oy-k1-26` (13 657 290 ₽, 1,5 км, 120°, 9,4 ч) совпадает побайтно |
| Шахматка (по данным) | 12 страниц (2 i + 10 n: у всех корпусов n ≥ 2 есть свободные), 1 252 ячейки |
| `vitest run` · `astro check` · `tsc` · `npm run build` | ✅ 257 тестов (из них data — 86) · 0 ошибок · 0 · сборка `dev` и `audit/open` с `LEGEND_EPOCH=2027-02-01` |

### Как запускать

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd site
node scripts/catalog/generate.mjs           # src/data/catalog/{sg,sl,tz,oy,vl}.json + manifest.json (в git)
node scripts/catalog/check.mjs              # prebuild 3: повтор генерации = файлам в git, иначе exit 1
node scripts/catalog/client.mjs             # prebuild 4: src/.generated/catalog.json на эпохе сборки (LEGEND_EPOCH)
node scripts/catalog/landings.mjs [--check] # seo/landings.json на 2026-11-01
npx vitest run src/lib/catalog src/lib/pricing.test.ts scripts/catalog
```

После правки `projects.yaml`, `offers.yaml`, `catalog.config.ts` или `plans/derived.json` — `generate.mjs`, затем `landings.mjs`.

### Что сделано

- **Данные** (`src/data/`): `projects.yaml` — легенда §2 (5 ЖК, 9 очередей, `early.queues[]` — 6 ранних очередей с РВЭ и ключами, D100; СЗ и ГК, 3 декларации, `classSpec` 01 §5.4, `pricing` §10.9, `views` и `near`, `seo {place, okrug}`, `feed`, паркинг и кладовые, POI по 6, стройка ТЗ и ОЯ × 4 месяца — **единственный источник процентов и стадий**, D47, D95); `catalog.config.ts` — 43 планировки, 21 шаблон этажей, 44 корпуса и блока ТХ, коммерция, цели квартирографии; `company.ts` (D96); `market.json` (10 §10.16); `documents.json` (29 образцов, 10 §10.20); `offers.yaml` (3 акции, тексты 70 §70.6.2).
- **Контракт** `src/types/catalog.ts`: zod `.strict()` §7.3 А1 (Project, Phase, Building, Section, Lot — квартира, ТХ, коммерция, Layout, FloorPlan, PlanGeometry, Promo, DocumentItem, ConstructionUpdate, NewsItem, GuideItem, Poi, GenplanFile, LocationFile, Market, MortgagePrograms, Company), даты легенды брендированы и сдвигаются при разборе (`withLegend`), типы проекций §7.3 А2 (LotView, ZhkView, PlanView, QueueLegal, ZhkFacts, CompanyFacts, LotStats) и клиентского JSON v3.
- **Генератор** `scripts/catalog/`: `rng.mjs` (FNV-1a → mulberry32, `SEED=20261101`), `generator.ts` (чистая функция: обход, площади, паспорт вида, цена, статусы по квотам, `statusDate`, акции, коммерция, сериализация «лот на строку»), `inputs.ts`, `generate.mjs`, `check.mjs`, `client-json.ts` + `client.mjs`, `landings.mjs`.
- **lib**: `pricing.ts` (§10.9), `catalog/status.ts` (чистые, безопасны для клиента: статусы, `placement`, паспорт вида, `viewLine`, названия D21, слаги D20, `lotSlots`), `catalog/load.ts` (`getCatalog()`, сдвиг, производные лота, FloorPlan, экспликация), `catalog/schema.ts` (`invariants()`, эталон `LEGEND` §2), `catalog/indexes.ts` (`byId`, `lotsOf`, `lotStats`, `fromLabel`, `similar`, `sameLayoutOtherFloors`, `quizBuckets`, `parking`, `storage`, `commercial`, `activeOffers`, `publishedOffers`, `getQueueLegal`, `queuesOf`, `feedDescription`, `companyFacts`, `zhkFacts`, `zhkView`, `lotView`, `planView`, `plansOf`, `landings`, `legendSync`, `familyLimitPrice`).
- **Тесты**: `pricing`, `status` (в т. ч. `view` и `viewLine` на всех сторонах), `load` (схемы файлов, инварианты, `[legend-sync]`, эпоха + 92), `indexes` (посадочные — снимок §10.8, 50 слагов, проекции, факты), `seo` (670 лотов), `generate` (sha256, ёмкость, штуки §10.6, статусы, порядок ключей, удаление корпуса), `client` (670 строк, поля = LotView, слоты = SSR).

### Решения и отклонения (в рамках 10-data, ядро не меняют)

1. **Порядок ключей лота** в `catalog/*.json` — `id, kind`, затем база и свои поля (как `LotBase` 10 §10.13); `priceOld` — сразу за `price`. Тест сверяет порядок со схемой.
2. **Студия:** `areaKitchen: null` (кухня в общей комнате), в 10 — `M2`. Фиды — без `kitchen-space` у студии.
3. **Клиентский JSON v3 — три добавки** (нужны слотам карточки, иначе клиент ≠ SSR): `dict.zk[i][3]` — имя ЖК, `dict.b[i][7]` — ключи по ДДУ (`null` у сданных), `dict.pm[i] = [id, chip, end]` вместо `id`. Колонки — как в 10 §10.14.
4. **`lotSlots()` живёт в `lib/catalog/status.ts`** (чистый модуль без zod и fs): `slotLotOf(LotView)` — SSR, `slotLotOfRow(json, i)` — клиент, `lotSlots()` — тексты слотов. D18 называет `lib/catalog/view.ts` (catalog) — catalog реэкспортирует оттуда.
5. **`viewLine(view)` возвращает строку** (D66), ветку для иконки даёт `viewLineKind()` (`km` · природа · `sun`).
6. **`plans/derived.json`** — путь по 10 §10.30 в. 12 (глоб plans). Генератор и `load.ts` читают его, если он есть; нет — номинал и цели `[plan-target]` из `catalog.config.ts`, экспликация `null`.
7. **`ConstructionUpdate.id`** хранится от anchor (`tz-2026-07`), `load.ts` пересчитывает после сдвига. Стадии по месяцам (10 §10.21 их не задаёт): ТЗ К1–К3 — `facade` (07, 08) → `engineering` (09, 10); ТЗ К4–К6 — `frame`, `floorsDone` 7/6/5 → 9/8/7 (каркас закрыт с сентября); ОЯ К1–К3 — `roof`; ОЯ К4–К6 — `frame`, до 3/3/2 эт. к октябрю.
8. **Посадочные «у порога»** — по правилу 50 §50.4 (любая не прошедшая с ≥ 2 лотов): кроме четырёх T05 из §10.8, ещё T05t `sg/taunhausy` и T16 `penthausy`, `s-otdelkoy`, `sdacha-2028`, `s-vysokimi-potolkami`, `taunhausy`. В строках `near` — поле `fail` (какой порог не прошёл).
9. **`QueueLegal`** — поля §7.3 А2 + `id`, `projectId`, `n`, `saleState` (нужны оговоркам «{n}-я очередь»); у concept `getQueueLegal()` бросает ошибку (D10).
10. **Тексты акций** — из 70 §70.6.2 (владелец финальных текстов, D97): у `vl-pervye-20` title «Скидка на первые квартиры «Высокого луга»», а не «…на старте продаж…» из 10 §10.19.
11. **Документы:** эмитенты госдокументов — «Уполномоченный орган Московской области (демо)» и т. п., не реальные ведомства; даты образцов ДКП и документов компании (в 10 не заданы) — 2024-09-16, 2025-11-26, 2026-09-01.
12. **`classSpec`** — значения 01 §5.4 со словарём D37 («холл», «стойка консьержа») и без ₽ (`[price-attr]`, D105).
13. **POI:** демонстрационный зал и центр Звенигорода — `kind: shop` (в enum нет `office`); источник — YAML-якорь `&poi`.
14. **Коммерция:** назначения по кругу `кафе · магазин · услуги · офис + медицина`; дата статуса — восьмое число `rng(com:…)`. ТХ: порядок чисел `δ, u₂, uStatus, uDate, uPlot` по 10 §10.10 (в прототипе `uPlot` был четвёртым — отличается только `plotArea`).
15. **`feedDescription()`** у сданного ЖК с двумя очередями: «Продавец — … Дома введены в эксплуатацию: 1-я очередь — …; 2-я очередь — ….».
16. **Пути к данным:** скрипты — от `import.meta.url`; `load.ts` — от `import.meta.url`, а в бандле Astro (там он указывает на чанк) — от cwd `site/` (`OKOEM_SITE_DIR`), как `seo/epoch.lock` в `lib/legend.ts`. Проверено сборкой с временной страницей.
17. **`seo.test.ts`** до `meta()` core (D79, фаза 1) держит формулы T08/T08t 50 §50.8 и `TYPE` `morph.ts` у себя; проверки не меняются при переходе на `meta()`.

### Заглушки и просьбы другим зонам

| Зона | Что | Где сейчас |
|---|---|---|
| core | правки `package.json`, `.prettierignore`, адаптеры фикстур (`chrome-data.ts`, `horizon.ts`, `published.ts`), L0 preload — **список в `docs/zones/core.md` → «Просьбы data → core»**; владелец `seo/landings.json` — core (пишет `scripts/catalog/landings.mjs`, по 10 §10.1 — `scripts/seo/landings.mjs`: может обернуть или перенести) | — |
| plans | `src/data/plans/derived.json` по схеме `Derived` (`src/types/catalog.ts`); после него — `generate.mjs` + `landings.mjs`: меняются площади и цены, не штуки; появляется экспликация (D90). Геометрия читает `catalog.config.ts`: `LAYOUTS` (`win`, `kLayout`, `outdoor`, `target`), `FLOOR_TEMPLATES`, `BUILDINGS`; зеркало и поворот лота — `placement()` в `status.ts` | генератор берёт номинал и цели |
| buy | `src/data/mortgage-programs.json` (схема `MortgagePrograms` в `types/catalog.ts`, значения — 10 §10.17) | ✅ фаза 1: `familyLimitPrice()` и токены берут файл, без него — `MORTGAGE_REF`; `programs.test.ts` сверяет |
| catalog | `lib/catalog/view.ts` — реэкспорт `lotSlots`, `slotLotOf`, `slotLotOfRow` из `status.ts`; три добавки JSON v3 (п. 3); предикаты посадочных — `TIP_MATCH`, `facetMatch` (`indexes.ts`), фильтр клиента — те же правила по колонкам; JSON — `~/.generated/catalog.json?url` | — |
| lot | планировки — `planView()`, `plansOf()`; лот — `lotView()`, `similar()`, `sameLayoutOtherFloors()`; шахматка — корпуса n ≥ 2 со свободными (сейчас все 10) | — |
| complex | `zhkView()`, `zhkFacts()` (ВЛ = vl-1), `companyFacts()`, `construction[]` в `projects.yaml`, `documents.json`, `getQueueLegal()`/`queuesOf()`; гейт галереи (≥ 6 кадров) — по манифесту media, в `ZhkView` его нет | — |
| content | тексты посадочных — по `seo/landings.json` (`pages` ∪ `near`, 27 + 10); `legalTokens()` — фаза 1 data | — |
| media | `projects.yaml` готов к заморозке (D99): `views`, `construction[].progress` (стадии и `floorsDone` по месяцам — п. 7), ДнК и ТХ; `catalog.config.ts` — корпуса и этажность | — |
| qa | `zones.json` для data: кроме глобов §7.2 — тесты `src/lib/catalog/*.test.ts`, `src/lib/pricing.test.ts`; эталоны T08 из каталога: free — `tz-k4-118` (L13, `/zhk/tihiy-zaton/kvartira/k4-118/`), reserved — `tz-k4-22`; **«sl L30» и «ТХ T04» из §6.1 страниц не имеют** (L30 продан, T04 — ВЛ `presale`): крупный лот СЛ — `sl-k1-5` (L27, бронь) или `sl-k2-19` (L27, свободна), T08t — `sg-t2-1` (T02, свободен) и `sg-t3-1` (T02, бронь) | — |
| qa-gates | `[legend-sync]` — `legendSync()` (`indexes.ts`), эталон — `LEGEND` (`schema.ts`); `[concept-totals]` — `zhkFacts('vl')`, `zhkView('vl')`; фиды сверяют концовку с `feedDescription()` | — |

### Не сделано в фазе 0 (фаза 1 по 10 §10.29)

Фиды, `legalTokens()` и `legal-tokens.test.ts`, тесты `programs`/`mortgage`/`psk`/`installment`, спайк d — ✅ этап 1 фазы 1; PDF-образцы `scripts/docs/make-pdf.mjs` → `public/files/**` — ✅ этап 2 (выше). Осталось: пересборка каталога на `derived.json` всех 43 планировок (по мере plans).

### Открытые вопросы к ядру

Закрыты 03.11.2026: 1 → D111, 2 → D108, 3 → D109 (§7.3 А4).

<details><summary>Было</summary>

1. **Эталоны §6.1 «sl L30» и «ТХ T04»** не существуют как страницы по данным §2 (все L30 проданы, T04 — только ВЛ `presale`). Предлагаю: крупный лот СЛ — L27 (`sl-k1-5`), T08t — `sg-t2-1` (T02).
2. **D75 и §7.2** (10 §10.30 в. 12): `derive.mjs` пишет `src/data/plans/derived.json` (глоб plans), генератор читает его — подтвердить вместо «блока в `catalog.config.ts`».
3. **Клиентский JSON:** утвердить три добавки (п. 3) в §7.3 А4 или 10 §10.14.

</details>

### После ревью фундамента (03.11.2026, интегратор)

- Просьбы data → core выполнены (D108, D125): prebuild с `catalog/check`, `client`, `landings --check`; `.prettierignore` (`src/data/catalog/`, `src/data/plans/*.json`, `src/.generated/`); каркас, оговорки, `HorizonMeter` и `published()` — на `lib/catalog`, фикстура удалена.
- **`seo/landings.json` теперь файл data** (D108) и генерируемый выход `$generated`: plans, меняя геометрию, перегенерирует его вместе с `src/data/catalog/**`, prebuild сверяет побайтно.
- **`badgesFor()` и `zhkStage()`** — добавлены интегратором в `lib/catalog/status.ts` по 30 §30.10 (с vitest): лот — «Бронь» → акция → отделка не по умолчанию (`ctx.baseFinish`) → терраса или сад, ЖК — стадия с иконкой → акция, не больше двух. Каркас (`nav.stage`) и `ZhkCard` берут стадию отсюда. Владелец — data: правьте как свои.
- D3: минимумы ppm в данных (ОЯ 278,6, СЛ 634,1, ВЛ 447,8 тыс.) ≠ иллюстрации D3 — тексты «₽/м² от» — только из данных (D125).

- accept 2026-11-03 19:22 · `b84c124` · verify --zone data: ❌ красный (dist-report/verify.md)

- accept 2026-11-03 19:35 · `788017d` · verify --zone data: ✅ зелёный (dist-report/verify.md)

- accept 2026-11-03 21:55 · `d2fa206` · verify --zone data: ❌ красный (dist-report/verify.md)

- accept 2026-11-03 23:34 · `dd9d049` · verify --zone data: ❌ красный (dist-report/verify.md)

- accept 2026-11-04 00:52 · `1922aec` · verify --zone data: ❌ красный (dist-report/verify.md)

- accept 2026-11-10 12:10 · `0e751fb` · verify --zone data: ❌ красный (dist-report/verify.md)

- accept 2026-11-10 13:37 · `95a512a` · verify --zone data: ❌ красный (dist-report/verify.md)

- accept 2026-11-10 13:59 · `95a512a` · verify --zone data: ✅ зелёный (dist-report/verify.md)
