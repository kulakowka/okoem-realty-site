# Зона convert — фаза 1

> Формы, «Написать», квиз, бронь, контакты, запись, партнёры (SPEC §7.2, §7.4). Ядро — §3 п. 17–18, §6.5, §7.3 Г–Ж, D9, D35–D36, D42, D46, D52, D59, D84, D86–D87, D107, D115; модули 80 (весь), 70 §70.10, §70.13–70.15, 30 §30.7, 40 §40.7.6, 20 §20.19, §20.22.
> Порт — 4407, `astro dev` — 4307. Пути — от `site/`.

## Этап 1 из 2 «Формы и каналы» (03.11.2026)

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 0 / 0 / 0 (225 файлов) |
| `vitest run` | ✅ 42 файла, 636 тестов (зоны — 9 файлов, 116: lead × 12 форм, payload, hours, mask, attr, storage, match 30 сценариев, goals, forms.config, code 10 000) |
| сборка зоны (`zone.sh build convert`, audit · open) | ✅ 4 страницы, postbuild без предупреждений |
| `budget.mjs` | ✅ 0 ошибок: L2 frame 2,56 КБ br (core 2,0 + forms ≈ 0,56; ≤ 3,4), остров `lead-form` 5,22 (≤ 6) + по намерению `open` 0,64 (первый command) и `payload` 1,75 (первый ввод), `attr` 0,72 (idle); каркас 441 узел (≤ 450); CSS зоны 2,23 КБ br (≤ 2,5), `site.css` 5,5 |
| html-validate (`.htmlvalidate.json`) | ✅ 0 на `/`, `/zapis-na-prosmotr/`, `/spasibo/` |
| Lighthouse 13.6 mobile (h2.mjs, load ≈ 13–27) | ✅ `/zapis-na-prosmotr/` 100/100/100/100 · LCP 0,93 с (h1) · TBT 0 · CLS 0 · крит. 51,7 КБ; `/spasibo/` 100/100/100/100 · LCP 0,94 с (h1) · CLS 0 |
| axe (wcag2a/aa, 21, 22aa, best-practice) | ✅ 0 на 390 и 1440: страница записи, ошибки + `<details>`, `#napisat`, `#lead` callback, `#lead` с ошибками |
| overflow | ✅ 0 на 320, 360, 390, 1024, 1440 (`/zapis-na-prosmotr/`, `/spasibo/`) |
| first-screen диалога показа с чипом лота | ✅ кнопка 490–546 при 375 × 553 и 360 × 640 |
| Сборка в браузере (Chrome) | ✅ консоль пуста; `lead:stub` {code, payload}; при отправке 0 запросов (чанк отправки — с первым вводом); префилл строкой; Esc закрывает `#lead`, фон — нет |
| `zone-guard convert` | ✅ чисто |

## Что сделано

- **Формы** (80 §80.2–80.8, 70 §70.10, §70.14.6): `forms/LeadForm.astro` (обёртка `<lead-form data-load="intent">`, сегменты T01 B14 — радио + без JS ссылки) → `LeadFormBody.astro` (одна разметка на 12 `FormId`) · `fields/{Input,Consent,ViewingDetails}.astro` · `forms.config.ts` (поля, обязательность, сегмент, тексты по контексту: `prices`, VIP, `showroom` с `data-before/after` D83, бронь `bookingHours`, способ покупки, `waitlist` до/после старта; `formCtx()`, `okTexts()`, `leadRules()`) · `texts.ts` (ошибки и служебные — в клиент через SSR-шаблон).
  - Порядок показа (D86 п. 3): H2 → чип → имя, телефон → согласия → [Записаться на показ] + подпись → `<details>` «Выбрать формат и время» (формат по ЖК: `sale/built` — В ЖК · Офис · Онлайн, `presale` — зал · онлайн, без ЖК — все 4; приложение — только «Онлайн»; ЖК фильтруется `:has()`; день «Пн…Вс» и интервалы из `company.hours`; трансфер — VIP или > 40 км).
  - Согласия (D86): `consent_pd` required, `consent_ad` (required только `subscribe`, `waitlist`), `clientConsent` у `partner`; без `checked`; «Текст согласия ↗» вне `<label>` (`ExtLink`), Политика под кнопкой, демо-строка.
  - Бронь (D35, 70 §70.13): `lot` + `intent` из `lotStatus` (`reserved` → `notify` только с телефоном), чип «Кв. N, корп. K · … · цена» + Dz + «Цены на …», допы «+ машино-место / кладовая» при свободных, подпись «Бесплатно · 72 часа после звонка менеджера · Условия брони», демо-успех «бронь не оформляется».
  - Без JS: `action="/spasibo/"` (у `endpoint` — адрес функции), кнопка `disabled data-nojs-off`, `<noscript>` с `tel:` и MAX.
- **`LeadDialog`** (`#lead`, `closedby="closerequest"`): в DOM — «Перезвоним вам» с номером и часами (без JS и ранний клик > 1 с), форма `callback` — `<template>` в самом диалоге; прочие — `tpl-lead-{form}` по `Base.leadForms`; `#tpl-lead-err` — строка ошибки, тексты острова и список кодов стран.
- **`WriteSheet`** (`#napisat`, 30 узлов): Позвонить → MAX → ВКонтакте → почта → [Перезвоните мне] → часы и «Сейчас на связи / не на связи — позвоним {день} после 10:00» (точка-индикатор); в демо мессенджеры → `/o-proekte/#messendzhery`, в проде — `data-msg`.
- **`LeadFinal`** (B14 «Офис и запись», `#zayavka`): офис 5/12 (имя SS4, адрес, часы, номер, «Как добраться», зал ВЛ — [Записаться в демонстрационный зал]) + форма 7/12; прочие формы — 8/12; `surface` `dark` — форма на светлой карточке. **`quiz/QuizBlock.astro`** (B17).
- **JS:** `forms/frame.ts` (L2: command `#lead` → `open.ts`, загрузка с pointerdown; `#zayavka`; submit до острова; `data-nojs-off`; `tel:` — копия на `(hover:hover) and (pointer:fine)` + тост, цели `click_phone`/`click_messenger`; «Сейчас на связи»; `captureAttr` в idle; Метрика по `consent`) · `forms/open.ts` (клон шаблона или inline-формы с перепрефиксом id, `data-ctx` → `ctx`, `data-place`, `data-intent`, закрыть `#napisat`, `showModal`) · `islands/lead-form.ts` (маска и коды стран, проверка на blur/submit, сводка, префилл строкой, черновик 300 мс, сегменты, `waitlist` после старта, успех с `min-block-size`, ошибка с [Повторить] тем же кодом, цели событиями) · `payload.ts` (`buildPayload`, `paramsFor`, `attrOf`; без импортов) · `submit.ts` (`stub` 400 мс + `lead:stub`, `endpoint` POST JSON с таймаутом 10 с и одним повтором, `mailto` — только код).
- **lib:** `lead.ts` (zod `LeadPayload`, `leadSchema(rules)` — обязательность по 12 формам, `showroom` только ЖК с залом, `waitlist` только `presale`, `adDoc ⟺ ad`, ≤ 32 КБ; `PLACES` = `Place`) · `code.ts` (crypto, 31 символ) · `hours.ts` (МСК = UTC+3, `whenText`, `onAirText`, `slotsOf`, `slotDate`, Intl для дат) · `mask.ts` (RU/KZ, 12 кодов + `ZZ`, 8–15 цифр, курсор) · `attr.ts` (first/last, 10 каналов, TTL 90 дней, без импортов) · `storage.ts` (`STORAGE` реестр, ls/ss с памятью и `data-store="0"`, `fav`/`cmp` `{v:1, items}`, `readQuiz`, `onStore`) · `metrika.ts` (`loadMetrika(ID)`, слушает `goal`/`param`) · `match.ts` (корзины, отбор, оценка 0,35/0,25/0,15/0,15/0,10, ≤ 2 на планировку, разбавление ЖК, ослабление, VIP, `quizProgram`, `quizTokens`) · `data/goals.ts` (20 целей, параметры, `leadGoal`).
- **Страницы:** `/zapis-na-prosmotr/` (T27: H1 одним блоком, форма `viewing` inline `#zayavka` на светлой карточке 7/12, сбоку — как проходит показ, офисы, «Что взять с собой», видео) · `/spasibo/` (T29, noindex: H1, демо-оговорка, [Выбрать квартиру], «Что дальше»). Витрина — `/dev/convert/` (12 форм, notify, VIP, showroom, диалоги, B14, B17).

## Как запускать

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd /Users/ak/sources/experiments/realty-site/.wt/convert
bash ../../.builds/slot.sh bash site/scripts/qa/zone.sh build convert   # → ../../.builds/convert
bash site/scripts/qa/zone.sh serve convert                               # h2 https://localhost:4407 (фоном)
bash site/scripts/qa/zone.sh dev convert                                 # http://localhost:4307/dev/convert/ (стоп: npx astro dev stop)
cd site
npx vitest run src/lib/{lead,hours,mask,attr,storage,match,code}.test.ts src/data/goals.test.ts src/components/forms
node scripts/budget.mjs --dist ../../../.builds/convert
node scripts/qa/lh.mjs https://localhost:4407 dist-report/lh --form mobile /zapis-na-prosmotr/ /spasibo/
node scripts/qa/shot.mjs https://localhost:4407 dist-report/shots --widths 360,1440 /zapis-na-prosmotr/ /spasibo/
```

## Решения и отклонения

1. **`callback` в `#lead` — шаблоном** (§7.3 Г «в DOM всегда»): формой в DOM каркас — 488 узлов при `[chrome-dom]` ≤ 450 (каркас core — 402). В DOM — «Перезвоним вам» + номер и часы (работает без JS и при раннем клике > 1 с), форму подставляет `open.ts`. **Нужен D** — просьба core.
2. **import() только без зависимостей.** `no-preload-helper` core снимает `__vitePreload` лишь в форме `(() => import(x), __VITE_PRELOAD__)`; при `__vite__mapDeps([…])` или `.then` внутри обёртки чанк остаётся с `import {t} from boot`, а boot экспорт теряет — frame падает с SyntaxError. Поэтому: остров будит L1 (`focusin` на `<lead-form>`), чанки `open`, `attr`, `hours`, `metrika`, `payload` — без статических импортов, вызов через функцию-шлюз. Просьба core — плагин.
3. **Остров ≤ 6 КБ:** тексты ошибок и коды стран — SSR (`#tpl-lead-err`), даты — Intl, сборка заявки и транспорт — чанк `payload` (1,75 КБ, грузится на первом вводе: при отправке 0 запросов). Сценарий «ввод → отправка» целиком — 5,22 + 1,75.
4. **`attr.ts` и `payload.attrOf()`** — одно правило TTL дважды (frame не тянет остров, остров — attr-чанк); тест `attr.test.ts` сверяет.
5. **LCP — h1:** на `/zapis-na-prosmotr/` H1 «Запись на показ квартиры — в офисе продаж, ЖК или по видео» одним блоком (с H1-split и лидом LCP-узлом были `p.lede`, затем подпись согласия); на `/spasibo/` текст первого экрана — 14/20 короткими строками.
6. **`fav.v1`** — формат 80 §80.12 `{v:1, items:[{id, t, p?, l?}]}` (20 §20.21 даёт `{id, t, title, zhk, plan}` — по ядру модуль конверсии владелец хранилища).
7. **Цели** — DOM-события `goal`/`param` (как `goal()` core): Метрика (`loadMetrika(ID)`) слушает их после согласия; остров не импортирует ни frame, ни metrika.
8. **Сводка ошибок** — строка статуса над кнопкой (`.lead__status`), поля — `aria-invalid` + `.field__err`; ссылки сводки ведут фокус на поле.
9. Мелочь lightningcss: `grid-row: 1; grid-column: 1` сворачивается и теряет колонку — «другая страна» в строке лейбла сделана `position: absolute`.

## Заглушки и TODO

- `TODO(core)` в `pages/{zapis-na-prosmotr,spasibo}/index.astro`: title/description/H1 — `meta('T27'|'T29', {path})` после влития SEO-слоя core (сейчас — по 50 §50.8 руками; H1 записи должен остаться ≥ 2 строк — LCP).
- Квиз (`Quiz`, `quiz-flow`, `QuizResult`, `quiz.config.ts`), `/kontakty/`, `/partneram/` — этап 2 (`TODO(convert)` в заглушках core-путей остаются).
- `match.ts` получает `MatchLot[]` — раскладка строк `catalog.<hash>.json` (`decode()` catalog) — в острове квиза, этап 2.
- Прод-тексты успеха (`{code}`, `{when}`) готовы, проверены только тестами (в демо не показываются, D86 п. 4).

## Просьбы (`.builds/inbox/`)

- **core:** плагин `no-preload-helper` (mapDeps и `.then`); D на `callback` шаблоном; `frame/actions.ts` → `fav`/`cmp` из `lib/storage.ts`; API загрузки острова из frame (сейчас — `focusin`); `<html data-pd-ver data-ad-ver>` — из frontmatter content.
- **qa:** `lint-styles` падает EISDIR на симлинке `src/assets/media` в worktree; снять `pending` у T27 `zapis-na-prosmotr`, T29 `spasibo`; e2e — чанк отправки грузится на первом вводе.
- **complex, catalog, lot, buy:** API B14/B17, `#lead`, `data-ctx`, даты D83 для `waitlist`/`showroom`, ключи хранилища, `param('family_check')`.

## Входящие (ответы)

- **complex — B14 и B17:** B14 — `src/components/forms/LeadFinal.astro` `{form, zhk?, office?, context?, heading?, segments?, surface?}` (имя по 80 §80.2.1; `heading` = H2 блока, `office` — id `company.salesOffices`, иначе офис ЖК, без ЖК — центральный). T01: `<LeadFinal form="viewing" heading="Записаться на показ или консультацию" segments={['viewing','callback','mortgage']} surface="alt" />`; T02: `heading="Запись на показ" surface="dark"`; ЖК `presale`: `form="waitlist" zhk="vl"` + `Base dates.start` с `salesStart` (бар `presale` добавляет его сам). B17 — `src/components/quiz/QuizBlock.astro` `{quiz?: boolean; surface?: 'base'·'alt'·'tint'}` (без `<Quiz>` на странице — `quiz={false}`, ссылка `/kvartiry/#podbor`).
- **catalog:** `carry` и `catalog.reload` — в `STORAGE` (session, necessary). B14 T04/T05/T15/T16 — `LeadFinal` (`surface="dark"`/`"tint"`, `zhk`); `fav`/`cmp` — `storedList` (`{id, t, p?, l?}`, новые первыми, пределы 50/4, `toggle()` → состояние). «Перезвоните мне» с `data-ctx {label}` — чип подставит остров. Квиз — этап 2.
- **buy:** `family_check` — параметр, не цель: `param('family_check', {result})` из `~/lib/metrika` (событие `param`). `#zayavka` с `data-ctx {purchase, calc}` — frame сливает в форму на клике (менять атрибут до клика — достаточно); `callback` с `data-ctx {purchase:'installment', lotId}` — ок. `data-carry` → `?price=` — catalog (`carry`).
- **qa — first-screen [dialog]:** кнопка отправки диалога показа — единственная `button[type=submit]` формы; при 375 × 553 с чипом лота — 490–546. Сценарий `form`: `[commandfor="lead"][value="viewing"]` → `#lead[open] form` — так и есть; остров грузится через L1 сразу после открытия.
- **core — meta()/graph():** перейду на `meta()` после влития (страницы зоны — T27, T29); для T27 `zapis-na-prosmotr` H1 нужен ≥ 2 строк при 360–412, иначе LCP-узлом станет подпись согласия первого экрана.

- accept 2026-11-03 19:19 · `39cce88` · verify --zone convert: ❌ красный (dist-report/verify.md) — единственный красный гейт `lint-styles`: EISDIR на симлинке `src/assets/media` в worktree (скрипт qa, просьба в inbox qa); правила модуля по файлам зоны — 0; check, unit 636, zone-guard, contract — зелёные; до сборки, budget и LH verify не дошёл — они прогнаны вручную (таблица выше)
