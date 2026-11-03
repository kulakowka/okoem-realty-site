# 80 · Конверсия и аналитика

> **Модуль SPEC v1.1, 01.11.2026**. Зона **convert** (порт 4407). Детализирует D9, D19, D34–D36, D42, D46, D52–D53, D57–D59, D70, D74, D83–D84, D86–D88, D96–D97, ядро §3 п. 17–18, §5, §6.5. «Почему» — 09; 03 §3.1, §9–12; 08 §3–4; 08b §2.9, §7.
> **Имена, пропсы, id, атрибуты, пути, слои JS — ядро §7.3** (D73). **Тексты** — финал в 70 §70.14.6 (D97); формулировки §80.4–80.5 — исходник для 70, при расхождении действует 70; в коде — `forms.config.ts` через `tp()`. MVP — без пометки; P1 — следующая итерация (контракт сейчас); P2 — позже; срез — D74.

---

## §80.0 Рамки

**Не здесь:** блоки и 1Э — 20; вид — 30; `<Dialog>`, `<Sheet>`, шапка, бар, L0/L1/frame, cookie, `consent.ts` — core; согласия, оговорки, микрокопи — 70; калькуляторы и код `FamilyCheck` — buy; выдача, ♡ ⇄ — catalog; лот — lot; CSP, env — 60.

**Файлы** (глобы — §7.2):

```
src/components/forms/{LeadForm,LeadDialog,WriteSheet,LeadFinal}.astro, forms.config.ts, fields/*.astro, frame.ts, submit.ts, islands/lead-form.ts
src/components/quiz/{Quiz,QuizResult}.astro, quiz.config.ts, islands/quiz-flow.ts
src/lib/{lead,attr,metrika,match,mask,code,hours,storage}.ts   src/data/goals.ts
src/pages/{kontakty,zapis-na-prosmotr,partneram,spasibo}/index.astro   src/styles/forms/{forms,quiz,napisat}.css
```

Порт «Сажени» (D103): `mask`, `code`, `hours`, `storage`, `ConsentField`, `forms/*`, UX квиза; заново — `match.ts`, `attr.ts`. `styles/forms/**` — в `site.css`, ≤ 2,5 КБ br.

**Принципы.** 1) Главная конверсия — **запись на показ**: имя, телефон, согласие → кнопка, остальное — в `<details>` (D86 п. 3); контекст уходит сам. 2) Минимум полей (08 §3.2). 3) Чисел кредита в формах, квизе и успехе нет (D12, D85). 4) Сроков не обещаем (D36); квиз без телефона до результата (D52); бронь сайт не подтверждает (D35). 5) **Демо:** `stub` — 0 запросов, Метрики нет (D42), мессенджеры → `/o-proekte/#messendzhery` (D84); поп-апов и таймеров нет (09 §9).

---

## §80.1 Точки конверсии

**Без формы:** `tel:{company.phone}` — `click_phone`; MAX, ВК — `company.channels.*.url` + `data-msg`, в проде с кодом (§80.9) — `messenger_code`; почта, «Новости в Telegram» (футер, D34) — `click_messenger`.

**Куда ведёт кнопка.** ◇ — `#lead`; `#zayavka` — inline-форма страницы (`data-ctx` сливается в неё, фокус на первое поле); → — ссылка. **Правило «Записаться на показ»** (шапка, бар, hero, карточки): на странице есть форма `viewing` (inline или шаблон) → ◇; на `/zapis-na-prosmotr/` → `#zayavka`; иначе → `/zapis-na-prosmotr/`. Прочие формы — так же. Диалог клонирует шаблон или inline-форму той же `form` (§80.2.1): шаблон нужен, только если inline-формы нет (−1,2 КБ br HTML на T01, T03–T06, T15, T16).

**Бар, ◀ hero, Secondary, финал — §1.2 А и Б** (D53). Ниже — точки внутри страниц, финал и шаблоны `#lead` (`callback` в нём есть всегда); места блоков — 20.

| T | Внутри страницы | Финал `#zayavka` | Шаблоны |
|---|---|---|---|
| T01 | B17 [Подобрать квартиру] `#quiz` | B14 `segments=[viewing, callback, mortgage]` | `mortgage` |
| T02 | «Сравнение проектов» → T03 | по 20 | `viewing` |
| T03, T06 `sale`/`built` | T03 после B03, T06 — [Прислать планировки и цены] ◇ `callback {topic:'prices', label}` | B14 `viewing {zhk}` | — |
| `/zhk/vysokiy-lug/**` | CTA шапки, бар `zhk` T10, T12–T14 (T09, T11 у `presale` нет), карточка зала B14 — [Записаться в демонстрационный зал] ◇ `viewing` (`showroom`, D9) | T03, T06, T07: B14 — зал + `waitlist` | `viewing` |
| T07 `sale` · `soldout` | Показ ◇ `{plan}` · [Перезвоните мне] ◇ `{plan}` + «Похожие планировки» (§1.2 Б) | — | `viewing` · — |
| T08, T08t | Показ ◇ `{lotId, korpus, lotPrice, lotStatus}`; [Запросить бронь] ◇ `lot` `book` (`reserved` — [Сообщить, если освободится], `notify`); «Купить без визита» → `/kak-kupit/distancionno/#zayavka` (D90 п. 3) | — | `viewing`, `lot` |
| T04, T05, T05t | пусто — [Перезвоните мне] ◇ `{label: фильтр}` + «Подобрать квартиру» → `/kvartiry/#podbor` | B14 `viewing {zhk}` | — |
| T15, T16 | 9-я карточка `QuizCard` → `#quiz` (только здесь, DU-38); пусто — `QuizCard` + [Перезвоните мне] ◇ | B14 `viewing` | — |
| T09–T14, T24 | — | B14 по 20 | `viewing`, если B14 не `viewing` |
| T17, T18 | §1.2 Б; T18 ипотечные — под расчётом [Подобрать программу] → `#zayavka` `data-ctx={calc, purchase}`; `FamilyCheck` — §80.11 | §1.2 Б | — |
| T19, T21 · T20 | — · [Выбрать квартиру] (`data-carry`), [Перезвоните мне] ◇ `{label}`; у `vl-pervye-20` — [Сообщить о старте продаж] → `/zhk/vysokiy-lug/#zayavka` | `subscribe` · — | — |
| T22, T23, T27 прочие, T28 | T22, T23 — «Подобрать квартиру» → `/kvartiry/#podbor`; `/faq/` — «Не нашли ответ?» | [Перезвоните мне] ◇ | — |
| T25 · T26 | [Обсудить] в строке → `#zayavka {unit}` · — | `commercial` · `parking` | — |
| T27 `kontakty` · `zapis-na-prosmotr` · `partneram` | номер ◀, офисы, «Написать» · форма в 1Э · ◀ [Зафиксировать клиента] → `#zayavka` | `callback` · `viewing` (`place="page"`) · `partner` | — |
| T29 `izbrannoe` · `sravnenie` | [Записаться на показ этих квартир] ◇ `{favorites}` · `{compare}`; «Отправить близким» | — | `viewing` |

**Бар вне таблицы Б** (D97): `/partneram/` — `default`, Primary «Фиксация» · «Фиксация клиента» → `#zayavka`; `/zapis-na-prosmotr/` — Primary → `#zayavka`. **Шапка и `#menu`** — D88 п. 1–2, 5; их «Записаться» — по правилу выше, «Подобрать квартиру» — `#quiz` на T01, T15, T16, иначе `/kvartiry/#podbor`; «Написать» → `#napisat`.

---

## §80.2 Архитектура форм

### 80.2.1 Компоненты

Сигнатуры `<LeadForm>`, `LeadDialog`, `WriteSheet`, `Quiz` — §7.3 Г. Типы ниже core переносит в `src/types/contracts.ts`:

```ts
type LeadContext = { zhk?: ZhkId; korpus?: string; lotId?: string; lotPrice?: number; lotStatus?: 'free' | 'reserved';
  plan?: string; unit?: string; label?: string /* чип */; topic?: 'prices'; format?: ViewingFormat;
  favorites?: string[]; compare?: string[]; quizLots?: string[]; quiz?: string[]; vip?: boolean;
  purchase?: Purchase; calc?: { program?: 'market' | 'family' | 'combo'; downPct?: number; kids?: number };
  addons?: { parking: boolean; storage: boolean } };
type Purchase = 'mortgage' | 'family' | 'installment' | 'cash' | 'tradein' | 'unknown';          // 'it' — P1 (D50)
type ViewingFormat = 'office' | 'site' | 'showroom' | 'online';
type Place = 'page' | 'header' | 'subnav' | 'bar' | 'hero' | 'menu' | 'napisat' | 'final' | 'zhk' | 'plan' | 'lot'
  | 'catalog' | 'empty' | 'chess' | 'quiz' | 'kak-kupit' | 'akcii' | 'novosti' | 'zhurnal' | 'stroyka' | 'dokumenty'
  | 'kommerciya' | 'parking' | 'kontakty' | 'partneram' | 'izbrannoe' | 'sravnenie' | 'faq' | 'footer' | 'success' | '404';
```

`Place` — ближайший `[data-place]`, умолчание `page`, B14 — `final`.

- **`LeadForm`:** `<lead-form data-load="intent">` → `<form method="post" novalidate data-place>` → H2 → `ContextChip` → поля → согласия → `Honeypot` → `FormSubmit` (кнопка, подпись, Политика, `<Disclaimer kind="demo" variant="form">`) → `<details>` (`viewing`) → `FormStatus`. Лот или цена → Dz. Id: inline `{id}-{field}`, шаблон `lead-{field}`. `forms.config.ts` — `{id, fields, required, adRequired?, segment, goal, texts}` × 12.
- **`LeadDialog`:** `<dialog id="lead" closedby="closerequest">`, по умолчанию внутри — `callback` и фолбэк §80.2.4; `Base.leadForms` → `<template id="tpl-lead-{form}">`. **Клон:** шаблон, иначе inline-форма той же `form` (значения сброшены, префикс id `zayavka-` → `lead-`), для `callback` — форма в `#lead`. Шаблон ≤ 1,2 КБ br, `LeadDialog` T08 ≤ 3.
- **`LeadFinal`** — B14 «Офис и запись» (D89 п. 4, раскладка — 20): карточка офиса `company.salesOffices` по ЖК (адрес, часы, → `/kontakty/#marshrut`; `presale` — зал и кнопка) + `<LeadForm mode="inline" id="zayavka" place="final">`.
- **Сегменты** (T01 B14): радио «Показ · Звонок · Ипотека», SSR — `viewing`; смена — клон в контейнер (прошлые `hidden`, имя и телефон переносятся); цель — по отправленной. Без JS — ссылки `#zayavka`, `/kontakty/#zayavka`, `/kak-kupit/ipoteka/#zayavka`.

### 80.2.2 Протокол открытия

```html
<button type="button" commandfor="lead" command="show-modal" value="viewing" data-place="lot"
        data-ctx='{"lotId":"tz-k4-118"}'>Записаться на показ</button>
<a href="#zayavka" data-place="kommerciya" data-ctx='{"unit":"tz-k1-p3"}'>Обсудить</a>
```

- `data-ctx` сливается с SSR-контекстом (кнопка главнее); другие зоны меняют его до клика, API convert не вызывают.
- `frame.ts` на `command` у `#lead`: клон → контекст в скрытые поля и чип → префилл, черновик → `aria-labelledby` → закрыть `#napisat` → `showModal()`. **Ранний клик** (D46): экспорт `openLead(source)`; L1 до frame — `preventDefault()`, `import()`, `openLead()`, > 1 с — нативно с `callback`; `#quiz` — `whenDefined('quiz-flow')` ≤ 1 с.
- `#zayavka`: слить `data-ctx`, фокус на первое пустое поле. Закрытие после `form_start` без успеха → `param('form_abandon')`.
- Квиз: `<button commandfor="quiz" command="show-modal" data-quiz>`; без `<Quiz>` — `/kvartiry/#podbor`. Ссылок с `?` нет.

### 80.2.3 JS (brotli q11; слои — D46, 60 §60.8.1)

| Модуль | Слой · когда | br, КБ |
|---|---|---|
| `forms/frame.ts` — §80.2.2, префилл, черновик, `tel:`, `[data-msg]`, `submit` до острова (`import()` → `requestSubmit()`), «Сейчас на связи» по `toggle` `#napisat` | L2 `forms` | ≤ 0,8 |
| `lib/attr.ts` (`captureAttr`) | из frame, idle | ≤ 0,4 |
| `forms/islands/lead-form.ts` + `submit.ts`, `lib/{mask,hours,code}` | intent | ≤ 6 |
| `quiz/islands/quiz-flow.ts` + `lib/match.ts` | intent; с `#podbor` — сразу | ≤ 6 + JSON |
| `lib/metrika.ts` | после «Принять» | ≤ 1 |

`lib/lead.ts` в клиенте — только `import type` (`[client-deps]`). Диплинки и шаринг MAX — только при `site.demo = false` (D84), в демо вырезаются.

### 80.2.4 Без JS

`stub`, `mailto`: `action="/spasibo/"`, кнопка `disabled data-nojs-off` (остров снимает `disabled`), `<noscript>` — «Форма работает с JavaScript. Позвоните {phone}» + «Написать в MAX». `endpoint` (P1): POST urlencoded → `303 /spasibo/`. `#lead` открывается нативно с `callback`; квиз — «Подбор работает с JavaScript» + [Открыть каталог].

---

## §80.3 Поля и валидация

**Общее.** Поле 52 px, шрифт 16, `<label>` сверху, подсказка — `aria-describedby`, чипы — `<fieldset><legend>`. Ошибка — на `blur` после изменения и на `submit`: сводка, фокус на первое неверное, `aria-invalid`. `autocomplete`, `inputmode`; у ПДн — `ym-disable-keys`. Диалог < 64em — `100dvh`, кнопка над клавиатурой, бар скрыт; `#lead`, `#quiz` закрывают Esc и ✕, не фон (D86 п. 5).

**Поля:** `name` ≤ 60 `^[\p{L}][\p{L}\s'’.-]{1,59}$`; `email` ≤ 120 `^[^\s@]+@[^\s@]+\.[^\s@]{2,}$`; `zhk` — радио + «Пока не решил» (по формату, §80.7); `format`, `app` (MAX · Телемост · VK Звонки), `day`, `slot`, `transfer` — §80.7; `city` ≤ 60; `addons` «+ машино-место», «+ кладовая» (при свободных), `parkingKind`; `program` «Рыночная · Семейная · Пока не знаю» (IT — P1; детей — только из `calc`); `tradeRooms`, `tradeCity`, `tradeArea` 10–500; `agency` ≥ 2, `inn` `^\d{10}(\d{2})?$`, `clientName`/`clientPhone` как `name`/`phone`.

**Телефон** — порт `mask.ts`: постепенно «+7 (999) 123-45-67», не мешает вставке и автозаполнению, принимает `8…`, `7…`, `+7…`; после +7: 3, 4, 8, 9 → `RU`, 6, 7 → `KZ`. «Номер другой страны» → `<select name="phoneCode">`: +375, +374, +996, +998, +971, +90, +44, +357, +381, +995, +66, +49, «Другой код» (`ZZ`); маска выключается, правило 8–15 цифр. В `remote` список раскрыт (01 §3.2).

**Согласия** (D86 п. 1, 70 §70.10.2–70.10.3): неотмеченные `consent_pd` (`required`) и `consent_ad`; `consent_ad` обязателен **только в `subscribe` и `waitlist`**; в `partner` — ещё `clientConsent` (`required`, подпись D86 п. 1 [юрист]). Подписи — 70 (реклама — «…в СМС, письмах и мессенджере»), «Текст согласия ↗» вне `<label>`, под кнопкой — Политика. Версии — `<html data-pd-ver="soglasie-pd@{v}" data-ad-ver="soglasie-reklama@{v}">` из frontmatter (D59).

**Антиспам:** honeypot `website` вне экрана (`aria-hidden`, `tabindex="-1"`); заполнен или `fillMs < 3000` → `suspect: true`, не отбрасываем.

**Повторный ввод** (3.3.7, DU-48): `form:contact` заполняет пустые `name`/`phone` и сворачивает их в «{name}, {phone} · Изменить»; согласия не префилятся. **Черновик** (D86 п. 5): `form:draft` без согласий, пауза 300 мс, удаление после успеха. ПДн в `localStorage` и URL нет.

**Ошибки:** телефон и ПДн — 08b §7, 70 §70.10.3; `waitlist` без рекламного — «Без этого согласия мы не сможем сообщить о старте продаж» (D86 п. 2); `subscribe` — «…не можем присылать новости»; ещё — «от 8 до 15 цифр вместе с кодом страны», «Укажите имя — так к вам обратится менеджер», «Имя — буквами, не короче двух символов», «Проверьте почту: нужны @ и домен», «ИНН — 10 или 12 цифр», «Подтвердите, что клиент разрешил передать данные», «Площадь — число от 10 до 500 м²»; сводка «Проверьте {N} {поле·поля·полей}».

---

## §80.4 Двенадцать форм

Обязательные — **жирным**, везде ещё согласия и honeypot. Кнопки — словарь 70 §70.14.6.

| `form` | Заголовок | Поля | Кнопка | Подпись | Цель |
|---|---|---|---|---|---|
| `callback` | Перезвоним вам · `prices`: Пришлём планировки и цены «{zhk}» | **phone** | Жду звонка · `prices`: Прислать планировки и цены | Менеджер позвонит в рабочее время: ежедневно {hours} по Москве · `prices`: Менеджер пришлёт в MAX или СМС | `lead_callback` |
| `viewing` | Запись на показ · VIP: Приватный показ с персональным менеджером · `showroom`: Запись в демонстрационный зал | **name**, **phone**; `<details>`: format, app, zhk, day, slot, transfer | Записаться на показ · `showroom`: Записаться в демонстрационный зал | §80.7 | `lead_viewing` |
| `lot` book | Запросить бронь квартиры | чип, **name**, **phone**, addons | Запросить бронь | Бесплатно · {sales.bookingHours} часа после звонка менеджера · [Условия брони] | `lead_booking` |
| `lot` notify | Сообщим, если квартира освободится | чип, **phone** | Сообщить мне | Позвоним или напишем, если бронь снимут | `lead_lot` |
| `quiz` | Пришлём подборку | **phone**, name | Прислать подборку | Менеджер пришлёт эти квартиры в MAX или СМС | `lead_quiz` |
| `mortgage` | Подберём ипотечную программу (T17 — «Подберём способ покупки») | program, **name**, **phone** | Подобрать программу | Подберём программу и банк. Данные банку без отдельного согласия не передаём | `lead_mortgage` |
| `remote` | Покупка без визита | **name**, **phone**, city, app | Обсудить покупку | Покажем квартиру по видео, договор подпишете электронной подписью | `lead_remote` |
| `partner` | Фиксация клиента | **agency**, **inn**, **name**, **phone**, **clientName**, **clientPhone**, zhk, **clientConsent** | Зафиксировать клиента | Фиксация — {partner.fixDays} дней, после показа — {partner.fixAfterViewingDays} | `lead_partner` |
| `waitlist` | Узнать о старте продаж первым | **phone**, name, **consent_ad** | Сообщить о старте продаж | Позвоним или напишем, когда откроются продажи | `lead_waitlist` |
| `subscribe` | Новости «Окоёма» | **email**, **consent_ad** | Подписаться на новости «Окоёма» | Старты продаж, ход строительства, акции. Отписаться — в любом письме | `lead_subscribe` |
| `tradein` | Обмен вашей квартиры | tradeRooms, tradeCity, tradeArea, **name**, **phone** | Оценить квартиру | Оценим вашу квартиру и предложим схему обмена | `lead_tradein` |
| `commercial` | Коммерческое помещение | чип, **phone**, name | Жду звонка | Расскажем о помещении и условиях покупки | `lead_commercial` |
| `parking` | Машино-места и кладовые | zhk (`sg`, `sl`, `tz`, `oy`), parkingKind, **phone** | Жду звонка | Расскажем, какие места и кладовые свободны | `lead_parking` |

- **`segment`:** `partner`, `commercial` — по форме; `vip` — `context.vip`, `lotPrice ≥ company.sales.vipThreshold` или ЖК класса `premium` (`sl`, `vl`; D52, D87) — свой заголовок, трансфер виден; иначе `retail`. **`lot`:** `intent` — из `data-intent`, иначе из `lotStatus`; `ask` — P1.
- **`waitlist`** — только `presale` (D86 п. 2); `concept` — `subscribe` без имени ЖК (D10); распроданная планировка — `callback` (§1.2 Б). После `salesStart` (D83) тексты — из `data-after`, остров переводит форму в `callback` (`label` «Старт продаж «{zhk}»», `consent_ad` не обязателен).
- **`topic:'prices'`** (business № 27) — `callback` без новой формы: свои тексты, чип «Планировки и цены «{zhk}»», `lead_callback {topic}`.
- `mortgage` из калькулятора — `data-ctx` `{calc, purchase}`; условия `partner` — `company.partner` (D57).

---

## §80.5 Отправка, успех, ошибка

**Цикл `submit`:** 1) `validate()`, ошибки → сводка, фокус, `param('form_error', {form, field})`; 2) `buildPayload()` — поля + контекст + `code = leadCode()` + `page`, `place`, `attr = attrForLead()`, `consent`, `hp`, `fillMs`, `suspect`; 3) кнопка `aria-busy`, `disabled`, «Отправляем…» (ширина фиксирована); 4) `submitLead()` → `SuccessPanel`, `ssSet('form:contact')`, удалить `form:draft[form]`, `goal(leadGoal(form, intent), params)`. **CLS 0:** контейнер получает `min-block-size` своей высоты, успех — внутри; пауза `stub` 400 мс.

**Успех** (фокус на заголовок; `{when}` = `whenText(now, hours)`: «сегодня до 21:00 по Москве» · «завтра после 10:00 по Москве» · «3 января после 10:00…»):
- **Демо** — текст 08b §7 без кода (D86 п. 4); бронь — «Это демо: бронь не оформляется» (08b §2.9) + вторая фраза прод-текста; показ — ещё «Вы выбрали: …».
- **Прод:** generic — «Готово. Заявка № {code}. Менеджер позвонит в рабочее время — {when}»; viewing — «Готово, вы записаны: {суббота, 7 ноября}, {13:00–16:00}, {офис продаж}. Менеджер позвонит подтвердить время — {when}» (без дня — «…и предложит время»); booking — 70 §70.13; quiz — «Готово. Менеджер пришлёт подборку — {when}»; partner — «Заявка на фиксацию № {code} принята…»; subscribe — «Готово. Новости будут приходить на {email}»; waitlist — по `Date.now()` (D83): до старта «Готово. Сообщим о старте продаж «{zhk}» — {salesStart}», после — generic.
- Ниже: [Продолжить в MAX] (только при `site.demo = false`), [Закрыть] или [Выбрать квартиру]. P1 — «В календарь», «Маршрут», «Уточнить время», «Откуда вы о нас узнали?».

**Ошибка:** `network`/`server` — текст 08b §7 + [Повторить] (тот же `code`), [Позвонить], [Написать в MAX] (не в демо); `validation` (422) — «Проверьте поля формы», подсветка по `errors[]` — P1; поля и черновик сохраняются.

**`/spasibo/`** (T29, `noindex`) — для POST без JS в `endpoint` (P1): H1 «Заявка принята», часы, [Выбрать квартиру], номер, MAX; без кода и ПДн.

---

## §80.6 Адаптер и `LeadPayload`

### 80.6.1 `submitLead()` — `components/forms/submit.ts`

`submitLead(p: Submission): Promise<{ok: true; code} | {ok: false; error: 'validation' | 'network' | 'server'; errors?}>`; провайдер — `PUBLIC_FORM_PROVIDER` (60 §60.12 ссылается сюда).

| Провайдер | Поведение |
|---|---|
| `stub` (умолч.) | 0 запросов; 400 мс → `{ok:true, code}`; `CustomEvent('lead:stub', {detail: {code, payload}})` на `document`; в консоль и хранилища — ничего |
| `endpoint` | POST JSON на `PUBLIC_FORM_ENDPOINT` (`credentials:'omit'`, `keepalive`, `AbortSignal.timeout(10000)`): `2xx` → ok, `422` → `validation`, иное → `server`, исключение → `network`; повтор — кнопкой с тем же `code` |
| `mailto` | аварийный: `mailto:{company.email.sales}?subject=Заявка с сайта {code}` — только код |

Сборка падает при `endpoint` без `https://`-адреса. CSP — 60; зарубежные сервисы форм запрещены (08 §3.1). Прод — ядро §8 п. 6–7.

### 80.6.2 Схема `lib/lead.ts` (zod, D59)

```ts
FORM_IDS = callback | viewing | lot | quiz | mortgage | remote | partner | waitlist | subscribe | tradein | commercial | parking
           // P1: selection | event | price_request
LeadPayload = { kind: 'lead'; v: 1; form; intent?: 'book' | 'notify'; segment: 'retail' | 'vip' | 'commercial' | 'partner';
  place: Place; code: /^[A-HJKMNP-Z2-9]{6}$/; page: '/…'; topic?: 'prices'; label?: ≤ 80;
  complex?: 'sg' | 'sl' | 'tz' | 'oy' | 'vl'; korpus?; lotId?; lotPrice?: int; lotStatus?: 'free' | 'reserved';
  lotStatusChecked: false /* D19 */; plan?; unit?; name?: 2–60; phone?: /^\+\d{8,15}$/; phoneCountry?: ISO-2 | 'ZZ'; email?: ≤ 120;
  viewing?: { format: 'office' | 'site' | 'showroom' | 'online'; app?: 'max' | 'telemost' | 'vk'; date?: 'YYYY-MM-DD';
              slot?: '10-13' | '13-16' | '16-19' | '19-21'; city?: ≤ 60; transfer?: boolean };
  addons?: { parking?; storage? }; purchase?: Purchase; calc?: { program?: 'market' | 'family' | 'combo'; downPct?: 0–90; kids?: 1–5 };
  tradein?: { rooms?: 0–4; city?; area?: 10–500 }; partner?: { agency; inn; clientName; clientPhone; clientConsent: true };
  quiz?: string[] ≤ 16; quizLots?: ≤ 12; favorites?: ≤ 50; compare?: ≤ 4;
  attr: { first?: Channel; last?: Channel };                                    // D87; touches, daysToLead, ids — P1
  consent: { pd: true; ad: boolean; pdDoc: /^soglasie-pd@\d+$/; adDoc?: /^soglasie-reklama@\d+$/; ts: ISO+03:00 };
  hp: string; fillMs: int; suspect?: boolean }
Channel = { src?; med?; cmp?; cnt?; trm?; erid?; ref? /* хост */; landing: '/…'; ts }
Submission = LeadPayload        // P1: discriminatedUnion('kind', [LeadPayload, HeardFromPayload, TouchPayload])
```

`adDoc` ⟺ `ad`; `pdDoc`/`adDoc` — из `<html data-*-ver>`, тест сверяет с frontmatter. Тело ≤ 32 КБ. Код — `lib/code.ts`: 6 символов из `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (`crypto.getRandomValues`), связывает заявку, мессенджер и звонок.

**Обязательность** (`superRefine`): `callback`, `commercial`, `parking` — `phone`; `viewing` — `name`, `phone`, `viewing.format`, при `showroom` — `complex` с залом; `lot` — `intent`, `lotId`, `phone`, при `book` + `name`, `lotPrice`; `quiz` — `phone`, `quiz`, `quizLots` ≥ 1; `mortgage`, `remote`, `tradein` — `name`, `phone`; `partner` — `name`, `phone`, весь `partner`, `segment='partner'`; `waitlist` — `phone`, `complex` в `presale`, `consent.ad`; `subscribe` — `email`, `consent.ad`, без `phone` и `name`.

### 80.6.3 Эндпоинт (P1, ядро §8 п. 6)

Yandex Cloud Function в РФ; JSON или urlencoded, `OPTIONS` с точным origin; та же схема; повтор с тем же `code` — upsert; дедупликация «телефон + форма за 30 минут»; > 5 заявок с IP за 10 минут → `suspect` (офис — `LEAD_IP_ALLOWLIST`); `200 {ok, code}` / `422 {errors}` / urlencoded `303 → /spasibo/`; дальше — бакет-резерв, CRM, уведомление «Новая заявка {code}» без ПДн (`vip` — персональному менеджеру, `partner` — отделу партнёров).

---

## §80.7 Запись на показ

**Порядок** (D86 п. 3): H2 → чип → имя, телефон (или строка префилла) → согласия → [Записаться на показ] + подпись → `<details>` «Выбрать формат и время (необязательно)». Выбранное в `<details>` уходит в `viewing`; не открывали — формат по умолчанию. **Гейт `first-screen`** (D98 п. 4): кнопка диалога видна без прокрутки на 360×640 и 375×553 (с чипом лота). Двухшаговой записи нет.

**Форматы:** `office` — `office-main`; `site` — павильон ТЗ и ОЯ, у СГ и СЛ — квартира в готовом доме; `showroom` — `office-vl` (`showroom: true`), только ЖК с залом (D9); `online` — видео (`app`). ЖК контекста `sale`/`built` → умолчание `site` (варианты «В ЖК · Офис продаж · Онлайн»); `presale` → `showroom` («Демонстрационный зал · Онлайн»), тексты `showroom` (§80.4), подпись D9 с `data-before`/`data-after` (D83), брони нет; без контекста → `office`, все четыре, радио `zhk` фильтруется через `:has()` (`site` — `sale`/`built`, `showroom` — с залом, прочие — все + «Пока не решил»).

**День и время без CLS:** SSR — «Пн … Вс» (радио, ничего не выбрано) и «10–13 · 13–16 · 16–19 · 19–21» (из `company.hours`), подпись «День и время — необязательно. Время московское». `slotDate(weekday, slot, now, hours)`: ближайшая дата с этим днём недели от сегодня по МСК; сегодня и до конца интервала < 60 мин (без интервала — после 20:00) → +7 дней; дата из `hours.off` → ещё +7, до 4 раз. Итог — в `viewing.date` и в успех.

**Трансфер** — виден при `vip` или `kmFromMkad > 40`, не отмечен; подпись VIP «Покажет персональный менеджер в удобное вам время. Можем привезти и отвезти».

**Чипы:** лот — «Кв. {num}, корп. {k} · {nom} · {S} · {price}» (D90) + Dz; планировка — «Планировка {nom}, {S}»; избранное, сравнение, квиз — «{N} квартир из …»; `label` — как есть. ✕ убирает лот и планировку (кроме брони).

**P1:** `slots.json`, «Уточнить время» (upsert по `code`), напоминания ботом MAX (09 §4.4).

---

## §80.8 Бронь и «Сообщить, если освободится»

Только лот `free` в `sale`/`built` (D9; `[presale]`, `[concept]`); кнопка и подпись — D35. Диалог: H2 → чип с ценой и «Цены на {asOf}» → Dz → имя, телефон → «+ машино-место» / «+ кладовая» (при `free > 0`, D25) → согласия → [Запросить бронь] → подпись + [Условия брони]. Payload: `form:'lot', intent:'book', lotId, lotPrice, lotStatus:'free', lotStatusChecked:false, addons`. Лот `reserved` — плашка (lot), вместо брони `notify` только с телефоном (D86 п. 2 [юрист]), показ остаётся. Правила брони — `/kak-kupit/bronirovanie/` (70 §70.13), сайт их не проверяет. **P1 (D19):** перед отправкой — `status.json` (`no-store`, 2 с); занято → «По данным на {asOf} квартира забронирована» + `notify` + 3 похожих (`booking_unavailable`); сбой → `lotStatusChecked:false`.

---

## §80.9 Телефон, мессенджеры, «Написать»

**Телефон** `<a href="tel:+74950000000">`. При `(hover: hover) and (pointer: fine)` клик копирует номер, текст на 2 с — «Номер скопирован» (ширина в `ch`), `role="status"`, `click_phone {action:'copy'}`; на тач — `tel:`, `{action:'tel'}`.

**Мессенджеры** — `company.channels` (§7.3 А3): `max {enabled, url, bot?}`, `vk {enabled, url}`, `telegram {url, chat: false}`, `whatsapp {enabled: false}`.
- **`site.demo`:** все `url` = `/o-proekte/#messendzhery`, ссылка в той же вкладке, текст раздела — 70 §70.14.3 (D84); кода и диалога-заглушки нет.
- **Прод:** `data-msg="max·vk"`, `target="_blank" rel="noopener"`; по клику `frame.ts` дописывает MAX `?start={code}` (≤ 128), ВК `?ref={code}` [проверить, 09 §1.3]; код — `msg:code` или код заявки на успехе. `messenger_code {channel, place}` — на клик `[data-msg]`.
- Telegram — только «Новости в Telegram» в футере (`tg_news`); WhatsApp выключен.
- **«Поделиться»:** `navigator.share({url})`, иначе «Скопировать ссылку», `t.me/share/url`, `vk.com/share.php`; `max.ru/:share` — только в проде.
- **`[demo-links]`** (qa-gates): при `site.demo` в `dist`, включая `_astro/*.js`, нет `max.ru/`, `vk.me/`, `t.me/`, кроме двух ссылок шаринга.

**«Написать»** — `<dialog id="napisat" closedby="any">` (§7.3 Г): < 37.5em — `<Sheet>` без ручки (`sheet-drag` — P1), ≥ 37.5em — панель 400 справа снизу; в DOM каждой страницы, ≤ 30 узлов. H2 «Написать или позвонить», строки 56: [Позвонить {phone}] → [Написать в MAX] → [Написать во ВКонтакте] → [Написать на почту] `mailto:{company.email.sales}` (`click_messenger {channel:'email'}`) → [Перезвоните мне] (`commandfor="lead" value="callback" data-place="napisat"`) → «Ежедневно {hours.from}–{hours.to} по Москве» + строка «Сейчас на связи» / «Сейчас не на связи — позвоним {day} после 10:00». Открывают бар, `#menu`, шапка, футер. 20 §20.2.1, §20.2.7 ссылаются сюда.

---

## §80.10 Квиз «Подбор квартиры»

### 80.10.1 Где и как

`<dialog id="quiz" closedby="closerequest">` (< 64em — `100dvh`, десктоп — 720), шаги — клоны `<template id="tpl-quiz-step">` из `quiz.config.ts` в `<quiz-flow data-load="intent">`; **только T01, T15, T16** (§7.3 Ж), прочие — `/kvartiry/#podbor`. Открывают `[data-quiz]` (T01: бар, Secondary, B17; `QuizCard`; `#menu`) и `#podbor` при заходе; `pushState(…, '#podbor')`, «Назад» закрывает. `QuizCard` даёт `{zhk}`, если фильтр выбрал один ЖК. UX — порт «Сажени»: вопрос на экран, «Шаг N из M» + `<progress>`, фокус на заголовок, автопереход 250 мс только от указателя (3.2.2). Тексты — без числа вопросов (DU-38), финал — 70. **Без JSON** (D91 п. 3): «Подбираем…» (скелетон), таймаут 8 с или ошибка → «Не получилось подобрать» + [Открыть каталог], ответы сохранены.

### 80.10.2 Шаги

| № | `id` | Вопрос | Варианты `value` — подпись |
|---|---|---|---|
| 1 | `who` | Для кого квартира? | `family` Для семьи с детьми · `couple` Для себя или пары · `parents` Для родителей · `invest` Для вложения средств |
| 2 | `bed` | Сколько нужно спален? | `1` · `2` · `3` · `4` 4 и больше · `premium` Пентхаус, дом на крыше или таунхаус · `any` Пока не знаю; «Кухня-гостиная — не спальня»; по `bedrooms` (D21) |
| 3 | `pay` | Как планируете покупать? | `mortgage` Ипотека · `family` Семейная ипотека · `installment` Рассрочка · `cash` Без кредита · `tradein` Обмен своей квартиры · `unknown` Ещё не решили; при `premium` — `cash`, `tradein`, `manager` Обсудим с менеджером |
| 3а | `family` | при `pay=family` | `kids` 1–5 и больше; `under7` «Есть ребёнок младше 7 лет или ребёнок с инвалидностью?» Да · Нет |
| 4 | `budget` | Какой у вас бюджет? | корзины ниже; «Цена квартиры целиком. Платёж посчитаем на странице квартиры» |
| 5 | `ready` | Когда планируете въезжать? | `built` Дом уже сдан · `{yyyy}` Сдача в {yyyy} году · `any` Не важно |
| 6 | `want` | Что важно? До трёх | `view` Вид на лес или воду · `terrace` Терраса или сад · `high` Высокий этаж · `master` Мастер-спальня · `finish` С отделкой · `parking` Машино-место в ЖК · `school` Школа рядом |

**`under7`** (D52) — только в памяти для `quizProgram()`, в `quiz.v1`, заявку и Метрику не пишется; `Нет` → «Семейная ипотека не подойдёт: нужен ребёнок младше 7 лет или ребёнок с инвалидностью. Посчитаем по рыночной программе». Шага «Платёж» нет (P1) — нет `[data-ad]`. `quiz_start {place}` — на первый ответ, `param('quiz_step', {n, id})` — на шаг.

**Корзины** (`quizBuckets()`): P20–P80 цен свободных лотов (nearest-rank; ≤ 30 млн — до 1 млн, выше — до 5); границы = `unique(sort(квантили ∪ {50, 80, 120} млн))` без границ < 1,15 × предыдущей и > максимума; VIP — нижняя граница ≥ `vipThreshold`. Тест: 5–9 корзин, в не-VIP ≥ 3 лотов.

**`quiz.v1`** (local, 30 дней): `{v:1, ts, step, answers:{who, bed, pay, kids?, budget:[min, max|null], ready, want[]}, prog?, done}`; `prog` — итог `quizProgram()` для калькулятора; `done` → результат + [Начать заново], иначе «Продолжить с шага {N}». В заявку `quiz` — `"who:family"`, `"budget:15-19"`… без `under7`. `quizProgram`: `family` + `under7 = Да` → `{prog:'family', children}`; `family` + `Нет` или `mortgage` → `{prog:'market'}`; иначе `null`.

### 80.10.3 Подбор — `match()` (`lib/match.ts`, D103)

Строки — `catalog.<hash>.json` через `decode()`; отбор — `filter()` (`lib/catalog/filter.ts`, D70); `kindOf()`: префикс слага `penthaus`, `dom-na-kryshe`, `taunhaus`, `siti-villa` или `penthouse` → премиальный. **Отбор:** `st = free`; `price ≤ 1,1 × max` (верхняя корзина — без предела); `bed` 1–3 → ±1, `4` → `≥ 3`, `premium` → премиальные; `ready` `built` → ЖК `built`, `{yyyy}` → ввод ≤ IV кв. + 2 квартала.

**Оценка** `score = 0,35·B + 0,25·R + 0,15·D + 0,15·F + 0,10·Z` (09 §5.3): `B` = 1 в `[min; max]`, `1 − (price − max)/(0,1·max)` до `1,1·max`, 0,6 ниже `min`; `R` = 1 совпало, 0,4 при ±1, `any` — 1 (при `who=family` — только `bed ≥ 2`); `D` = 1 не позже года, 0,5 до +2 кварталов; `F` = совпавшие / выбранные (`view` — вода, лес; `terrace` — терраса, сад; `high` — этаж ≥ ⌈⅔ × `b.fl`⌉; `master`; `finish` — `final`/`design`; `parking`, `school` ≤ 1 500 м — `data-zhk`); `Z` = 1 для ЖК контекста, иначе 0,5.

**VIP** (D52): `bed = premium`, VIP-корзина или ЖК контекста класса `premium`. **Порядок:** `score` ↓, цена ↑, `id` (`invest` — вторым ключом ₽/м² ↑); ≤ 2 лота на планировку; не VIP — если 6 из одного ЖК, лот другого ЖК со `score ≥ 0,6` заменяет шестой. **Ослабление** при < 3: бюджет ×1,1 → срок +2 кв. → спальни ±2 → без `want`; над списком — «Точных совпадений нет — показываем близкие» + чипы.

### 80.10.4 Результат

- H2 «Подобрали {n} квартир из {N}», ответы, [Изменить]; 6 карточек рендером catalog (≤ 3 бейджей совпадений, без платежей); Dz ЖК результата и `<Disclaimer kind="price">`.
- **Не VIP:** [Прислать подборку] → форма `quiz` (шаблон в `<Quiz>`); [Записаться на показ этих квартир] ◇ `{quizLots}`; «Сохранить в избранное»; «Отправить близким» (`/izbrannoe/?ids=…`); [Ещё {N − 6} в каталоге] (`lib/query.ts` по клику).
- **VIP:** [Приватный показ с персональным менеджером] → `viewing` `segment:'vip'`; [Прислать подборку]; блок «Скоро: «{vl.name}», старт продаж {vl.salesStart}» (D83) + [Записаться в демонстрационный зал] ◇ `{zhk:'vl', format:'showroom'}` (клон B14) + «Сообщить о старте продаж» → `/zhk/vysokiy-lug/#zayavka` + Dz vl-1.
- Ипотечный `pay` → «Платёж по выбранной программе посчитаем на странице квартиры»; `invest` → «На странице квартиры — характеристики и документы» (D52); 0 лотов → «Подходящих квартир сейчас нет» + [Перезвоните мне].
- Цели: `quiz_result_view {count, vip, relaxed}`, затем `lead_quiz` или `lead_viewing {vip, from:'quiz'}`.

---

## §80.11 «Подходит ли семейная»

Виджет без формы на `/kak-kupit/semeynaya-ipoteka/` (D52): код — `<family-check>` (buy), поведение — здесь, **тексты результатов — 70 §70.4.7**; вне `[data-ad]`, без чисел кредита. **4 вопроса:** 1) ребёнок младше 7 лет или с инвалидностью? Да · Нет; 2) сколько детей? 1–5+; 3) есть действующая льготная ипотека? Нет · Да; 4) оба супруга готовы стать созаёмщиками? Да · Нет · Не состою в браке. **`not_fit`** (1 = Нет, 3 = Да или 4 = Нет) — [Рассчитать по рыночной программе] → `#prog=market`, [Подобрать программу] → `#zayavka` `{purchase:'family'}`, «Другие способы покупки» → `/kak-kupit/`. **`fit`** — [Рассчитать платёж] → `#prog=family&children={N}` (без `down`). `param('family_check', {result})` — только `fit`/`not_fit` (D87).

---

## §80.12 Персонализация без бэкенда

Всё — через `lib/storage.ts` в `try/catch`; запись не удалась → `<html data-store="0">`, счётчики ♡ ⇄ скрыты, состояние в памяти.

| Ключ | Где | Формат | Предел | Пишет → читает |
|---|---|---|---|---|
| `fav.v1` | local | `{v:1, items:[{id, t, p, l}]}`; `p` — цена при добавлении, `l` — «Кв. 118, корп. 4 · Тихий затон» | 50 | ♡, квиз → шапка, T29 |
| `cmp.v1` | local | `{v:1, items:[{id, t}]}` | 4 | ⇄ → `/sravnenie/` |
| `quiz.v1` | local | §80.10.2, без `under7` | 30 дней | квиз → квиз, калькуляторы |
| `attr.v1` | local | §80.13 | 90 дней | `captureAttr` → заявка |
| `form:contact` · `form:draft` · `msg:code` | session | `{name?, phone?}` · `{[form]: {…}}` · код | вкладка | `lead-form` → `frame.ts`; `msg:code` — только в проде |
| `consent.v1` | local | ядро | 12 мес. | cookie (core) → `metrika.ts` |

P1 — `recent.v1`, `ids.v1`. **Реестр** (70 §70.10.6): `STORAGE: {key, area, purpose, ttl, necessary}[]` — источник cookie-документа; `attr.v1` — `necessary: false` (D87); ключи других зон вносят их владельцы; `[storage-registry]` — каждый `setItem` в `dist` есть в реестре.

```ts
lsGet<T>(key, fallback: T): T;  lsSet(key, v);  ssGet<T>(key): T | null;  ssSet(key, v);  ssDel(key);
interface StoredList<T extends { id: string }> { all(): T[]; has(id): boolean; count(): number;
  add(item: T): 'added' | 'exists' | 'full'; remove(id): void; toggle(item: T): boolean; clear(): void }
export const fav: StoredList<FavItem>, cmp: StoredList<CmpItem>;  readQuiz(): QuizState | null;
onStore(key, cb): () => void;   // 'store:change' своей вкладки + 'storage' других
```

Новые — первыми; битый JSON или чужая `v` → пусто; запись шлёт `store:change`. Вид ♡ ⇄ — catalog.

---

## §80.13 Атрибуция — `lib/attr.ts`

Заменяет `utm.ts` (D103), почему — 09 §7.2. **MVP — first и last** (D87). **Читаем** (`captureAttr()`, ≤ 100 символов): `utm_*` → `src`, `med`, `cmp`, `cnt`, `trm`; `erid`; внешний `referrer` → `ref` (хост); `landing`; ключи ⊂ `AD_KEYS`; `yclid` → `yandex/cpc` без значения; `gclid`, `rb_clickid` не читаем. **Канал:** `utm_*`; поисковики (`yandex.*`, `ya.ru`, `google.*`, `bing.com`, `go.mail.ru`) → `organic`; `vk.com`, `ok.ru`, `dzen.ru`, `t.me`, `max.ru` → `social`; иной хост → `referral`; иначе `(direct)`. **`attr.v1`** = `{v:1, first, last?}` (сразу; сведения о кампании [юрист]): `first` — раз за TTL, `last` — последний не прямой, TTL 90 дней от `(last ?? first).ts`; `attrForLead()` — **только с заявкой**; тексты Политики п. 8, согласия и cookie-документа — 70. Hero по UTM не подменяем. **P1:** `touches`, `daysToLead`, `ids.v1` (`yclid`, `rb`, `ymClientId`), `promoteIds()`, `idsForLead()`.

---

## §80.14 Метрика и цели

**`lib/metrika.ts`** — порт «Сажени», при `PUBLIC_YM_ID`; профили — D42 (`demo` пусто, `audit-ym` — `test` без `tag.js`, `prod`). `loadMetrika()` зовёт `consent.ts` после «Принять»; `ym(ID,'init',{clickmap, trackLinks, accurateTrackBounce, webvisor:false})` первым; `tag.js` — по первому вводу или через 3 с в idle (при `prerendering` — после `prerenderingchange`). До согласия `goal`, `param` — no-op; отзыв — удалить `_ym*`, перезагрузить.

```ts
loadMetrika(); goal(name: GoalName, params?); param(name: ParamName, value)
// src/data/goals.ts
GOALS: Record<GoalName, { p?: number }>        // P(ДДУ) 09 §8.2 [О] — для P1 goalValue, в MVP не шлём
leadGoal(form, intent?) = form === 'lot' ? (intent === 'book' ? 'lead_booking' : 'lead_lot') : `lead_${form}`
```

Порог VIP — только `company.sales.vipThreshold`. ПДн, числа детей и семейного положения в параметрах нет. `goalValue`, `order_price`, e-commerce — P1 (D58).

**20 целей MVP** (все шлёт convert, `video_play` — complex):

| Цель | Когда | Параметры | P(ДДУ) |
|---|---|---|---|
| `lead_booking` · `lead_lot` | успех `lot` book · notify | `zk, lot` | 22 % · 4 % |
| `lead_viewing` | успех `viewing` | `format, zk, lot, vip, from` | 11 % |
| `lead_remote` · `lead_partner` | успех | `zk, country` · `zk` | 8 % · 3,3 % |
| `lead_callback` · `lead_mortgage` · `lead_tradein` | успех | `place, purchase, topic` · `program` · `rooms` | 2,8 % |
| `lead_commercial` · `messenger_code` | успех · клик `[data-msg]` | `zk, unit` · `channel, place` | 2,2 % |
| `lead_quiz` | успех `quiz` | `count, vip` | 1,7 % |
| `lead_waitlist` · `lead_parking` · `lead_subscribe` | успех | `zk` · `zk, kind` · `place` | 0,6 · 0,6 · 0,2 % |
| `click_phone` · `click_messenger` · `form_start` | `tel:` · почта, Telegram · первый ввод | `place, action` · `channel, place` · `form, place` | — |
| `quiz_start` · `quiz_result_view` · `video_play` | первый ответ · результат · ▶ V1 | `place` · `count, vip, relaxed` · `id` | — |

Составные: «Лид (все)» `^(lead_.+|messenger_code)$`, «Горячий лид» `^lead_(viewing|booking|remote)$`; автоцели в Директ не берём (09 §8.1). **Параметры визита:** catalog и lot — `lot_view`, `fav_add`, `fav_remove`, `cmp_add`, `catalog_filter`, `view_switch`, `preset_change`, `empty_result`, `chess_cell_open`, `plan_zoom`; buy — `calc_change`, `calc_to_catalog`, `family_check`; convert — `quiz_step`, `form_error`, `form_abandon`.

---

## §80.15 Контракты с другими зонами

Сигнатуры — §7.3; заморозка — `contracts-v1`; недостающее — `// TODO(convert)`.

- **core:** `leadForms`/`leadContext` и рендер `LeadDialog`, `WriteSheet` в `Base`; `<html data-pd-ver data-ad-ver>`; L1 — ранний `command` → `openLead()`; frame импортирует `forms/frame.ts`; `consent.ts` → `loadMetrika()`; кнопки по §80.1; `site.css` ⊃ `styles/forms/**`.
- **data:** `company.ts` (§7.3 А3) — `phone`, `email.sales`, `hours`, `channels`, `partner`, `sales`, `salesOffices[].showroom`; `projects.yaml` — `class`, `kmFromMkad`, школа, паркинг, `salesStart`.
- **catalog:** `decode()`, `filter()`, рендер карточки, `QuizCard` (T15/T16), `data-ctx` на T29. **lot:** кнопки T07/T08 с `data-ctx`, `data-intent`; «Купить без визита» — ссылкой; «Цена: было → стало» только при `priceOld > price` (история — P1); `leadForms = [viewing, lot]`.
- **buy:** `data-ctx` калькулятора, `<family-check>` по §80.11; берёт `quizProgram()`, `readQuiz()`. **complex:** «Прислать планировки и цены» после B03, CTA зала, место `LeadFinal`, `goal('video_play')`.
- **content, 70:** согласия, Политика п. 8, cookie-документ, бронь, `#messendzhery` (D84), версии; 70 §70.14.6 принимает тексты §80.4–80.5; `lint-content` пропускает «MAX», «VK Звонки», «Телемост». **qa, qa-gates** — §80.17 по `lead:stub`. **60** — CSP, env, `site.demo`.

---

## §80.16 P1 и P2

**P1:** эндпоинт и CRM (amoCRM или Битрикс24 + Profitbase; заказ `id = code`, доход = P(ДДУ) × цена, статусы ≤ 111 дней → `crm_qualified`, `crm_visit`, `PAID`; 09 §8.4); «Уточнить время», `heard_from`, `422` с полями; `ids`, мультитач, `goalValue`, e-commerce (09 §8.3); Директ, фазы A/B/C; `status.json`, «Осталось N» (D19, D54); «Сообщить, если появится» с `consent_ad`; `selection`, `event`, `price_request`; шаг «Платёж», «Мой бюджет», IT-ипотека (D50–D52); «Недавние», «В календарь», «Маршрут», `slots.json`, бот MAX, `FloatWrite`, `sheet-drag`; RUM, A/B, контрольная сумма ИНН.

**P2:** коллтрекинг (`calltrack.ts` < 0,5 КБ после согласия, базовый номер в HTML и JSON-LD не меняется); `campaign-feed`, ремаркетинг (09 §9); «Мои заявки», «Что изменилось», «Госключ» [юрист]. KPI — 09 §10.

---

## §80.17 Тесты

**Vitest:** `lead` — 12 форм, без обязательного поля и без `consent.ad` в `subscribe`/`waitlist` — отказ, `showroom` только `vl`, `pdDoc`/`adDoc` = frontmatter · `buildPayload()` проходит zod, VIP по цене и классу, нет `ids`, `under7` · `code` — 10 000 по регэкспу · `hours` — 09:59, 10:00, 20:59, 21:00, вс → пн, `off`, `slotDate` · `mask` — `8…`/`7…`/`+7…`, вставка, КЗ, 8–15 цифр · `attr` — 10 каналов, `first` не перезаписан, TTL, ⊂ `AD_KEYS` · `match` — корзины, 30 фикстур (≤ 2 на планировку, ≥ 2 ЖК, VIP, ослабление, `quizProgram`) · `storage` — пределы, битый JSON, ⊂ `STORAGE` · `goals` — `leadGoal` × 12.

**Гейты:** `[goals]`; `[forms-consent]` (D86, = 70 §70.10.3: `consent_pd` `required`, оба без `checked`, `consent_ad` `required` только в `subscribe`/`waitlist`, `clientConsent` у `partner`, ссылки вне `<label>`); `[forms-no-pii-url]`; `[demo-links]`; `[storage-registry]`; `[legal-zhk]`, `lint-ads`, `[param-href]` по квизу, диалогам, `WriteSheet`; `budget.mjs` (§80.2); `first-screen` диалога `viewing` (360×640, 375×553).

**E2E** (`stub`, §6.7): 1) лот → показ (имя, телефон, согласие) → успех; с `<details>` («Онлайн», MAX, «Сб», «13–16») → дата субботы в `lead:stub`; 0 запросов. 2) T03 `vl` → `format:'showroom'`, брони нет; `waitlist` без рекламного согласия — ошибка. 3) Бронь «+ кладовая» → демо-текст; `reserved` — `notify`. 4) Пустой `viewing` → сводка, фокус «Имя», axe 0; префилл строкой, согласие не отмечено; черновик переживает Esc; фон не закрывает. 5) «Написать»: порядок строк; в демо MAX → `/o-proekte/#messendzhery`, нет «Продолжить в MAX». 6) Квиз с клавиатуры → ≥ 3 карточек с Dz → подборка; VIP — блок ВЛ; нет `under7`; `route.abort` → «Не получилось подобрать». 7) `partner` без согласия клиента, ИНН из 11 цифр; без JS — `<noscript>`, `#lead` с `callback`. 8) Ранний клик (CPU ×4) → `viewing` ≤ 1 с. 9) `consent.spec.ts` = 70 §70.11 (`audit-ym`): до выбора и после отказа нет `window.ym`, `_ym*`; после «Принять» `ym.a[0]` = init (`webvisor:false`), после заявки — `reachGoal lead_viewing` без `order_price`; запросов к `mc.yandex.*` — 0. 10) Даты +20 дней (D83) на T03 `vl`, T07 `presale` — `data-after`. 11) Клавиатура «каталог → шахматка → лот → показ»; CLS = 0.

---

## §80.18 Критерии готовности модуля

- [ ] 12 форм открываются из §80.1; без JS — фолбэк; `stub` — 0 запросов; `endpoint` проверен мок-сервером (200, 422, 500, таймаут).
- [ ] Показ — имя, телефон, кнопка, `<details>`, `first-screen`; ВЛ — зал без брони; в демо нет ссылок на мессенджеры; `under7` не хранится.
- [ ] Тесты, гейты, e2e §80.17 зелёные; axe 0 (форма с ошибкой, бронь, «Написать», квиз 1, 4, результат, ошибка JSON).
- [ ] LH 100 (D98): `/kontakty/`, `/zapis-na-prosmotr/`, `/partneram/`, `/spasibo/`; бюджеты §80.2; `astro check` 0; `zone-guard` чист; `TODO(convert)` нет.

---

## §80.19 Вопросы к ядру

10 вопросов v1.0 закрыты (§1.1): D53, D86 п. 4, D59, D86 п. 1, D103, D73, D52 (два), D91 п. 5, D9. **Новых нет.** Решения уровня модуля: правило ◇ / `#zayavka` / →, клон inline-формы, бар `/partneram/`, `LeadContext.topic` и `format`.

---

## §80.20 Журнал ревью

✅ принято · ◐ частично · ❌ отклонено; ревью — `docs/reviews/spec-review-*.md`.

| № | Находка | P | | Решение · где |
|---|---|---|---|---|
| 1 | ВЛ: нет записи в демонстрационный зал (business) | P1 | ✅ | D9: `showroom`, ЖК с залом, CTA зала — §80.1, §80.7 |
| 2 | Показ: 8 полей, кнопка внизу (business) | P1 | ◐ | Порядок, `<details>`, `first-screen`, двухшаговая снята (D86 п. 3). «Уточнить время» — P1: в `stub` слать некуда, в проде нужен upsert по `code` |
| 3 | `waitlist` у распроданной планировки (business) | P1 | ❌ | Отклонено ядром (D86 п. 2, §1.2 Б): звонок о товаре без согласия на рекламу — ч. 1 ст. 18 38-ФЗ; MVP — `callback {plan}` |
| 4 | Мессенджеры в демо (business) | P1 | ◐ | Доменов нет ✅; диалог отклонён ядром (D84) — ссылка на `#messendzhery`, 0 JS — §80.9 |
| 5 | VIP только по цене (business) | P2 | ✅ | + класс `premium` (D52, D87) — §80.4 |
| 6 | «Прислать планировки и цены» (business) | P2 | ✅ | `callback` + `topic:'prices'`; «в MAX» не в кнопке: канал выбирает менеджер — §80.4 |
| 7–9 | DU-21 «Написать», DU-41 история цены, DU-42 фон | P1–P2 | ✅ | §7.3 Г (без FAB — P1); `invest` и ссылка «без визита» (D52, D90); `closerequest` + `form:draft` (D86 п. 5) — §80.9, §80.10.4, §80.3 |
| 10 | Ранний клик (tech P2-28) | P2 | ✅ | L1 → `openLead()` (D46) — §80.2.2 |
| 11–12 | Согласие на рекламу; UTM и ID с телефоном (legal P1-4, P1-7) | P1 | ✅ | `pdDoc`/`adDoc` (D59); first/last, без `ids`, `gclid`, `kids`; `family_check` fit/not_fit (D87) — §80.6.2, §80.13–80.14 |
| 13 | Заглушки на реальные домены (legal P1-8) | P1 | ✅ | D34, D84; код и шаринг MAX — только прод — §80.9 |
| 14–15 | `FamilyCheck`; `under7`, `invest` (legal P1-22, P2-15) | P1–P2 | ✅ | 4 вопроса, тексты 70; `under7` — в памяти, в `quiz.v1` — `prog` (D52) — §80.10–80.11 |
| — | DU-38, DU-48, DU-31; legal P1-21; tech P0-4, P1-8 | — | ✅ | `QuizCard` T15/T16; префилл строкой; ошибка JSON; `consent.spec` = 70; `tpl-quiz-step`; `frame.ts` ≤ 0,8 вместо `boot.ts` 1,5 |

**К ядру 1.1:** канон §7.3 (пути convert, `submitLead()`, квиз T01/T15/T16, `closedby`, B14 `LeadFinal`); D74 — e-commerce, `goalValue`, `heard_from`, IT в P1; D42, D83, D86, D90, D96, D97, D21; бар и hero — только §1.2. Своё упрощение — клон inline-формы вместо шаблона.
