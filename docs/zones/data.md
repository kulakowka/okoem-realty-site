# Зона data

> Легенда, каталог, генератор, zod-контракт данных, загрузчик, индексы и проекции, цены, клиентский JSON, посадочные, фиды, токены юр. текстов.
> Ядро — `docs/spec/SPEC.md` §2, §3 п. 3–4, §6.6, §7.2–7.3 А; модуль — `docs/spec/10-data.md`. Пути — от `site/`. Порт зоны — 4402.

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
