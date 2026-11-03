# 80 · Конверсия и аналитика

> **Модуль SPEC v1.0, 01.11.2026.** Зона **convert** (порт 4407, ядро §7.2). Детализирует D19, D34–D36, D42, D50–D53, D57–D59, D70, §3.17–3.18, §5, §6.5. «Почему» — 09, 03 §3.1, §9, §10.1, §12; 08 §3–4; 08b §2.9, §7.
> **MVP** — эта итерация (всё без пометки); **P1** — следующая, контракт закладываем сейчас; **P2** — позже. Вопросы к ядру — §80.19.

---

## §80.0 Рамки

**Граница.** Здесь — кнопки конверсии, формы, квиз, хранилища, атрибуция, цели. Не здесь: блоки и 1Э — 20-pages; вид — 30-design; `<Dialog>`, `<Sheet>`, бар, шапка, cookie, `consent.ts` — core; согласия и `<Disclaimer>` — 70-legal; калькуляторы — 10-data и buy; ♡ ⇄ — catalog; CSP и env — 60-tech; `AD_KEYS` — 50-seo.

**Файлы зоны:**

```
src/data/goals.ts   src/lib/{lead,attr,metrika,match,mask,code,hours,storage}.ts   (mask, code, hours, storage — порт scripts/form/* «Сажени»)
src/components/forms/{LeadForm,LeadDialog,WriteSheet}.astro, forms.config.ts, fields/*.astro, client/{boot,enhance,validate,payload,send,success}.ts
src/components/quiz/{Quiz,QuizStep,QuizResult}.astro, quiz.config.ts, client/quiz.ts
src/pages/{kontakty,zapis-na-prosmotr,partneram,spasibo}/index.astro   src/styles/forms/{forms,quiz}.css
```

**Принципы.**
1. Главная конверсия — **запись на показ** (`lead_viewing`), primary лота, ЖК, планировки. Одна форма — одно намерение; контекст уходит в заявку сам.
2. Минимум полей (08 §3.2): звонок — телефон; показ, бронь, ипотека, обмен, «без визита» — имя и телефон; новости — e-mail.
3. ₽/мес, ставок, «%», взноса, срока кредита в формах, квизе и успехе нет (D12); к платежу — «Рассчитать платёж» → `#raschet`.
4. Сроков ответа не обещаем (D36), часы — `company.hours`. Квиз без телефона до результата (D52). Сайт бронь не подтверждает (D35).
5. Демо — `stub`, ни байта заявки в сеть. Метрика — при `PUBLIC_YM_ID` и после «Принять» (D42). Виджетов звонка, поп-апов, таймеров, «N смотрят» нет (09 §9).

---

## §80.1 Точки конверсии

**Каналы без формы:** телефон `tel:+74950000000` (поповер ☎, бар, «Написать», лот, `/kontakty/`, футер, ошибка формы) — `click_phone`; MAX и ВК — диплинк с кодом (§80.9) — `messenger_code`; почта («Написать») и канал новостей Telegram (только футер, D34) — `click_messenger`.

**Карта по шаблонам.** ◇ — диалог `LeadDialog`; → — ссылка; inline — форма в потоке, `id="zayavka"`; «Показ» — кнопка «Записаться на показ». Раскладку и 1Э задаёт 20-pages.

| T | Primary 1Э | Внутри · финал | Бар < 64em |
|---|---|---|---|
| T01 | [Выбрать квартиру] → `/kvartiry/` + «Подобрать за 6 вопросов» (квиз) | «Офис и запись»: Показ ◇ | **[Подобрать квартиру]** — квиз (D53) |
| T03 `sale`/`built` | [Выбрать квартиру] → `kvartiry/` | «Офис и запись»: Показ ◇ (`zhk`) | **Показ ◇** (D53) |
| T03 `presale` | [Встать в лист ожидания] ◇ | блок vl-2 — `subscribe` без имени ЖК (D10) | [В лист ожидания] ◇ |
| T04, T05, T05t, T15, T16, T09 | — | 9-я карточка — квиз; пусто — квиз + [Перезвоните мне] ◇ с чипом фильтра; T09 — превью → лот | [Фильтры] · ♡ · ☎ · Написать |
| T06, T10, T12, T13 | — | финал Показ ◇ (`zhk`) | Показ ◇ |
| T07 `sale` · `presale` | Показ ◇ (`plan`) · [Встать в лист ожидания] ◇ | таблица лотов | как 1Э |
| T08, T08t | Показ ◇ + [Запросить бронь] ◇ (`reserved` — [Сообщить, если освободится] ◇) | «Рассчитать платёж» → `#raschet`; «Купить без визита» ◇ `remote`; ♡ ⇄; «Поделиться» | цена · ☎ · Показ ◇ |
| T02, T11, T14, T17, T24, T27 прочие | — | финал [Перезвоните мне] ◇ (T02 — Показ →; T11 — ещё «Новости стройки в MAX»; `/faq/` — «Не нашли ответ?») | Показ → |
| T18 `ipoteka`, `semeynaya-ipoteka` | калькулятор (buy) | под расчётом [Подобрать программу] ◇ `mortgage` (ctx `calc`); §80.11; финал `mortgage` inline | [Подобрать программу] → `#zayavka` |
| T18 прочие | — | `rassrochka`, `eskrou` — `callback` inline с чипом; `trade-in` — `tradein`; `distancionno` — `remote`; `bronirovanie` — [Выбрать квартиру] → | `trade-in` [Оценить квартиру], `distancionno` [Обсудить покупку] → `#zayavka`; иначе Показ → |
| T19, T21 · T20 | — · [Выбрать квартиру] (фильтр акции — `data-carry`) | `subscribe` inline (T19 без акций — главным блоком) · [Перезвоните мне] ◇, чип — акция | Показ → |
| T22, T23 | — | Показ → + «Подобрать квартиру» → `/#podbor` | Показ → |
| T25 · T26 | — | в строке [Обсудить] ◇ `commercial` + финал `commercial` inline · `parking` inline | Показ → |
| T27 `kontakty` · `zapis-na-prosmotr` | телефон крупно · `viewing` inline | адреса, часы, мессенджеры, `callback` inline · — | Показ → · нет |
| T27 `partneram` | [Зафиксировать клиента] → `#zayavka` | условия D57 из данных; `partner` inline | [Зафиксировать клиента] |
| T29 `izbrannoe` · `sravnenie` | — | [Записаться на показ этих квартир] ◇ (`favorites` · `compare`); «Отправить близким» | Показ ◇ |
| T28, T29 404 · `spasibo` | 404: [Выбрать квартиру] + ☎ | — | Показ → · нет |

**Шапка ≥ 64em:** «Записаться на показ» — ссылка на `/zapis-na-prosmotr/` (на T03, T07, T08, T08t — ◇); поповер ☎ (core) — номер, часы, [Перезвоните мне] ◇, «Написать в MAX». «Написать» бара и десктопа открывает `<Sheet id="napisat">`.

---

## §80.2 Архитектура форм

### 80.2.1 Компоненты

```ts
// LeadForm.astro
interface Props { form: FormId; place: Place; mode?: 'inline' | 'template'; context?: LeadContext;
  heading?: string | false; headingTag?: 'h2' | 'h3'; id?: string }       // inline на странице — 'zayavka'
type LeadContext = { zhk?: ZhkId; korpus?: string; lotId?: string; lotPrice?: number; lotStatus?: 'free' | 'reserved';
  plan?: string; unit?: string; label?: string /* текст чипа */; favorites?: string[]; compare?: string[];
  quizLots?: string[]; quiz?: string[]; purchase?: Purchase; calc?: Calc; vip?: boolean;
  addons?: { parking: boolean; storage: boolean } };
```

- Разметка: `<form method="post" novalidate data-form data-place>` → H2 → `ContextChip` → поля → согласия → `Honeypot` → `FormSubmit` (кнопка, подпись, строка Политики, демо-строка) → `FormStatus` (`role="alert"`). Атрибуты `<form>` — `formAttrs()` «Сажени». Есть лот или цена → в форме `<Disclaimer kind="zhk">` очереди (`[legal-zhk]`).
- `forms.config.ts` — 12 записей `{id, title, fields, required, submit, note?, segment, adRequired?, success}`; тексты — через `tp()`, числа легенды — токенами `company.ts`/`projects.yaml`.
- `LeadDialog.astro` — один `<dialog id="lead" closedby="any">` (`<Dialog>` ядра) + `<template id="tpl-lead-{form}">` на форму. Рендерит Base (core) в конце `<body>`; `callback` есть всегда. По умолчанию в диалоге — фолбэк без JS: «Позвоните +7 (495) 000-00-00 · Написать в MAX».

Формы сверх `callback`: T01, T04, T05, T05t, T15, T16 — `viewing`, `waitlist` (VIP-блок квиза) + `<Quiz>`; T03 `sale`/`built`, T06, T07 `sale`, T10, T12, T13, T29 `izbrannoe`/`sravnenie` — `viewing`; T03, T07 `presale` — `waitlist`; T08, T08t — `viewing`, `lot`, `remote`; T18 `ipoteka`, `semeynaya-ipoteka` — `mortgage`; T25 — `commercial`. Шаблон формы ≤ 1,2 КБ br, `LeadDialog` на T08 ≤ 3 КБ br.

### 80.2.2 Протокол открытия

```html
<button type="button" commandfor="lead" command="show-modal" value="viewing" data-place="lot"
        data-ctx='{"lotId":"tz-k4-118"}'>Записаться на показ</button>
```

- `value` — `FormId`; `data-place` — `Place`; `data-ctx` — JSON `LeadContext`, сливается с SSR-контекстом (кнопка главнее). Другие зоны меняют `data-ctx` перед кликом, своих API не вызывают.
- `boot.ts` синхронно на `command` у `#lead`: клон шаблона, контекст в скрытые поля и чип, `aria-labelledby` на H2, закрыть `#napisat`, начать загрузку `enhance`. Фолбэк Invoker Commands ядра передаёт `event.source`.
- Закрытие после `form_start` без успеха → `param('form_abandon', {form})`. `#zayavka` → фокус на первое поле inline-формы.
- Квиз: `<button commandfor="quiz" command="show-modal" data-quiz>`; без `<Quiz>` на странице — ссылка `/#podbor`. Ссылок с `?` нет (`[param-href]`).

### 80.2.3 JS (brotli q11)

- `client/boot.ts` ≤ 1,5 КБ, в каркасе (D46), на каждой странице: `captureAttr()`, префилл, включение `button[data-nojs-off]`, `command` у `#lead`, делегирование `click` (`tel:`, `[data-msg]`, `[data-goal]`), прогрев `enhance` по `focusin`/`pointerdown`/`input`, перехват `submit`.
- `client/enhance.ts` + `validate`, `payload`, `send`, `success`, `lib/{mask,hours,code}` ≤ 6 КБ — по намерению; `lib/metrika.ts` ≤ 1 КБ — после согласия; `quiz.ts` + `lib/match.ts` ≤ 6 КБ + JSON ≤ 16 — по `pointerenter`/`focusin`/`pointerdown` на `[data-quiz]`.

Из `lib/lead.ts` клиент берёт только `import type`; `zod` в `dist/_astro/*.js` — ошибка `budget.mjs`.

### 80.2.4 Без JS

`stub`/`mailto`: `action="/spasibo/"`, кнопка `disabled data-nojs-off`, `<noscript>` «Форма работает с JavaScript. Позвоните +7 (495) 000-00-00 или напишите в MAX». `endpoint`: `action={PUBLIC_FORM_ENDPOINT}`, POST urlencoded, функция отвечает `303 → /spasibo/`. Диалоги показывают фолбэк; квиз — «Подбор работает с JavaScript» + [Открыть каталог].

---

## §80.3 Поля и валидация

**Общее.** Поле 52 px, шрифт 16 px, `<label>` сверху, подсказка — `aria-describedby`, чипы — `<fieldset><legend>`. Ошибка — на `blur` после изменения и на `submit`: сводка со ссылками, фокус на первое неверное, `aria-invalid`, текст под полем (только после ввода — в CLS не идёт). `autocomplete`, `inputmode`; у ПДн — `ym-disable-keys`. Диалог на < 64em — `100dvh`, кнопка липкая над клавиатурой (`interactive-widget=resizes-content`), бар скрыт.

**Поля** (куда идут в заявке — схема §80.6.2):
- `name` — `text` ≤ 60, `^[\p{L}][\p{L}\s'’.-]{1,59}$`; `email` — ≤ 120, `^[^\s@]+@[^\s@]+\.[^\s@]{2,}$`; `phone` — ниже.
- `zhk` — радио ЖК `sale`/`built` + «Пока не решил»; `format` — «Офис продаж» (умолч.) · «В ЖК» · «Онлайн», при онлайн `app` — MAX · Телемост · VK Звонки; `day`, `slot`, `transfer` — §80.7; `city` — «Из какого вы города» ≤ 60.
- `addons` — «+ машино-место», «+ кладовая» (только доступные); `parkingKind` — «Машино-место · Кладовая · Оба».
- `program` — «Рыночная · Семейная · IT · Пока не знаю», `kids` 1–5 — только при «Семейная» (`:has()`).
- `tradeRooms` «Студия · 1 · 2 · 3 · 4 и больше», `tradeCity` «Где она находится», `tradeArea` «Площадь, м²» 10–500.
- `agency` ≥ 2 символов (`organization`), `inn` `^\d{10}(\d{2})?$`, `clientName`/`clientPhone` — как `name`/`phone`, `clientConsent` — обязательный чекбокс «Клиент согласен на передачу его имени и телефона застройщику» [юрист].

**Телефон** — порт `mask.ts`: постепенно «+7 (999) 123-45-67», слушает `input`, не мешает вставке и автозаполнению, принимает `8…`, `7…`, `+7…`; первая цифра после +7: 3, 4, 8, 9 → `RU`, 6, 7 → `KZ`. «Номер другой страны» раскрывает `<select name="phoneCode">`: Беларусь +375, Армения +374, Киргизия +996, Узбекистан +998, ОАЭ +971, Турция +90, Великобритания +44, Кипр +357, Сербия +381, Грузия +995, Таиланд +66, Германия +49, «Другой код» (номер с `+`, `phoneCountry: 'ZZ'`); маска выключается, правило — 8–15 цифр с кодом, без libphonenumber. В `remote` список раскрыт сразу (01 §3.2, П6).

**Согласия и антиспам.**
- ПДн — `ConsentField` «Сажени»: неотмеченный чекбокс 24 × 24, цель 44, «Даю согласие на обработку персональных данных», «Текст согласия ↗» **вне** `<label>` → `/pravovaya-informaciya/soglasie-pd/` (новая вкладка, `.vh`-пометка). Обязателен везде.
- Реклама — второй неотмеченный «Согласен получать звонки, СМС и письма с предложениями» + «Текст согласия ↗» → `/pravovaya-informaciya/soglasie-reklama/`. Обязателен только в `subscribe` (08 §3.2).
- Под кнопкой — «Как мы обрабатываем данные — в Политике ↗» (`/pravovaya-informaciya/politika/`); в `stub` — «Это демо: заявка никуда не уйдёт».
- Версии: `consent.version` = `<html data-pd-ver>`, `consent.adVersion` = `<html data-ad-ver>` (ставит Base из frontmatter: `pd-r{version}-{updatedDate}`).
- Honeypot `website` в `aria-hidden` контейнере вне экрана, `tabindex="-1"`, `autocomplete="off"`; заполнен или `fillMs < 3000` → `suspect: true`, заявку не отбрасываем.

**Тексты ошибок:** телефон и согласие ПДн — 08b §7; ещё: «Проверьте номер: от 8 до 15 цифр вместе с кодом страны» · «Укажите имя — так к вам обратится менеджер» · «Имя — буквами, не короче двух символов» · «Укажите почту — на неё придут новости» · «Проверьте почту: нужны @ и домен» · «Без этого согласия мы не можем присылать новости» (`subscribe`) · «ИНН — 10 или 12 цифр» · «Подтвердите, что клиент согласен на передачу данных» · «Площадь — число от 10 до 500 м²» · сводка «Проверьте {N} {поле·поля·полей}: {ссылки}».

---

## §80.4 Двенадцать форм

Обязательные — **жирным**; везде ещё согласия и honeypot. Кнопки — только действие, без «Оставить заявку», «Отправить», «Подробнее» (08 §9.3).

| `form` | Заголовок | Поля | Кнопка | Подпись | Цель |
|---|---|---|---|---|---|
| `callback` | Перезвоним вам | **phone** | Жду звонка | Менеджер позвонит в рабочее время: ежедневно {hours} по Москве | `lead_callback` |
| `viewing` | Запись на показ (VIP — Приватный показ с персональным менеджером) | **format**, app, zhk, day, slot, transfer, **name**, **phone** | Записаться на показ | Онлайн-показ — по видео в MAX, Телемосте или VK Звонках | `lead_viewing` |
| `lot` book | Запросить бронь квартиры | чип, **name**, **phone**, addons | Запросить бронь | Бесплатно · 72 часа после звонка менеджера · [Условия брони] | `lead_booking` |
| `lot` notify | Сообщим, если квартира освободится | чип, **phone** | Сообщить мне | Позвоним или напишем, если бронь снимут | `lead_lot` |
| `quiz` | Пришлём подборку | **phone**, name | Прислать подборку | Менеджер пришлёт эти квартиры в MAX или СМС | `lead_quiz` |
| `mortgage` | Подберём ипотечную программу | program, kids, **name**, **phone** | Подобрать программу | Подберём программу и банк. Данные банку без отдельного согласия не передаём | `lead_mortgage` |
| `remote` | Покупка без визита | **name**, **phone**, city, app | Обсудить покупку | Покажем квартиру по видео, договор подпишете электронной подписью | `lead_remote` |
| `partner` | Фиксация клиента | **agency**, **inn**, **name**, **phone**, **clientName**, **clientPhone**, zhk, **clientConsent** | Зафиксировать клиента | Фиксация — {fixDays} дней, после показа — {fixAfterViewingDays} | `lead_partner` |
| `waitlist` | Лист ожидания «{zhk.name}» | **phone**, name | Встать в лист ожидания | Сообщим о старте продаж — {zhk.salesStart} | `lead_waitlist` |
| `subscribe` | Новости Окоёма | **email**, **реклама** | Подписаться | Старты продаж, ход строительства, акции. Отписаться — в любом письме | `lead_subscribe` |
| `tradein` | Обмен вашей квартиры | tradeRooms, tradeCity, tradeArea, **name**, **phone** | Оценить квартиру | Оценим вашу квартиру и предложим схему обмена | `lead_tradein` |
| `commercial` | Коммерческое помещение | чип, **phone**, name | Жду звонка | Расскажем о помещении и условиях покупки | `lead_commercial` |
| `parking` | Машино-места и кладовые | zhk (`sg`, `sl`, `tz`, `oy`), parkingKind, **phone** | Жду звонка | Расскажем, какие места и кладовые свободны | `lead_parking` |

- `segment`: `partner`, `commercial` — по форме; `vip` — при `context.vip` или `lotPrice ≥ VIP_THRESHOLD` (80 млн, D52), тогда в `viewing` другой заголовок и отмеченный трансфер; иначе `retail`. `lot`: `intent` из `context.lotStatus` (`free` → `book`, `reserved` → `notify`).
- `waitlist` — только ЖК `presale`; у `concept` (vl-2) — только `subscribe` без имени ЖК (D10). Условия `partner` — `company.partner` (D57).
- `mortgage` из калькулятора приходит с `data-ctx='{"calc":{…},"purchase":"family"}'`; `callback` получает `context.label` и `purchase`, где они известны.

---

## §80.5 Отправка, успех, ошибка

**Цикл `submit`** (`enhance.ts`):
1. `validate()`; ошибки → сводка, фокус, `param('form_error', {form, field})`, стоп.
2. `buildPayload()`: поля + контекст + `code = leadCode()` + `page` + `place` + `attrForLead()` + `idsForLead()` + `consent` + `hp` + `fillMs` + `suspect`.
3. Кнопка: `aria-busy`, `disabled`, «Отправляем…» (ширина фиксирована).
4. `send()`: успех → `SuccessPanel`, `ssSet('form:contact', {name, phone})`, `goal(leadGoal(form, intent), params)`; ошибка → ниже.

**CLS 0:** перед заменой контейнер получает `min-block-size` = своей высоте, успех рисуется внутри. Пауза `stub` — 400 мс (меньше окна `hadRecentInput`).

**Успех.** Фокус — на заголовок. `{when}` = `whenText(now, hours)`: «сегодня до 21:00 по Москве» · «завтра после 10:00 по Москве» · «3 января после 10:00 по Москве» (`company.hours.off`, в демо пусто).

Демо (`stub`) везде: **«Это демо: заявка никуда не ушла. В настоящем проекте здесь был бы номер заявки и время звонка»** (08b §7); бронь — «Это демо: бронь не оформляется» (08b §2.9) + вторая фраза прод-текста; показ — ещё «Вы выбрали: …». Прод:
- generic — «Готово. Заявка № {code}. Менеджер позвонит в рабочее время — {when}»;
- viewing — «Готово, вы записаны: {суббота, 7 ноября}, {13:00–16:00}, {офис продаж}. Менеджер позвонит подтвердить время — {when}» (без дня — «позвонит и предложит время»);
- booking — «Заявка на бронь квартиры № {n} принята. Бронь начнёт действовать, когда менеджер подтвердит её по телефону. До этого квартира и цена не закреплены» + [Условия брони];
- quiz — «Готово. Менеджер пришлёт подборку — {when}»; partner — «Заявка на фиксацию № {code} принята, менеджер подтвердит её по телефону»; subscribe — «Готово. Новости будут приходить на {email}»; waitlist — «Готово. Сообщим о старте продаж «{zhk.name}» — {zhk.salesStart}».

Ниже: [Продолжить в MAX] (диплинк с кодом заявки), «Откуда вы о нас узнали?» (кроме `subscribe`, `partner`), [Закрыть] или [Выбрать квартиру]. **P1:** «В календарь» (`.ics`), «Маршрут».

**«Откуда вы о нас узнали?»** — необязательные чипы «Поиск в интернете» `search` · «Карты» `maps` · «Сайты объявлений» `classifieds` · «Знакомые» `friends` · «Реклама» `ads` · «Другое» `other`. Тап → `send({kind:'heard_from', v:1, code, heardFrom})`, чипы сменяет «Спасибо», `param('heard_from')`. Источник для CRM у отклонивших cookie (09 §4.2).

**Ошибка.** `network`/`server`: «Не получилось отправить. Позвоните +7 (495) 000-00-00. Данные сохранены в этом браузере до отправки» + [Повторить] (тот же `code`), [Позвонить], [Написать в MAX]. `validation` (422): «Проверьте поля формы»; подсветка полей по `errors[]` — P1. Поля не очищаются, `form:contact` пишется.

**Повторный ввод:** `sessionStorage form:contact = {name?, phone?}` заполняет только пустые `name`/`phone` — inline при загрузке и при клонировании шаблона (WCAG 3.3.7). В `localStorage` и URL ПДн не пишем.

**`/spasibo/`** (T29, `noindex`) — для POST без JS в `endpoint`: H1 «Заявка принята», «Менеджер позвонит в рабочее время: ежедневно {hours} по Москве», [Выбрать квартиру], телефон, MAX; без бара, номера и ПДн.

---

## §80.6 Адаптер и `LeadPayload`

### 80.6.1 `send()` — `components/forms/client/send.ts`

`send(p: Submission): Promise<{ok:true, code} | {ok:false, error:'validation'|'network'|'server', errors?}>`, провайдер — `PUBLIC_FORM_PROVIDER`.

| Провайдер | Поведение |
|---|---|
| `stub` (умолч.) | 0 запросов; 400 мс → `{ok:true, code}`; `document.dispatchEvent(new CustomEvent('lead:stub', {detail: p}))` для e2e; в консоль ничего |
| `endpoint` | `fetch(PUBLIC_FORM_ENDPOINT, {method:'POST', headers:{'content-type':'application/json'}, credentials:'omit', keepalive:true, signal: AbortSignal.timeout(10000)})`: `2xx` → ok, `422` → `validation`, иное → `server`, исключение → `network`; без автоповторов |
| `mailto` | аварийный: `mailto:{company.email}?subject=Заявка с сайта {code}` — только код; `heard_from` не шлём |

Сборка падает при `endpoint` без `PUBLIC_FORM_ENDPOINT` или не на `https://`. CSP (`connect-src`, `form-action` = `'self'` + эндпоинт) — 60-tech. Зарубежные сервисы форм запрещены (08 §3.1).

Демо: `stub`, `PUBLIC_YM_ID` пуст (один прогон LH и e2e — `test`), каналы — `okoem_placeholder`. Прод: `endpoint` на `https://…` в РФ, ID счётчика, реальные бот и сообщество.

### 80.6.2 Схема `lib/lead.ts` (zod, D59)

Основа — 09 §4.6, добавленное — §80.19 вопрос 3. У строк `max`, у массивов — длина.

```ts
FORM_IDS = callback | viewing | lot | quiz | mortgage | remote | partner | waitlist | subscribe | tradein | commercial | parking
           // P1: selection | event | price_request
LeadPayload = { kind: 'lead'; v: 1; form; intent?: 'book' | 'notify'; segment: 'retail' | 'vip' | 'commercial' | 'partner';
  place; code: /^[A-HJKMNP-Z2-9]{6}$/; page: '/…';
  complex?: 'sg' | 'sl' | 'tz' | 'oy' | 'vl'; korpus?; lotId?; lotPrice?: int; lotStatus?: 'free' | 'reserved';
  lotStatusChecked: boolean /* MVP false, D19 */; plan?; unit?;
  name?: 2–60; phone?: /^\+\d{8,15}$/; phoneCountry?: ISO-2; email?;
  viewing?: { format: 'office' | 'site' | 'online'; app?: 'max' | 'telemost' | 'vk'; date?: 'YYYY-MM-DD';
              slot?: '10-13' | '13-16' | '16-19' | '19-21'; city?; transfer? };
  addons?: { parking?; storage? }; purchase?: 'mortgage' | 'family' | 'it' | 'installment' | 'cash' | 'tradein' | 'unknown';
  calc?: { program?: 'market' | 'family' | 'it' | 'combo'; downPct?; kids?: 1–5; kidUnder7? };
  tradein?: { rooms?: 0–4; city?; area?: 10–500 };
  partner?: { agency; inn; clientName; clientPhone; clientConsent: true };
  quiz?: string[] ≤ 16; quizLots?: ≤ 12; favorites?: ≤ 50; compare?: ≤ 4;
  attr: { first?: Channel; last?: Channel; touches: int ≥ 1; daysToLead: int ≥ 0 };
  ids?: { yclid?; gclid?; rb?; ymClientId? }                     // только при согласии на аналитику
  consent: { pd: true; ad: boolean; doc: '/pravovaya-informaciya/soglasie-pd/'; version; adVersion?; ts: ISO };
  hp: string; fillMs: int; suspect?: boolean }
Channel = { src?; med?; cmp?; cnt?; trm?; erid?; ref? /* хост */; landing; ts }
HeardFromPayload = { kind: 'heard_from'; v: 1; code; heardFrom: 'search' | 'maps' | 'classifieds' | 'friends' | 'ads' | 'other' }
Submission = discriminatedUnion('kind', [LeadPayload, HeardFromPayload])
```

Тело ≤ 32 КБ. Код — `lib/code.ts`: 6 символов из `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (`crypto.getRandomValues`), связывает заявку, мессенджер и звонок.

**Обязательность** (`superRefine`): `callback`, `commercial`, `parking` — `phone`; `viewing` — `name`, `phone`, `viewing.format`; `lot` — `intent`, `lotId`, `phone`, при `book` ещё `name`, `lotPrice`; `quiz` — `phone`, `quiz`, `quizLots` ≥ 1; `mortgage`, `remote`, `tradein` — `name`, `phone`; `partner` — `name`, `phone`, весь `partner`, `segment='partner'`; `waitlist` — `phone`, `complex`; `subscribe` — `email`, `consent.ad=true`, без `phone` и `name`.

### 80.6.3 Контракт эндпоинта (P1, ядро §8 п. 6)

Yandex Cloud Function в РФ. `POST` JSON или urlencoded (без JS); `OPTIONS` с точным origin, `Max-Age: 7200`. Та же zod-схема, ≤ 32 КБ; дедупликация «телефон + форма за 30 минут»; > 5 заявок с IP за 10 минут → `suspect`, не отказ (офис — `LEAD_IP_ALLOWLIST`). Ответ JSON `200 {ok, code}` / `422 {ok:false, errors}`, urlencoded — `303 → /spasibo/`. Дальше: бакет-резерв → CRM (§80.16) → уведомление «Новая заявка {code}» без ПДн; `vip` — персональному менеджеру, `partner` — отделу партнёров.

---

## §80.7 Запись на показ

- **Форматы:** `office` — офис продаж (`company.office`); `site` — павильон у ТЗ и ОЯ, у СГ и СЛ — квартира в готовом доме; `online` — видео (`app`). ЖК выбирается, только если его нет в контексте; ВЛ (`presale`) в записи нет — у него лист ожидания.
- **День и время без CLS.** Дат на сборке нет, поэтому SSR рисует дни недели «Пн … Вс» (радио 1–7, ничего не выбрано) и интервалы «10–13 · 13–16 · 16–19 · 19–21» (из `company.hours`); подпись «День и время — необязательно. Время московское». `slotDate(weekday, slot, now, hours)` (`lib/hours.ts`): ближайшая дата с этим днём недели, начиная с сегодня по МСК; если сегодня и до конца интервала < 60 мин (без интервала — после 20:00) — +7 дней; дата из `hours.off` — ещё +7, до 4 раз. Итог — в `viewing.date` и в текст успеха.
- **Трансфер** — чекбокс виден при `segment = 'vip'` или `kmFromMkad > 40` у ЖК контекста; в VIP отмечен. Подпись VIP: «Покажет персональный менеджер в удобное вам время. Можем привезти и отвезти».
- **Чипы контекста:** лот — «Кв. {n} · {тип} · {площадь} · корп. {k} · {цена}» (`format.ts`, «18,4 млн ₽») + `<Disclaimer kind="zhk">`; планировка — «Планировка {тип}, {площадь}»; избранное, сравнение, квиз — «{N} квартир из избранного / из подбора». ✕ убирает контекст лота и планировки (кроме брони).
- **P1:** `slots.json` со свободными окнами и мгновенное «Вы записаны»; двухшаговая форма на мобайле (H6, 09 §10).

---

## §80.8 Бронь и «Сообщить, если освободится»

- Только лот `free` в `sale`/`built` (D9; гейты `[presale]`, `[concept]`). Кнопка «Запросить бронь», подпись «Бесплатно · 72 часа после звонка менеджера» (D35).
- Диалог: H2 → чип лота с ценой и «Цены на {asOf}» → `<Disclaimer kind="zhk">` → имя, телефон → «+ машино-место» / «+ кладовая» (если в очереди `free > 0`, D25) → согласия → [Запросить бронь] → подпись + [Условия брони] (`/kak-kupit/bronirovanie/`).
- Payload: `form:'lot', intent:'book', lotId, lotPrice, lotStatus:'free', lotStatusChecked:false, addons`.
- Лот `reserved`: плашка «Квартира забронирована» (20-pages), вместо брони — notify (только телефон); показ остаётся.
- Правила брони (72 ч, одна на квартиру, до двух у покупателя, продление раз на 72 ч, отмена в любой момент) — текст `/kak-kupit/bronirovanie/` (08b §2.9); сайт их не проверяет.
- **P1 (D19):** перед отправкой `fetch(PUBLIC_STATUS_URL ?? '/data/status.json', {cache:'no-store', signal: AbortSignal.timeout(2000)})`, биты `{v, asOf, bits}` по `lot.seq`, `v` = `data-lots-v`; занято → «По данным на {asOf} квартира забронирована» + notify + 3 похожих, `booking_unavailable`; сбой → `lotStatusChecked:false`.

---

## §80.9 Телефон, мессенджеры, «Написать»

**Телефон** `<a href="tel:+74950000000">` (`company.phone`). `boot.ts`: при `(hover: hover) and (pointer: fine)` клик копирует номер (`preventDefault`, `clipboard.writeText`), текст ссылки на 2 с — «Номер скопирован» (ширина в `ch` зафиксирована), объявление в `role="status"`, `click_phone {action:'copy'}`; на тач — обычный `tel:`, `{action:'tel'}`. Коллтрекинг — P2; базовый номер в HTML и JSON-LD не меняется.

**Мессенджеры** — `company.channels` (10-data, D34):

```ts
channels: { max: { enabled: true, bot: 'okoem_placeholder', channelUrl?: string }, vk: { enabled: true, club: 'okoem_placeholder' },
            telegram: { chat: false, channelUrl: 'https://t.me/okoem_placeholder' }, whatsapp: { enabled: false } }
```

- HTML: `href="https://max.ru/{bot}" data-msg="max"`, `href="https://vk.me/{club}" data-msg="vk"`, `target="_blank" rel="noopener"`. По `click` `boot.ts` дописывает код: MAX — `?start={code}` (≤ 128), ВК — `?ref={code}` [проверить, 09 §1.3]. Код — `sessionStorage msg:code` или код заявки на экране успеха; в ссылке только он. Цель `messenger_code {channel, place}`.
- Telegram — канал новостей в футере (core), `click_messenger {channel:'tg_news'}`; чата нет (08 §3.4). WhatsApp выключен.
- «Поделиться» лотом и подборкой: `navigator.share({url})`, без него — «Скопировать ссылку» и шаринг MAX (`max.ru/:share`), Telegram, ВК; ссылки строит JS по клику.
- **P1:** регистрация кода на эндпоинте (`{kind:'touch', code, page, lotId, attr}` без ПДн) и бот MAX с напоминаниями о показе за 24 и 2 часа (09 §4.4).

**Шторка «Написать»** (`WriteSheet.astro`, `<Sheet id="napisat">`, в DOM каждой страницы, ≤ 30 узлов): H2 «Написать или позвонить» → [Написать в MAX] → [Написать во ВКонтакте] (если `enabled`) → [Позвонить +7 (495) 000-00-00] → [Написать на почту] `mailto:{company.email}` (`click_messenger {channel:'email'}`) → [Перезвоните мне] (`commandfor="lead" value="callback" data-place="napisat"`) → «Ежедневно 10:00–21:00 по Москве»; в зарезервированную строку JS пишет «Сейчас на связи» или «Сейчас не на связи — позвоним {day} после 10:00» (`inHours`, `nextWorkDay`).

---

## §80.10 Квиз «Подбор квартиры»

### 80.10.1 Где и как

- `<Quiz>` — `<dialog id="quiz">` (< 64em — `100dvh`, десктоп — 720 px), шаги в `<template>`, на T01, T04, T05, T05t, T15, T16; остальные ведут на `/#podbor`. Открывают `[data-quiz]` (бар и hero главной, 9-я карточка, пустая выдача, мобильное меню) и `#podbor`; при открытии — `pushState(…, '#podbor')`, «Назад» закрывает. `quiz.ts` и JSON каталога грузятся по намерению; на T04/T05 `data-ctx` даёт `zhk`.
- UX — порт «Сажени» (`scripts/quiz.ts`, `form/quiz-state.ts`): вопрос на экран, «Шаг N из M» + `<progress>`, фокус на заголовок, автопереход 250 мс только от указателя (3.2.2), «Назад» в шапке.

### 80.10.2 Шаги

| № | `id` | Вопрос | Варианты `value` — подпись |
|---|---|---|---|
| 1 | `who` | Для кого квартира? | `family` Для семьи с детьми · `couple` Для себя или пары · `parents` Для родителей · `invest` Для вложения средств |
| 2 | `bed` | Сколько нужно спален? | `1` · `2` · `3` · `4` 4 и больше · `premium` Пентхаус, дом на крыше или таунхаус · `any` Пока не знаю; подсказка «Кухня-гостиная — не спальня» |
| 3 | `pay` | Как планируете покупать? | `mortgage` Ипотека · `family` Семейная ипотека · `installment` Рассрочка · `cash` Без кредита · `tradein` Обмен своей квартиры · `unknown` Ещё не решили; при `premium`: `cash` Собственные средства · `tradein` Обмен квартиры или дома · `manager` Обсудим с менеджером |
| 3а | `family` | только при `pay=family` | `kids` 1–5 и больше; `under7` «Есть ребёнок младше 7 лет или ребёнок с инвалидностью?» Да · Нет |
| 4 | `budget` | Какой у вас бюджет? | корзины ниже, 2 колонки; подсказка «Цена квартиры целиком. Платёж посчитаем на странице квартиры» |
| 5 | `ready` | Когда планируете въезжать? | `built` Дом уже сдан · `{yyyy}` Сдача в {yyyy} году (годы ввода свободных лотов из JSON) · `any` Не важно |
| 6 | `want` | Что важно? До трёх | `view` Вид на лес или воду · `terrace` Терраса или сад · `high` Высокий этаж · `master` Мастер-спальня · `finish` С отделкой · `parking` Машино-место в ЖК · `school` Школа рядом |

- `under7 = Нет` → «Семейная ипотека не подойдёт: нужен ребёнок младше 7 лет или ребёнок с инвалидностью. Посчитаем по рыночной программе».
- **Платёжного шага в MVP нет** (P1 вместе с «Мой бюджет», D51), поэтому в квизе нет `[data-ad]`.
- `quiz_start {place}` — на первый ответ, `param('quiz_step', {n, id})` — на каждый шаг.

**Корзины бюджета** (`quizBuckets()`, на сборке): P20, P40, P60, P80 цен свободных лотов (nearest-rank), ≤ 30 млн — до 1 млн, выше — до 5 млн; границы = `unique(sort(квантили ∪ {50, 80, 120} млн))`, граница уходит, если < 1,15 × предыдущей или > максимальной цены; корзины «до {b1} млн», «{b1}–{b2} млн», «от {bk} млн»; VIP — нижняя граница ≥ `VIP_THRESHOLD`. Тест на реальном каталоге: 5–9 корзин, в каждой не-VIP ≥ 3 лотов; ожидаем около «до 12 · 12–15 · 15–19 · 19–27 · 27–50 · 50–80 · 80–120 · от 120».

**`quiz.v1`** (`localStorage`, 30 дней): `{v:1, ts, step, answers:{who, bed, pay, kids?, under7?, budget:[min, max|null], ready, want[]}, done}`. При открытии: `done` → результат + [Начать заново]; иначе «Продолжить с шага {N}» / «Начать заново». В заявку `quiz` — строки `"who:family"`, `"bed:2"`, `"budget:15-19"`, `"want:view,terrace"`… `quizProgram(answers)` для калькулятора: `family` + `under7` → `{prog:'family', children}`; `family` без `under7` или `mortgage` → `{prog:'market'}`; иначе `null`.

### 80.10.3 Подбор — `match()` (`lib/match.ts`)

Строки — `catalog.<hash>.json` v3 через `decode()` зоны catalog (D70). `kindOf()`: префикс слага планировки (D20) `penthaus`, `dom-na-kryshe`, `taunhaus`, `siti-villa` или признак `penthouse` → премиальный.

**Отбор:** `st = free`; `price ≤ 1,1 × max` (верхняя корзина — без предела); `bed` 1–3 → `|bed − цель| ≤ 1`, `4` → `bed ≥ 3`, `premium` → только премиальные; `ready` `built` → ЖК `built`, `{yyyy}` → ввод ≤ IV кв. {yyyy} + 2 квартала; `any` — без фильтра.

**Оценка** `score = 0,35·B + 0,25·R + 0,15·D + 0,15·F + 0,10·Z` (09 §5.3):
- `B` = 1 в `[min; max]`; `1 − (price − max)/(0,1·max)` до `1,1·max`; 0,6 ниже `min`.
- `R` = 1 совпало (`4` → `bed ≥ 4`, `premium` — всегда), 0,4 при ±1; `any` — 1, но при `who=family` только для `bed ≥ 2`, иначе 0,4.
- `D` = 1 не позже выбранного года (`built` — сдан, `any` — всегда), 0,5 до +2 кварталов.
- `F` = совпавшие / выбранные (не выбрано — 1): `view` — `vw` ∩ {`water`, `forest`}; `terrace` — `ft` ∩ {`terrace`, `garden`}; `high` — этаж ≥ ⌈⅔ × максимального этажа корпуса по строкам⌉; `master` — `masterBedroom`; `finish` — отделка `final`/`design`; `parking`, `school` — словарь ЖК на корне квиза `data-zhk='{"tz":{"parking":true,"schoolM":900}}'` из `projects.yaml` (школа ≤ 1 500 м).
- `Z` = 1 для ЖК из контекста, иначе 0,5.

**Порядок:** `score` ↓, цена ↑, `id`; при `invest` вторым ключом — ₽/м² ↑. Не больше 2 лотов на планировку. Не VIP: если все 6 из одного ЖК, а в другом есть лот со `score ≥ 0,6`, он заменяет шестой. **Ослабление** при < 3: бюджет ×1,1 → срок +2 квартала → спальни ±2 → без `want`, пока не наберётся 3; над списком — «Точных совпадений нет — показываем близкие» и чипы ослабленного.

### 80.10.4 Результат

- H2 «Подобрали {n} квартир из {N}» (`N` — свободные в JSON), строка ответов и [Изменить]. 6 карточек — `<template>` и рендер каталога: план, тип, площадь, цена, ₽/м², ♡, до 3 бейджей совпадений («В бюджете», «Вид на воду», «Терраса»…), «Рассчитать платёж» → `#raschet`. Платежей и ставок нет. Ниже — `<Disclaimer kind="zhk">` каждого ЖК результата (в шаблоне все пять) и `<Disclaimer kind="price">`.
- **Не VIP:** primary [Прислать подборку] раскрывает форму `quiz`; [Записаться на показ этих квартир] ◇ с `quizLots`; «Сохранить в избранное» (6 → `fav.v1`); «Отправить близким» (`/izbrannoe/?ids=…`); [Ещё {N − 6} в каталоге] — `<button>`, URL строит `lib/query.ts` по клику.
- **VIP** (`premium` или VIP-корзина): primary [Приватный показ с персональным менеджером] → `viewing`, `segment:'vip'`, трансфер отмечен; secondary [Прислать подборку]; блок «Скоро: «{vl.name}», старт продаж {vl.salesStart}» + [Встать в лист ожидания] и `Disclaimer zhk` vl-1.
- Ипотечный `pay` → «Платёж по выбранной программе посчитаем на странице квартиры»; `invest` → «На странице квартиры — история её цены», без прогнозов доходности [юрист]. 0 после ослаблений → «Подходящих квартир сейчас нет» + [Перезвоните мне] + [Открыть каталог].
- Цели: `quiz_result_view {count, vip, relaxed}`, затем `lead_quiz` или `lead_viewing {vip, from:'quiz'}`.

---

## §80.11 «Подходит ли семейная»

Виджет без формы на `/kak-kupit/semeynaya-ipoteka/` (D52); код — `src/components/buy/FamilyCheck.astro` (зона buy), можно на `:has()` без JS. Вопросы: 1) Есть ребёнок младше 7 лет или ребёнок с инвалидностью? Да · Нет; 2) Сколько детей? 1–5 и больше; 3) Есть ли у семьи действующая льготная ипотека? Нет · Да; 4) Оба супруга готовы стать созаёмщиками? Да · Нет · Не состою в браке; 5) Свой взнос — от половины цены? Да · Нет.

Результаты — без «%», сумм и ₽/мес:
- 1 = Нет → «Семейная ипотека не подойдёт: нужен ребёнок младше 7 лет или ребёнок с инвалидностью» + [Рассчитать по рыночной программе] → `#prog=market` и «Другие способы покупки» → `/kak-kupit/`;
- 3 = Да → «Семейная ипотека — одна на семью. Если она уже есть, новую не дадут» + те же кнопки;
- 4 = Нет → «Супруг должен стать созаёмщиком, кроме супруга без гражданства России. Обсудите это с брокером» + [Подобрать программу] (`mortgage`, `purchase:'family'`);
- иначе → «Семейная ипотека, скорее всего, вам подходит. Ставка и лимит зависят от числа детей, условия лучше при взносе от половины цены. Окончательно решает банк» + [Рассчитать платёж] → `#prog=family&children={N}`.

`param('family_check', {result: 'fit' | 'no_child' | 'has_loan' | 'spouse'})` при показе результата.

---

## §80.12 Персонализация без бэкенда

Все обращения — через `lib/storage.ts` в `try/catch`. Пробная запись не удалась → `<html data-store="0">`, CSS прячет счётчики ♡ ⇄, состояние — в памяти до перезагрузки.

| Ключ | Где | Формат | Предел | Пишет → читает |
|---|---|---|---|---|
| `fav.v1` | local | `{v:1, items:[{id, t, p, l}]}`; `p` — цена при добавлении, `l` — «Кв. 118 · Тихий затон» | 50 | ♡ (catalog), квиз → счётчик шапки (core), `/izbrannoe/`, `data-ctx` показа |
| `cmp.v1` | local | `{v:1, items:[{id, t}]}` | 4 | ⇄ → `/sravnenie/` |
| `quiz.v1` | local | §80.10.2 | 30 дней | квиз → квиз, калькулятор (buy) |
| `attr.v1` · `ids.v1` | local · session → local | §80.13 | 90 дней | `boot.ts` → заявка |
| `form:contact` · `msg:code` | session | `{name?, phone?}` · код | вкладка | `enhance` · `boot.ts` |
| `consent.v1` | local | ядро | 12 мес. | CookieBanner (core) → `metrika.ts`, `idsForLead()` |
| `recent.v1` | local | `{v:1, items:[{id, t, p, st}]}` | 12 | **P1** («Недавние», ядро §4.2) |

```ts
lsGet<T>(key, fallback: T): T;  lsSet(key, v);  ssGet<T>(key): T | null;  ssSet(key, v);
interface StoredList<T extends { id: string }> { all(): T[]; has(id): boolean; count(): number;
  add(item: T): 'added' | 'exists' | 'full'; remove(id): void; toggle(item: T): boolean; clear(): void }
export const fav: StoredList<FavItem>, cmp: StoredList<CmpItem>;  readQuiz(): QuizState | null;
onStore(key, cb): () => void;   // 'store:change' своей вкладки + 'storage' других
```

Новые — первыми; битый JSON или чужая `v` → пусто; каждая запись шлёт `CustomEvent('store:change', {detail:{key}})`.

UI — catalog: ♡ — `<button aria-pressed>`, `full` → в `role="status"` «В избранном уже 50 квартир. Уберите лишние на странице «Избранное»», ⇄ сверх 4 → «Сравнивать можно до 4 квартир»; счётчик ♡ — абсолютный бейдж без сдвига; на `/izbrannoe/` лота нет в JSON → «Больше не продаётся» + `l` + [Похожие]; `?ids=` — ≤ 20 id (`lib/query.ts`, 50-seo), [Сохранить себе] сливает в `fav.v1`.

---

## §80.13 Атрибуция (UTM) — `lib/attr.ts`

Заменяет `utm.ts` «Сажени» (ядро §3.23); обоснование — 09 §7.2.

- **Читаем** на каждом заходе (`captureAttr()`), значения ≤ 100 символов: `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term` → `src`, `med`, `cmp`, `cnt`, `trm`; `erid`; `yclid`, `gclid`, `rb_clickid` → `ids.v1`; внешний `document.referrer` → `ref` (хост). Тест: ключи ⊂ `AD_KEYS`.
- **Канал:** `utm_*` → из меток; `yclid` → `yandex/cpc`, `gclid` → `google/cpc`; поисковик (`yandex.*`, `ya.ru`, `google.*`, `bing.com`, `duckduckgo.com`, `go.mail.ru`) → `organic`; `vk.com`, `ok.ru`, `dzen.ru`, `t.me`, `max.ru` → `social`; другой хост → `referral`; иначе `(direct)/(none)`; свой origin игнорируем.
- **`attr.v1`** — `localStorage` сразу (сведения о кампании, не о человеке [юрист, 09 §14]): `{v:1, first, last?, touches, seen}`. `first` — раз за TTL; `last` — последний не прямой канал (прямой его не затирает); `touches` +1 при `now − seen > 30 мин`; TTL 90 дней от `(last ?? first).ts`. `attrForLead()` → `{first, last, touches, daysToLead}`.
- **`ids.v1`** — до согласия в `sessionStorage`, после «Принять» `promoteIds()` (зовёт `consent.ts`) → `localStorage`, 90 дней; `ymClientId` — `ym(ID,'getClientID')`. `idsForLead()` отдаёт `ids` только при `currentConsent()?.analytics === true`.
- Hero и тексты по UTM не подменяем. Сменивших устройство ловят чипы «Откуда узнали».

---

## §80.14 Метрика и цели

**`lib/metrika.ts`** — порт «Сажени»: включена при `PUBLIC_YM_ID` (без проверки `PUBLIC_SITE_ENV`: LH и e2e идут с `test`, D42); `loadMetrika()` зовёт `consent.ts` после «Принять»; `ym(ID,'init')` — первым в очереди, `tag.js` — по первому `pointerdown`/`keydown`/`scroll`/`touchstart` или через 3 с в `requestIdleCallback`, при `prerendering` — после `prerenderingchange`; `init {clickmap, trackLinks, accurateTrackBounce, webvisor: false, ecommerce: 'dataLayer'}`. До согласия `goal`, `param`, `ecom` — no-op. Отзыв — удалить `_ym*` и перезагрузить (core). CSP `mc.yandex.ru` — только при ID (60-tech).

```ts
loadMetrika(); goal(name: GoalName, params?); param(name: ParamName, value); ecom('detail' | 'add' | 'remove', p: EcomProduct); clientId()
// src/data/goals.ts
ASSUME = { deal: 30_000_000, margin: 0.20, mkt: 0.15 }            // 900 000 ₽ на сделку [О]
VIP_THRESHOLD = 80_000_000                                          // D52
goalValue(g, lotPrice?) = round(GOALS[g].p × (lotPrice ?? ASSUME.deal) × margin × mkt, −3)
leadGoal(form, intent?) = form === 'lot' ? (intent === 'book' ? 'lead_booking' : 'lead_lot') : `lead_${form}`
```

Цели лидов уходят с `{order_price: goalValue(g, lotPrice), currency: 'RUB', …}`; ПДн в параметрах нет. `data-goal` типизирован `GoalName`.

**Цели (`reachGoal`).** P(ДДУ) — оценка 09 §8.2 [О], калибровка по CRM через 8 недель. Все шлёт convert, кроме `video_play` (complex).

| Цель | Когда | Параметры | P(ДДУ) | Ценность без лота, ₽ |
|---|---|---|---|---|
| `lead_booking` | успех `lot`/book | `zk, lot, price` | 22 % | 198 000 |
| `lead_viewing` | успех `viewing` | `format, zk, lot, transfer, vip, from` | 11 % | 99 000 |
| `lead_remote` | успех `remote` | `zk, lot, country` | 8 % | 72 000 |
| `lead_lot` | успех `lot`/notify | `zk, lot` | 4 % | 36 000 |
| `lead_partner` | успех `partner` (без комиссии) | `zk` | 3,3 % | 30 000 |
| `lead_callback` · `lead_mortgage` · `lead_tradein` | успех формы | `place, purchase` · `program, kids` · `rooms` | 2,8 % | 25 000 |
| `lead_commercial` · `messenger_code` | успех формы · клик MAX/ВК с кодом | `zk, unit` · `channel, place` | 2,2 % | 20 000 |
| `lead_quiz` | успех `quiz` | `count, vip` | 1,7 % | 15 000 |
| `lead_waitlist` · `lead_parking` | успех формы | `zk, plan` · `zk, kind` | 0,6 % | 5 000 |
| `lead_subscribe` | успех `subscribe` | `place` | 0,2 % | 2 000 |
| `click_phone` | клик `tel:` | `place, action: tel·copy` | — | — |
| `click_messenger` | почта, канал Telegram | `channel: email·tg_news, place` | — | — |
| `form_start` | первый `focusin`/`input` в форме | `form, place` | — | — |
| `quiz_start` · `quiz_result_view` | первый ответ · результат | `place` · `count, vip, relaxed` | — | — |
| `video_play` | старт или «▶» V1 | `id` | — | — |
| `booking_unavailable` | лот занят при проверке | `zk, lot` | **P1** | — |

20 целей MVP; с лотом ценность = `p × цена × 0,03`. Составные (JS-событие, регулярное выражение): «Лид (все)» — `^(lead_.+|messenger_code)$`; «Горячий лид» — `^lead_(viewing|booking|remote)$`. Автоцели Метрики в стратегию Директа не берём (09 §8.1).

`Place` (из ближайшего `[data-place]`, умолч. `page`): header, bar, hero, menu, napisat, zhk, plan, lot, catalog, empty, chess, quiz, kak-kupit, akcii, novosti, zhurnal, stroyka, dokumenty, kommerciya, parking, kontakty, zapis, partneram, izbrannoe, sravnenie, faq, footer, success, error, 404.

**Параметры визита (`ym params`, `PARAMS`):** catalog — `lot_view {zk, lot, st}`, `fav_add`, `fav_remove`, `cmp_add {zk, from?}`, `catalog_filter {keys}`, `view_switch {mode}`, `preset_change`, `empty_result`, `chess_cell_open`, `plan_zoom`; buy — `calc_change {program}`, `calc_to_catalog {maxM}`, `family_check {result}`; convert — `quiz_step {n, id}`, `form_error {form, field}`, `form_abandon {form}`, `heard_from {value}`; P1 — `lot_status_changed`.

**E-commerce** (`dataLayer`, только при `PUBLIC_YM_ID`): `EcomProduct = {id: lot.id, name: 'Квартира № 118, 64,2 м²', brand: <ЖК>, category: 'Квартиры/2-комнатные' | 'Таунхаусы', price, variant: 'корп. 4'}`; `detail` → `{ecommerce:{currencyCode:'RUB', detail:{products:[p]}}}`, `add`/`remove` — с `quantity: 1`. MVP — `detail` на лоте и `add`/`remove` на ♡ (catalog); P1 — `impressions`, `click`, `promo*`. `purchase` с сайта не шлём (09 §8.3). Счётчик прода: вебвизор выключен, 20 целей + 2 составные, фильтр IP офиса.

---

## §80.15 Контракты с другими зонами

Замораживаются в `contracts-v1` (ядро §7.3); недостающее — заглушка `// TODO(convert)`.

- **core** даёт: пропсы `Base.astro` `leadForms?`, `leadContext?` и рендер `<LeadDialog>`, `<WriteSheet>`; `<html data-pd-ver data-ad-ver>`; `<Dialog>`, `<Sheet>`, фолбэк Invoker Commands с `event.source`; вызовы `loadMetrika()`, `promoteIds()` из `consent.ts`; кнопки шапки, бара, меню по §80.2.2; `interactive-widget=resizes-content`. Берёт `boot.ts`, `lib/{metrika,storage,attr}.ts`.
- **data** даёт: `company.ts` — `phone`, `email`, `office`, `hours {tz, from, to, off[]}`, `channels`, `partner {commission, fixDays: 30, fixAfterViewingDays: 90}`; `projects.yaml` — `kmFromMkad`, школа, агрегаты паркинга и кладовых, `salesStart`; JSON v3 с `dict.fp[i] = '{zhk}-{slug}'` (02 §9).
- **catalog** даёт `decode()` и URL JSON, `<template>` карточки и рендер, `data-ctx` на `/izbrannoe/`, `/sravnenie/`, вызовы `param()`/`ecom()`; берёт `storage.ts`, `metrika.ts`, `LeadDialog`.
- **buy** даёт `data-ctx` калькулятора и `FamilyCheck` по §80.11; берёт `quizProgram()`, `readQuiz()`. **complex** даёт кнопки ЖК с `data-ctx` и `goal('video_play')`.
- **content, 70-legal** — версии и тексты согласий, Политики, условий брони; `<Disclaimer kind="zhk·price">`; белый список `lint-content` «MAX», «VK Звонки». **qa** — гейты и e2e §80.17 по событию `lead:stub`; **60-tech** — CSP и env.

---

## §80.16 P1 и P2

**P1** (контракт уже в MVP):
- Эндпоинт §80.6.3 → бакет-резерв → amoCRM или Битрикс24 + Profitbase.
- Заказ CRM при лиде: `id = code`, `ClientId` или `phones_md5` [юрист], `IN_PROGRESS`, доход = P(ДДУ) × цена; статусы того же заказа ≤ 111 дней: квалифицирован → `crm_qualified`, показ → `crm_visit`, бронь и ДДУ → `PAID` (09 §8.4).
- Директ, «Максимум конверсий» с оплатой за клики, фазы A/B/C: «Лид (все)» 25 000 + «Горячий лид» +75 000 → `crm_qualified` + `crm_visit` → `crm_visit`.
- `status.json` перед бронью и «Осталось N» (D19); формы `selection` (5 %), `event` (4 %), `price_request` (3,3 %); платёж в квизе и «Мой бюджет» (D51).
- «Недавние» (`recent.v1`), «В календарь», «Маршрут», `slots.json`, двухшаговая запись, бот MAX с напоминаниями (`msg:code`).
- E-commerce `impressions`/`click`/`promo*`, RUM `web-vitals`, A/B `ab-*` ≤ 300 Б, контрольная сумма ИНН, `422` с полями.

**P2:** коллтрекинг (статические номера на ЖК в фидах и офлайне, `calltrack.ts` < 0,5 КБ после согласия, пул 52; номер в HTML и JSON-LD не меняется); `campaign-feed` «Квартиры» и ремаркетинг по сегментам 09 §9; «Мои заявки», «Что изменилось с прошлого визита» (`fav.v1.p`), «Госключ», `firstPartyParams` [юрист].

KPI прода и выборки A/B — 09 §10.

---

## §80.17 Тесты

**Vitest (convert):** `lib/lead` — 12 форм, без каждого обязательного поля — отказ, `subscribe` без `consent.ad` — отказ, ≤ 32 КБ · `client/payload` — `buildPayload()` на DOM-фикстурах проходит zod, VIP по цене, без согласия нет `ids` · `lib/code` — 10 000 кодов по регэкспу · `lib/hours` — 09:59, 10:00, 20:59, 21:00 МСК, воскресенье → понедельник, `off`, `slotDate` · `lib/mask` — `8…`/`7…`/`+7…`, вставка, backspace по разделителю, КЗ, E.164 8 и 15 цифр — да, 7 и 16 — нет · `lib/attr` — 12 случаев канала, `first` не перезаписан, прямой не затирает `last`, `touches`, TTL, ключи ⊂ `AD_KEYS` · `lib/match` — корзины на реальном каталоге, 30 фикстур (порядок, ≤ 2 на планировку, ≥ 2 ЖК, VIP, ослабление, `kindOf`, `quizProgram`) · `lib/storage` — пределы, битый JSON, исключение → память, `store:change` · `data/goals` — `goalValue` = 198 000 … 2 000 по таблице §80.14, `leadGoal` для 12 форм, каждый `lead_*` есть в `GOALS`.

**Гейты `verify`** (реализует qa): `[goals]` — `data-goal` в `dist` ∈ `GoalName`; `[forms-consent]` — у каждой `form[data-form]` и в `<template>` `consent_pd` без `checked` и `required`, `consent_ad` без `checked`, ссылки вне `<label>`, у `subscribe` `consent_ad` `required`, у `partner` — `clientConsent`; `[forms-no-pii-url]` — нет `action`/`href` с `phone=`, `name=`, `email=`, `mailto:` только с `subject`; `[legal-zhk]`, `lint-ads`, `[param-href]` — по квизу, диалогам лота, `WriteSheet`; `budget.mjs` — бюджеты §80.2.3, `zod` в клиенте — ошибка.

**E2E** (матрица ядра §6.7, `stub`):
1. Лот → Показ: «Онлайн», MAX, «Сб», «13–16», имя, телефон, согласие → успех с датой субботы; `lead:stub` с `lotId`, `viewing.date`; 0 сетевых запросов.
2. Бронь с «+ кладовая» → «Это демо: бронь не оформляется», `intent:'book'`; лот `reserved` — notify только с телефоном.
3. Пустой `viewing` → сводка из 3 ошибок, фокус на «Имя», axe 0; после `callback` имя и телефон в `viewing` подставлены.
4. «Написать» → [Перезвоните мне]: шторка закрыта, диалог открыт; MAX → `href` с `?start=`.
5. `/#podbor` клавиатурой → ≥ 3 карточек с `Disclaimer zhk` их ЖК → [Прислать подборку] → успех; «Назад» закрывает; VIP → «Приватный показ», `segment:'vip'`.
6. Ошибки: `partner` без согласия клиента и с ИНН из 11 цифр, `subscribe` без рекламного согласия. Без JS: `/zapis-na-prosmotr/` — `disabled` и `<noscript>`, диалог лота — фолбэк.
7. `PUBLIC_YM_ID=test`: до «Принять» нет запросов к `mc.yandex.ru`, после — `reachGoal lead_viewing` с `order_price`.
8. Клавиатура «каталог → шахматка → лот → запись на показ»; CLS = 0 при открытии диалога, успехе inline-формы, подмене «Сейчас на связи».

---

## §80.18 Критерии готовности модуля

- [ ] 12 форм открываются из точек §80.1; без JS — фолбэк; `stub` — 0 запросов (у кнопок — «Это демо: заявка никуда не уйдёт»); `endpoint` проверен мок-сервером на `qa/h2.mjs` (200, 422, 500, таймаут).
- [ ] Квиз по §80.10, результат без ₽/мес и ставок; «Подходит ли семейная» ведёт на `#prog=…`.
- [ ] Хранилища §80.12 работают и без хранилища; атрибуция §80.13; 20 целей, параметры, e-commerce; Метрика только при ID и согласии.
- [ ] Тесты, гейты, e2e §80.17 зелёные; axe 0 в состояниях «форма с ошибкой», «бронь», «Написать», «квиз: шаги 1, 4, результат».
- [ ] LH 100 × 4, mobile и desktop: `/kontakty/`, `/zapis-na-prosmotr/`, `/partneram/`, `/spasibo/`; бюджеты §80.2.3; `astro check` 0; `zone-guard convert` чист; `TODO(convert)` не осталось ни у кого.

---

## §80.19 Вопросы к ядру

Модуль идёт по ядру; прошу подтвердить или поправить `SPEC.md`.

1. **Бар T18.** D53 задаёт CTA только главной и ЖК; 03 §3.1 даёт «[Заявка на ипотеку]», 09 §3.2 — «☎ · [Рассчитать платёж] · [Подобрать программу]» без «Написать» (ломает 3.2.6). Принято: раскладка 03, primary по §80.1. Нужна строка журнала.
2. **«K4F2Q7» в `stub`** (§3.17) понят как пример формата: код генерируется, демо-успех по 08b §7 номер не показывает, e2e берёт код из `lead:stub`.
3. **Поля сверх 09 §4.6** (D59): `kind`, `v`, `place`, `plan`, `unit`, `addons` (бронь, D25), `tradein`, `partner.clientConsent`, `consent.adVersion` (две версии согласий, 08 §3.3), `purchase: 'it'`, `calc.program: 'combo'`. Без них формы §5 не закрыть — прошу считать детализацией D59.
4. **Гейт «два неотмеченных чекбокса»** (§6.5): в `subscribe` рекламное согласие обязательно (08 §3.2), в `partner` есть третий — согласие клиента.
5. **`match.ts` «Сажени»** (§3.23, D52) не существует: есть `scripts/quiz.ts` и `scripts/form/{quiz-state,result}.ts`. Берём UX, алгоритм — новый (09 §5.3).
6. **`contracts-v1`** (§7.3 п. 4–6): добавить `data-place`, `data-ctx`, `data-quiz`, `data-msg`, пропсы `Base.astro` `leadForms`/`leadContext`, `<html data-pd-ver data-ad-ver>`, API `lib/metrika.ts` и `lib/storage.ts` — от них зависят core и catalog, стартующие раньше convert.
7. **`FamilyCheck`**: таблица модулей отдаёт его 80-conversion, §7.2 — зоне buy. Принято: поведение — §80.11, код — buy.
8. **Платёжный шаг квиза** (09 §5.2) требует раскрытия ипотеки и совпадает с «Мой бюджет» (D51) — отнесён к P1.
9. **Лимит избранного**: 09 — 50, 03 и 07 — 100. Принято 50.
10. **ВЛ в записи на показ** не выбирается: `presale` ведёт в лист ожидания (03 §3.1). Если демонстрационный зал (§2.1) показываем до старта — нужна строка в D9.
