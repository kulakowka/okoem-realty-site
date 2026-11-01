# 02. Продукт, цены, способы покупки, калькуляторы, модель данных

Срез **01.11.2026**, ред. 3 (после r2). Всё вымышленное. **Портфель — из 01 ред. 2 §5.3–5.7**, сверен заново. Пометки: [оценка], [юрист], [демо], [→NN] — вопрос к отчёту NN.

## 1. TL;DR

1. **1 900 квартир + 58 ТХ. В продаже 627, с 14.11 — ещё 102.** Сданы по ДКП: СГ `sg` и СЛ `sl`. Строятся ТЗ `tz` и ОЯ `oy`. У ВЛ `vl` I очередь стартует 14.11.2026, II — концепция; там 6 домов на крыше (ДнК) и 4 сити-виллы.
2. **Семейная, МО:** 12/10/8/6/4 % и 12/15/18 млн ₽; ≤ 6 % при взносе ≥ 50 %. Через 15 лет гарантия — `y0 + 4`; «КС + 3» — только справочно.
3. **Вклад или скидка — по NPV.** Скидка 7 % против 30/70 на 18 мес.: рассрочка по графику выгоднее только при ставке вклада выше 13,6 % (с НДФЛ — выше 15,6 %).
4. **Цена — одна формула** `base × Π eff(K)` под коридоры 01, 10 фикстур.
5. **Реклама кредита:** ₽/мес, ставка, взнос и срок — только в `[data-disclosure=mortgage]` с ПСК диапазоном, кредитором и двумя предупреждениями по ≥ 5 % площади. В карточках выдачи платежа нет.
6. **Фид:** `BuildState` `unfinished | constructed | commissioned` → `unfinished | built | hand-over`.
7. **Ёмкость этажей проверяется до генерации.** В модели — ход стройки, новости, офисы, POI, документы; у лота — НДС, кадастр, фактическая площадь, `priceOld`.

## 2. Опорные цифры

| Показатель | Значение | Ист. |
|---|---|---|
| Ключевая ставка | 14 % (11.09 и 23.10.2026), заседание 18.12.2026; максимум на 1-е число месяца в 2026 — 16 % | [1], [14] |
| Рыночная ипотека | новостройки 18,74 %, банки 15,9–19,4 % (28.10.2026); в тестах `marketRate = 18,74` | [2] |
| Субсидии | на весь срок «от 13 %»; цена без скидки 10 %, то есть +11 % (12.09.2026) | [3] |
| Эскроу | АСВ до 10 млн ₽; законопроект о 30 млн внесён в 05.2026, статус проверить | [5] |
| НДФЛ с вкладов | 13 %; не облагается 1 млн × max КС = 160 000 ₽ за 2026 (ст. 214.2 НК) | [14] |

## 3. Ассортимент

### 3.1. Портфель (= 01 §5.3–5.7)

| | СГ `sg` | СЛ `sl` | ТЗ `tz` | ОЯ `oy` | ВЛ `vl` |
|---|---|---|---|---|---|
| `class` · `formats` | business_plus · club, townhouse | premium · club | business_plus · midrise | business · midrise | premium · club, roofHouse, townhouse |
| Шоссе, км | Новорижское, 27 | Рублёво-Усп., 14 | Дмитровское, 26 | Киевское, 24 | Звенигород, 46 |
| Квартир + ТХ · в продаже | 428 + 36 · 11 + 2 | 72 (6 ПХ) · 6 | 612 · 236 | 640 · 372 | 148 (6 ДнК) + 22 · с 14.11 90 + 12 |
| Площади, м² | 46–148; ТХ 172–236 | 92–318 | 36–186 | 34–118 | 64–246; ДнК 200–320; ТХ 196–284 |
| ₽/м², тыс. | 330–390; ТХ 330–375 | 560–790 | 300–390 | 280–360 | 390–560; ДнК 600–690; ТХ 360–420 |
| Бюджет, млн ₽ | 15,2–57,7; ТХ 57–88 | 51,5–251 | 11,5–70 | 9,7–40 | 25–138; ДнК 120–220; ТХ 70–120 |
| Потолок, м · на площадке · лифтов | 3,0–3,15 · 6–8 · 1 | 3,4 (ПХ 4,2) · ≤ 3 · 2 | 3,0–3,15 · 6–7 · 2 | 2,9–3,0 · 8 · 2 | 3,3–3,6 · ≤ 4 · 1 + в ДнК |
| Отделка, тыс. ₽/м² | чистовая в цене | без; дизайн +95 | предчистовая; чистовая +30 | чистовая в цене | предчистовая; +28; дизайн +85 |
| Паркинг: м/м на кв. · в продаже · млн ₽ | 1,0 · 24 · 1,6–2,2; у ТХ 2 на участке | 2,0 · 8 · 4,2–5,6 | 0,8 · 290 · 1,7–2,4 | 0,7 · 200 · 1,3–1,8 | 1,5 · 128 · 2,6–3,4 |
| Кладовые: в продаже · тыс. ₽/м² | 12 · 150–180 | 6 · 250–300 | 170 · 160–190 | 140 · 120–150 | 72 · 200–240 |
| Коммерция | — | — | 14 (9 в продаже), 45–180 м², 330–420 тыс. | 12 (10), 40–260 м², 280–360 тыс. | 2, концепция |

Итог: 650 м/м, 400 кладовых, 19 коммерческих — как в 01; коммерция — [оценка].

### 3.2. Корпуса и очереди (`catalog.config.ts`)

Этажей × секций, квартир на 1-м / типовом / верхнем этаже → в корпусе.

| Очередь | Срок | Корпуса | Итого |
|---|---|---|---|
| sg-1 | IV кв. 2022, ДКП | Д1–Д8: 4 × 1, 6/7/7 → 27 | 216 |
| sg-2 | III кв. 2024, ДКП | Д9–Д12: 5 × 1, 6/8/6 → 36; Д13–Д14: 5 × 1, 6/7/7 → 34; 6 блоков ТХ × 6 | 212 + 36 |
| sl-1 | IV кв. 2025, ДКП | К1: 6 × 3, 2/3/1 ПХ → 45; К2: 5 × 2, 3/3/1–2 ПХ → 27 | 72 |
| tz-1 | II кв. 2027 | К1: 9 × 2, 3/6/4 → 98; К2: 8 × 2, 3/6/4 → 86; К3: 9 × 2, 4/7/4 → 114 | 298 |
| tz-2 | IV кв. 2027 | К4: 9 × 3, 3/6/4, С3 — 3/6/3 → 146; К5: 8 × 2, 4/6/5 → 90; К6: 7 × 2, 3/6/6 → 78 | 314 |
| oy-1 | IV кв. 2027 | К1: 9 × 2, 3/7/6 → 116; К2: 7 × 2, 3/8/3 → 92; К3: 6 × 2, 6/8/8 → 92 | 300 |
| oy-2 | III кв. 2028 | К4: 9 × 2, 3/8/6 → 130; К5: 8 × 2, 4/8/6 → 116; К6: 6 × 2, 7/8/8 → 94 | 340 |
| vl-1 | IV кв. 2028, старт 14.11.2026 | Д1–Д3: 4 × 2, по 15 на секцию (3/4/3–4 + ДнК); ДнК: Д1 × 2, Д2, Д3; сити-виллы на эт. 1–2 — в Д3 × 2; 3 блока ТХ × 4 | 90 + 12 |
| vl-2 | III кв. 2029, концепция | Д4: 4 × 2 → 30, 1 ДнК; Д5: 4 × 2 → 28, 1 ДнК, 2 сити-виллы; 2 блока ТХ × 5 | 58 + 10 |

Сумма = 01, тест построчный. ТЗ: на предпоследнем этаже по 2 позиции на уступе (`setback`). **СЛ в 01** («2 корпуса × 2 секции», ≤ 3 на площадке) вмещает максимум 66, а не 72 → у К1 3 секции [→01].

### 3.3. Квартирография (доля квартир ЖК, ±2 п. п.) и ёмкость

| Тип → планировки | СГ | СЛ | ТЗ | ОЯ | ВЛ |
|---|---|---|---|---|---|
| Евро-студия → L01–L02 | — | — | 6 % | 10 % | — |
| 1 спальня → L03, L04, L18 | 14 % | — | 22 % | 32 % | — |
| 2 спальни → L05, L06, L13, L19, L25, L31 | 30 % | 14 % | 31 % | 30 % | 26 % |
| 3 спальни → L07, L08, L14, L20, L21, L26, L33 | 22 % | 35 % | 20 % | 18 % | 28 % |
| 4 спальни → L09, L27 | — | 28 % | 3 % | 4 % | — |
| Сад, патио, сити-вилла → L10, L22, L28, L32, L34, L37 | 12 % | 15 % | 5 % | 2 % | 20 % |
| Терраса → L11, L12, L15, L16, L23, L24, L35, L36 | 22 % | — | 11 % | 4 % | 22 % |
| ПХ, ДнК → L17, L29, L30, L38, L39 | — | 8 % | 2 % | — | 4 % |

Сверено с 01 §5.4 («терраса или сад»): ОЯ 6 %, ТЗ 18 %, ВЛ — у каждой квартиры (у L31 и L33 терраса 12–18 м²). **`assertCapacity`** — до генерации, ошибка вида `vl: garden 32 > 31`.

| ЖК | Сад: цель / позиций 1-го этажа | Терраса + ПХ + ДнК: цель / верх + уступы |
|---|---|---|
| СГ | 51 / 84 | 94 / 94 |
| СЛ | 11 / 12 | 6 / 6 ПХ |
| ТЗ | 31 / 43 | 80 / 57 + 26 |
| ОЯ | 13 / 52 | 26 / 74 |
| ВЛ | 30 / 31 | 33 + 6 / 35 + 6 ДнК |

- **ТХ:** СГ — 24 T01 и 12 торцевых T02; ВЛ — 14 T03 и 8 T04.
- **Камин** — у ПХ СЛ, ДнК и ТХ. **`privateEntrance`** — у L37 и ТХ.
- **Сад:** «Палисадник — в пользовании, порядок по решению ОСС» [юрист]. Терраса ДнК на кровле — в площади по 854/пр или общее имущество? [юрист]
- **Виды:** `water | valley | forest | ravine | park | meadow | yard | street` (01 §5.6).
  - `viewsFrom` улучшает вид с N-го этажа.
  - У лота `view: {side, band, horizonKm, openSectorDeg}`.
  - «Вид дальше 5 км» — `horizonKm > 5`.
- **17 признаков:** `terrace, garden, twoLevel, penthouse, fireplace, masterBedroom, walkInCloset, laundry, twoBaths, guestWc, study, cornerGlazing, windowsTwoSides, highCeiling, kitchenSeparate, privateEntrance, storageIncluded`. На мобильном видны 6.

## 4. Ценообразование

### 4.1. Формула (`lib/pricing.ts`)

```
ppm = round100(base × Π eff(K_i)), eff(K) = 1 + λ·(K − 1); price = round(area × ppm)   // area приведённая, шаг 0,1 м²
K_floor   эт.1 0,97 · эт.2 0,985 · эт.≥3 1 + 0,006·(эт − 3); верхний +0,03; ТХ, ДнК 1
K_view    water/valley 1,08 · forest/ravine 1,05 · park/meadow 1,04 · yard 1 · street 0,96 (max)
K_layout  std 1 · угл. 1,02 · сквозн. 1,03 · сад 1,06 · терраса 1,08 · сити-вилла 1,10 · ПХ 1,20 · ПХ 2 ур. 1,22
          ТХ 1 · ТХ торец 1,12 · ДнК 1 · ДнК угл. 1,04      // ТХ и ДнК — своя base и λ
K_area    clamp(1 + slope·(A0 − area), 0,93, 1,06); ТХ, ДнК 1
K_section 0,98…1,02;  noise = стояк ±1 % (hash проекта, секции, pos) × лот ±0,05 %
```

Перебор: планировки × допустимые этажи (сад — 1-й, терраса и ПХ — верх и уступ) × виды × секция {0,98; 1,02} × шум {0,989; 1,0105}.

| ЖК | base | λ | A0 · slope | ppm min–max | Цена, млн ₽ |
|---|---|---|---|---|---|
| ОЯ | 306 000 | 0,64 | 70 · 0,001 | 280 500–347 800 | 9,98–40,34 |
| ТЗ | 328 000 | 0,50 | 60 · 0,002 | 300 900–379 800 | 11,49–70,64 |
| СГ / ТХ | 349 000 / 338 000 | 0,55 / 0,50 | — | 337 500–389 500 / 332 900–372 900 | 15,53–57,65 / 57,26–88,00 |
| СЛ | 603 000 | 0,83 | — | 573 200–785 600 | 52,73–249,82 |
| ВЛ / ТХ / ДнК | 414 000 / 367 000 / 595 000 | 0,92 / 0,60 / 1,00 | — | 391 400–559 000 / 360 300–419 900 / 600 100–688 800 | 25,05–137,51 / 70,62–119,25 / 122,42–217,66 |

ppm — строго в коридоре 01, цена — в бюджете ±3 %. `λ` растягивает K под коридор: у СГ ×1,18, у ВЛ ×1,44.

**Фикстуры** (`pricing.test.ts`, точное равенство, множители «сырые»):

| # | Лот | K_floor · K_view · K_layout · K_area · K_section · noise | λ → Π eff | ppm | Цена, ₽ |
|---|---|---|---|---|---|
| 1 | ОЯ L03 43,8, эт. 7/9, овраг | 1,024 · 1,05 · 1 · 1,0262 · 1,01 · 1,0042 | 0,64 → 1,0751 | 329 000 | 14 410 200 |
| 2 | тот же стояк, эт. 8 | 1,030 · 1,05 · 1 · 1,0262 · 1,01 · 1,0038 | 0,64 → 1,0789 | 330 100 | 14 458 380 |
| 3 | ОЯ L05 62,1, эт. 2/9, двор | 0,985 · 1 · 1 · 1,0079 · 0,99 · 0,996 | 0,64 → 0,9865 | 301 900 | 18 747 990 |
| 4 | ТЗ L13 72,1, эт. 8/9, вода | 1,030 · 1,08 · 1 · 0,9758 · 1,02 · 0,996 | 0,50 → 1,0511 | 344 800 | 24 860 080 |
| 5 | СГ L24 148, эт. 5/5, лес | 1,042 · 1,05 · 1,08 · 1 · 0,99 · 1,006 | 0,55 → 1,0951 | 382 200 | 56 565 600 |
| 6 | СЛ L30 318, эт. 6/6, парк | 1,048 · 1,04 · 1,22 · 1 · 1,02 · 1,01 | 0,83 → 1,3024 | 785 300 | 249 725 400 |
| 7 | ВЛ L31 64, эт. 2/4, двор | 0,985 · 1 · 1 · 1 · 0,98 · 0,99 | 0,92 → 0,9591 | 397 100 | 25 414 400 |
| 8 | ВЛ T04 284, торец, луг | 1 · 1,04 · 1,12 · 1 · 1 · 1,002 | 0,60 → 1,0990 | 403 300 | 114 537 200 |
| 9 | ВЛ L39 ДнК 316, долина | 1 · 1,08 · 1,04 · 1 · 1,01 · 1,003 | 1,00 → 1,1378 | 677 000 | 213 932 000 |
| 10 | ВЛ L37 сити-вилла 240, эт. 1, луг | 0,97 · 1,04 · 1,10 · 1 · 1 · 0,997 | 0,92 → 1,0979 | 454 500 | 109 080 000 |

№1–2 — монотонность: этаж +0,33 %, микрошум ≤ ±0,1 %.

### 4.2. Цена по способу оплаты (`Phase.paymentDeltas`)

| Способ | sg-1, sg-2, sl-1 (ДКП) | tz, oy | vl-1 |
|---|---|---|---|
| 100 % оплата (до 1 000 ₽) | −5 % | −5 % | −7 % |
| Ипотека, trade-in, маткапитал | 0 | 0 | 0 |
| `installment30`: 30/70 до ввода | нет | 0 | 0 |
| `installment50`: 50/50 на 6 мес. | нет | −2 % | −3 % |
| `installmentDkp`: 50/50 на 6 мес., залог в силу закона (ст. 488–489 ГК) [юрист] | 0 | — | — |
| `subsidized` (`enabled: false`) | — | +11 % | — |

- Скидка за оплату складывается с одной акцией `stackable`, потолок 10 %.
- 30/70: последний платёж — до начала `readyQuarter`. От 01.11.2026: tz-1 — 5 мес., tz-2 и oy-1 — 11, oy-2 — 20, vl-1 — 22 (от 14.11).
- **Субсидия выключена** (08: «одна цена»). Ставка — параметр, 13 % по [3].
  - Лот ТЗ №4, за 5 лет: рынок — 272 793 ₽/мес и 41,13 млн, субсидия — 213 677 ₽ и 40,04 млн.
  - Выгода 2,6 %, при 12,5 % — 3,8 % (№20).

### 4.3. Акции и история цены

- **`Promo`:** `start`, `end`, `conditions`, `organizer`, `appliesTo`, `limit` (ст. 9 38-ФЗ). Сборка падает только без `end`, `organizer` или `conditions`.
- **Статус от `asOf`:** до `end` — активна, 30 дней — «Завершена», затем 301 на `/akcii/`.
- **Без ночного деплоя** (демо деплоим с подтверждения Антона): `data-end` и скрипт ≈ 200 Б прячут плашку после даты. `priceValidUntil = min(end, asOf + 30 дн.)`.
- **`/akcii/` — всегда 200**; без акций — подписка.
- **Демо-акции:**
  - 20 лотов ВЛ по фиксированной цене (14.11–15.12);
  - −5 % на террасы ТЗ;
  - м/м −30 % в ОЯ;
  - фиксация цены на 14 дней.
- **`priceOld`** — цена из `priceHistory` (снимок раз в неделю), если она действовала ≥ 7 дней из 30 и выше текущей.

## 5. Способы покупки 2026

| Программа | Параметры на 01.11.2026 | Показ |
|---|---|---|
| Рыночная | 18,74 %; взнос от 20 %; 1–30 лет | «не оферта, решение за банком» |
| Семейная [6] | ставки — §1 п. 2; ребёнок < 7 лет; взнос от 20 %; одна на семью, супруг — созаёмщик; кредит до 30 млн, сверх лимита — рынок; до 2030 | «Сколько детей?», «Уже есть семейная?» |
| IT [7] | 6 % на 9 млн, всего до 18 млн; 18–50 лет; доход от 150 тыс. ₽ в МО; ДДУ, ДКП, ТХ | во всех ЖК; бейдж `itFit` при кредите ≤ 18 млн |
| Рассрочка | 30/70 до ввода; 50/50 на 6 мес.; в сданных — по ДКП | график; кто даёт; «на N % дороже 100 % оплаты» |
| Trade-in · маткапитал | оценка за 1 день, фиксация 60 дней · 728 921,90 / 963 243,17 ₽ [4] | «услуга партнёра»; МСК в «≥ 50 % своих» — [проверить] |
| Эскроу, вычет | АСВ до 10 млн ₽; вычет 2 + 3 млн ₽ | «Как защищены деньги» — только ДДУ |

**Военная ипотека (НИС)** — строка в FAQ [проверить].

**Рассрочка:**
- ЦБ, 17.09.2026 [8]: ≤ 3 лет после ввода, спецсчёт, БКИ.
- Минстрой и ЦБ [9]: беспроцентная, залог, ≤ ¼ квартир, ориентир — 09.2027.

Скидку 5–7 % могут счесть скрытой ценой рассрочки [юрист].

**Реклама [юрист]:**
1. **Ч. 7 ст. 28.** Застройщик и «Проектная декларация на наш.дом.рф» корпуса; у сданных — РВЭ [10].
2. **Ч. 1, 2.1, 3, 3.1, 3.2 — контракт `[data-disclosure=mortgage]`** (в 09 — `data-ad`).
   - **В блоке:**
     - «Полная стоимость кредита 6,3–7,1 %» диапазоном из `psk.ts` (08) — до ставки и не мельче её;
     - кредитор;
     - «Изучите все условия кредита (займа)» со ссылкой на `conditionsUrl`; без ссылки — режим `inline`, все условия в блоке (ч. 2.1 п. 2, демо);
     - «Оценивайте свои финансовые возможности и риски».
   - Каждое предупреждение занимает ≥ 5 % площади блока.
   - Вне блока ₽/мес, ставка, взнос и срок запрещены (`lint-content` 09), кроме «ключевой ставки ЦБ».
   - Блок — только карточка результата: для всей секции 5 % — это две строки по 18 px.
3. **Ставка ниже ключевой** без схемы — риск ФАС [11].
4. **Банков нет:** «АО «Банк-партнёр» (демо)», декларация `50-000000` [демо].

## 6. Калькуляторы

### 6.1. Формулы и тесты

```ts
annuity(S, y, n)    = r === 0 ? S/n : S*r/(1 - (1+r)**-n)        // r = y/1200
balance(S, y, P, k) = r === 0 ? S - P*k : S*(1+r)**k - P*((1+r)**k - 1)/r
familyRate(kids, own) = own >= 0.5 ? min(table[kids].rate, 6) : table[kids].rate
capGuaranteed(y0) = y0 + 4;  capToday(y0) = min(y0 + 4, keyRate + 3)   // платёж — по гарантии; capToday — справочно
// транши: L1 = min(loan, limit); P = annuity(L1, yPref, n) + annuity(loan − L1, marketRate, n)
// с 181-го мес.: B = balance(L1, yPref, P1, 180); P1' = annuity(B, capGuaranteed(yPref), n − 180)
prepay(L, y, n, m, S) = annuity(balance(L, y, annuity(L, y, n), m) − S, y, n − m)   // «Продам квартиру позже»
insuranceYear(B) = B × (0.004 + 0.001)       // жизнь + имущество (после ключей) [оценка]
npvGain(y) = P(1 − d) − [P·down + Σ pay_k/(1 + y/1200)^k]   // > 0 → рассрочка выгоднее; с НДФЛ y × 0,87
breakeven: npvGain = 0, бисекция 0–40 %;  incomeNeeded = P/0.5;  overpay = ΣP − loan
```

`calc.test.ts`, допуск ±1 ₽ и ±0,01 п. п.; `marketRate = 18,74`, `keyRate = 14`:

| # | Вход | Платёж, ₽/мес |
|---|---|---|
| 1 | 10 млн, 18,74 %, 20 лет | 160 049 (переплата 28 411 768) |
| 2 | 12 млн, 12 %, 30 лет | 123 434 |
| 3 | 12 млн × 12 % + 12 млн × 18,74 %, 30 лет | 311 544 |
| 4 | семейная 12 млн, 12 %; с 181-го мес. гарантия 16 % | 123 434 → до 151 051 (остаток 10 284 686) |
| 5 | семейная 12 млн, 6 % (взнос ≥ 50 %); затем 10 % | 71 946 → до 91 619 (остаток 8 525 861) |
| 6 | IT: 9 млн × 6 % + 6 млн × 18,74 % | 148 015 |
| 7 | r = 0: 1,2 млн, 12 мес. | 100 000 |
| 8 | n = 1: 1 млн, 18,74 % | 1 015 617 |
| 9 | лот ОЯ №3 (18 747 990), 1 ребёнок, взнос 20 %: 12 млн × 12 % + 2 998 392 × 18,74 % | 170 436 (доход 340 872) |
| 10 | лот ТЗ №4 (24 860 080), рынок, взнос 30 % | 272 793 (доход 545 585) |
| 11 | рассрочка 25 млн, взнос 30 %, 18 мес. / поквартально | 972 222 / 2 916 667 |
| 12 | лот ОЯ №3, взнос 50 % (кредит 9 373 995), 6 % | 56 202 (по 12 % — 96 422) |
| 13 | 44 млн, взнос 50 %: 12 млн × 6 % + 10 млн × 18,74 % | 228 705 (по 12 % — 280 192) |
| 14 | лот ВЛ №7 (25 414 400), 1 ребёнок, взнос 50 %: 12 млн × 6 % + 707 200 × 18,74 % | 83 032 (по 12 % — 134 520) |
| 15 | NPV: 25 млн, −7 %, 30/70, 18 мес.; выгода рассрочки при 13 % / 14 % | остаток в конце +1 335 285 / +1 547 522; по графику **−71 974** / +47 513 |
| 16 | безубыточная ставка для №15 | 7,04 % / 13,60 %; с НДФЛ 8,10 % / 15,63 % |
| 17 | №4 при `keyRate = 8` | гарантия 16 % → 151 051; справочно 11 % → 116 895 |
| 18 | №1 + страхование 0,5 % | 50 000 ₽/год; всего 164 216 в месяц |
| 19 | «Продам позже»: 15 млн, 18,74 %, 30 лет, через 12 мес. гасим 10 млн | 235 138 → 78 258 (остаток 14 988 375) |
| 20 | субсидия, лот ТЗ №4: 13 %, цена 27 594 689 | 213 677; за 5 лет 40,04 против 41,13 млн |

### 6.2. Входы, выходы, валидация

**Ипотека** (`<mortgage-calc>` ≤ 3,4 КБ br, SSR, CLS 0).
- **Входы:** цена 1–500 млн, программа, дети, «Уже есть семейная?», взнос в ₽ и %, маткапитал, срок 1–30 лет. Ставки — в `<details>`.
- **Подсказки:**
  - взнос ≥ 50 % → чип «Ставка 6 % при взносе от 50 %»;
  - срок > 15 лет → «С 16-го года — не выше 16 %, платёж до 151 051 ₽»;
  - отдельно — «При сегодняшней КС 14 % — до 16 %».
- **Выходы** (DOM, всё в `[data-disclosure]`): ПСК (`data-psk`) → ставка (`data-rate`) → платёж и платёж после 15 лет → «Страхование ≈ N ₽/год (оценка)», «Всего в месяц» → транши, переплата, доход → кредитор, условия, предупреждения, дата.
- **Валидация:**
  - кредит ≥ 300 000 ₽;
  - семейная — кредит ≤ 30 млн, при «уже есть» скрыта;
  - IT > 18 млн — предупреждение;
  - пустое поле — последнее верное значение;
  - `enterkeyhint="done"`, `Intl.NumberFormat('ru-RU')`.
- **QA** (Playwright, 360 и 1440) для каждого `[data-disclosure=mortgage]`:
  - есть `/полная стоимость кредита \d+,\d+–\d+,\d+ %/i`;
  - `[data-psk]` стоит раньше `[data-rate]`, кегль не меньше;
  - есть кредитор и `a[data-lender-terms]` или `inline`;
  - каждое предупреждение ≥ 5 % площади блока;
  - вне блоков — `lint-content`.

**Рассрочка:** график с датами, итог, разница со 100 % оплатой. У `commissioned` — только `installmentDkp`.

**«Как выгоднее»:** 3–5 карточек, каждая — свой `[data-disclosure]`; «дешевле всего» — по полной стоимости.
- Поле «Ставка по вкладу» (13 %) и переключатель «С НДФЛ 13 %». Порог 160 000 ₽ не вычитаем — консервативно.
- Вывод по №15–16: «Рассрочка по графику выгоднее 100 % оплаты при ставке вклада выше 13,6 % (с НДФЛ — 15,6 %). При 13 % выгоднее 100 % оплата — на 71 974 ₽».

**Подбор по платежу:** `annuity()` по ≈ 770 строкам (< 1 мс). По умолчанию — рынок, 20 %, 30 лет.
- ₽/мес — только в полосе раскрытия над выдачей. Карточки — без платежа, иначе блоком станет вся выдача [→03].
- Бейдж «В лимите семейной»: цена ≤ лимит / 0,8, то есть 15 / 18,75 / 22,5 млн. Это ≈ 25 % ОЯ и 15 % ТЗ [оценка]. Иначе — «Льготная часть — X % кредита» (01).

**P2 «Стоимость владения»:** платёж + эксплуатация (`serviceFeePpmMonth`, 180–250 ₽/м² [оценка]) + м/м + кладовая.

### 6.3. Мобильная версия

- **Первый экран 360 × 640:** шапка 56 + 4 поля по 64 + карточка результата 176 = 504 px из 576 доступных.
- **Липкая сводка** — свой `[data-disclosure]`: `position: sticky; bottom: 0` в секции, 88 px, 4 строки по 12 px.
  1. «Полная стоимость кредита 6,3–7,1 %».
  2. «Платёж ≈ 56 202 ₽/мес · АО «Банк-партнёр» (демо)».
  3. «Изучите все условия кредита (займа) ↗».
  4. «Оценивайте свои финансовые возможности и риски».
- **Площадь:** 5 % = 1 584 px², у строк 3 и 4 — 3 900 и 4 860 px². В 3 строки не войдёт: «кредитор + Изучите…» ≈ 420 px при 328.
- **Видна**, пока карточка вне экрана (IntersectionObserver, `visibility`, место зарезервировано). На < 360 px её нет.
- **Слой внизу один:** сводка занимает слот дока (`--dock-base`). В «Сажени» два дока дали CLS 0,0171.
- Ползунок 28 px, цель ≥ 44 px, `inputmode="numeric"`; состояние — в hash.

## 7. Модель данных (TypeScript)

Поле без типа — `string`; `id` и `…Id` — `ID`, `…Ids` — `ID[]`; `date`, `start`, `end`, `…At` — `ISODate`.

```ts
type ID = string; type ISODate = string; type Rub = number; type M2 = number; type XY = [number, number];
type Quarter = `${number}-Q${1|2|3|4}`;  // ID: 'oy', 'oy-1', 'oy-k5', 'oy-k5-s1'; лот 'oy-k5-145', ТХ 'vl-t7'
type ViewId = 'water'|'valley'|'forest'|'ravine'|'park'|'meadow'|'yard'|'street';
type LotStatus = 'free'|'reserved'|'sold'|'closed';
type BuildState = 'unfinished'|'constructed'|'commissioned';  // constructed — построен, РВЭ нет
type SaleState = 'concept'|'presale'|'sale'|'built';          // словарь 08/01, §7.1
type PaymentKind = 'cash'|'mortgage'|'installment30'|'installment50'|'installmentDkp'|'subsidized'|'tradein';
type Doc = { number: string; date: ISODate }; type Source = { title: string; url: string; asOf: ISODate };
type MediaRef = { src: string; w: number; h: number; alt: string; ai: boolean; shotAt?: ISODate };
type SubPricing = { basePpm: Rub; lambda: number; budget: [Rub, Rub] };

interface Company { name; legalName; inn: '0000000000'; phone; email; demo: true; salesOfficeIds: ID[];
  messengers: { kind: 'max'|'vk'|'telegram'; url }[]; agentProgram?: { commissionPct: XY; fixDays: number } }
interface SalesOffice { id; name; address; geo: XY; phone; projectIds: ID[]; showroom: boolean; parking: boolean;
  hours: { days; open; close }[] }
interface Poi { id; projectId; kind: 'school'|'kindergarten'|'clinic'|'shop'|'park'|'water'|'sport'|'transport';
  name; geo: XY; walkMin?: number; driveMin?: number; source: Source }
interface Project { id; slug; name; class: 'premium'|'business_plus'|'business'; formats: ('club'|'midrise'|'townhouse'|'roofHouse')[];
  locality; address; geo: XY; highway; kmFromMkad: number; phaseIds; poiIds; salesOfficeId; finishIds; serviceFeePpmMonth?: Rub;
  views: { sides: ViewId[]; horizonKm: Partial<Record<ViewId, number[]>> };
  pricing: { basePpm: Rub; lambda: number; areaAnchor: M2; areaSlope: number; corridor: [Rub, Rub]; budget: [Rub, Rub];
             townhouse?: SubPricing; roof?: SubPricing };
  feed: { yandexBuildingId?; cianJkId? }; usp: string[]; seo: { lead; text } }
interface Phase { id; projectId; n: number; buildingIds; contract: 'ddu'|'dkp'; state: BuildState; readyQuarter: Quarter;
  keysByDdu?: Quarter; builtYear: number; salesStart?: ISODate; programIds; sales: { free: number; reserved: number; closed: number };
  paymentDeltas: Partial<Record<PaymentKind, number>>; priceSteps?: { stage: 'start'|'frame'|'roof'|'commissioning'; date; pct: number }[] }
interface Declaration { id; number; url; date; developerLegalName; buildingIds; permit?: Doc; zos?: Doc; commissioning?: Doc;
  landRight?: { kind: 'own'|'lease'; regDate: ISODate }; escrowBank?: { name; license } }
interface Building { id; projectId; phaseId; n: number; name; kind: 'house'|'townhouseBlock'; floors: number; sectionIds;
  declarationId; structure; facade; ceilingClear: number; undergroundParking: boolean; masterplanPolygon: XY[];
  feed: { yandexHouseId?; cianHouseId?; avitoDevelopmentId? } }
interface Section { id; buildingId; n: number; floorFrom: number; floorTo: number; azimuthDeg: number; liftsPerSection: number; kSection: number;
  floorTemplates: { floors: XY; templateId: ID }[] }
interface FloorTemplate { id; outline: XY[]; positions: Position[] }
interface Position { pos: number; polygon: XY[]; layoutId; rotationDeg: 0|90|180|270; mirrored: boolean; facing: 'yard'|'street';
  views: ViewId[]; viewsFrom?: { floor: number; views: ViewId[] }[]; span?: { pos: number[]; floors?: 2 }; setback?: true; roof?: true }
interface ConstructionUpdate { id /* `${projectId}-${yyyy-mm}` */; projectId; date: ISODate; buildingIds; text; streamUrl?;
  stages: { buildingId; stage: 'pit'|'frame'|'roof'|'facade'|'engineering'|'finishing'|'landscaping'|'commissioning';
            progressPct: number; floorsDone?: number }[]; media: MediaRef[] }
interface NewsItem { id; slug; date; updatedAt; title; lead; body; kind: 'news'|'construction'|'sales'|'company';
  projectIds; promoId?; cover?: MediaRef }
interface DocumentItem { id; projectId; phaseId?; buildingId?; declarationId?; title; date;
  type: 'rns'|'declaration'|'zos'|'rve'|'land'|'ddu-sample'|'dkp-sample'|'report'|'other';
  file?: { url; bytes: number; mime: 'application/pdf' }; external? }

interface LotBase { id; number: number /* по ДДУ */; projectId; phaseId; buildingId; sectionId; floor: number;
  status: LotStatus; price: Rub; ppm: Rub; promoIds; updatedAt; vatRate: 0|0.22; priceExVat: Rub;
  priceOld?: Rub; priceOldFrom?: ISODate; priceHistory: { date; ppm: Rub }[];
  areaProject: M2; areaActual?: M2; cadastralNumber?: string; areaTolerancePct?: number }
interface Apartment extends LotBase { kind: 'apartment'; floorTo?: number; pos: number; layoutId; floorPlanId; mirrored: boolean;
  area: M2; areaLiving: M2; areaKitchen: M2; bedrooms: 0|1|2|3|4|5; roomsLegal: number|null; studio: boolean; openPlan: boolean; euro: boolean;
  outdoor?: { type: 'loggia'|'balcony'|'terrace'|'garden'; area: M2; k: number; use?: 'own'|'oss' }[];
  format: 'flat'|'penthouse'|'roofHouse'|'cityVilla'; bathrooms: { combined: number; separate: number; guestWc: number }; ceiling: number;
  views: ViewId[]; view: { side: ViewId; band: 'L'|'M'|'H'; horizonKm: number; openSectorDeg: number }; orientation: string[];
  features: Feature[]; finishId; finishOptions: ID[]; parkingIncluded?: number; storageId?; combinableWith?: ID[]; familyFit: boolean; itFit: boolean }
interface Townhouse extends LotBase { kind: 'townhouse'; layoutId; floorPlanId; area: M2; plotArea: M2; levels: 2|3;
  end: boolean; parkingOnPlot: number; features: Feature[] }
interface Commercial extends LotBase { kind: 'commercial'; area: M2; ceiling: number; entrance: 'street'|'street+yard'; wetPoint: boolean;
  hood: boolean; powerKw: number; glazingM: number; purposes: string[]; tenant?: { rentMonth: Rub; leaseUntil: ISODate; rentToPricePct: number } }
interface ParkingSpot extends LotBase { kind: 'parking'; level: number; type: 'standard'|'family'|'moto'; size: XY; evCharger: boolean }
interface StorageRoom extends LotBase { kind: 'storage'; level: number; area: M2 }
type Lot = Apartment | Townhouse | Commercial | ParkingSpot | StorageRoom;
interface Layout { id; code; title; family: LayoutFamily; bedrooms: number; roomsLegal: number|null; euro: boolean; levels: 1|2|3;
  areaNominal: M2; kLayout: string; features: Feature[]; plan: PlanGeometry[] }
interface FloorPlan { id /* 'oy-1k-44m' */; projectId; layoutId; slug; status: 'active'|'archived'; archivedAt? }
interface Finish { id; name; kind: 'none'|'prefinish'|'final'|'design'; ppmAdd: Rub }
interface FinanceProgram { id; kind: 'market'|'family'|'it'|'subsidized'|'matcapital'; title; enabled: boolean; rate?: number;
  rateTable?: { children: number; rate: number; limit: Rub }[]; rateIfOwnFundsGte50?: 6; onePerFamily?: true; totalLoanMax?: Rub; limit?: Rub;
  postSubsidy?: { afterMonths: 180; guaranteedAdd: 4; keyAddToday: 3|3.5 }; markupPct?: number; downMin: number;
  termYears: [1, 30]; psk: XY; lender: { name; license; conditionsUrl: string|null }; disclaimerId; source: Source }
// finance.json: { keyRate, marketRate, ndfl: {rate: 0.13, freeIncome: 160000}, insurance: {life: 0.004, property: 0.001}, programs }
interface Promo { id; slug; title; conditions; start; end; organizer; limit?: number; stackable: boolean;
  appliesTo: { phaseIds?; families?: LayoutFamily[]; features?: Feature[]; lotIds? };
  discount?: { type: 'percent'|'rub'|'fixPrice'; value: number; cap?: Rub } }
```

**Связи:** Project 1—N Phase 1—N Building 1—N Section; Building N—1 Declaration; FloorPlan = Layout × Project; Promo ↔ Lot — по `appliesTo`.

**Правила:**
- `area` = `areaActual` у ДКП и `areaProject` у ДДУ.
- По ДДУ перерасчёт при |Δ| > 1 м² [оценка]. Расторжение — при |Δ| > `areaTolerancePct` ≤ 5 % (ч. 1.1 ст. 9 214-ФЗ) [15].
- НДС: жильё — 0 (пп. 22 п. 3 ст. 149 НК); м/м, кладовые и коммерция — 22 % [юрист].

### 7.1. Гейты и инварианты

```
salesOpen(phase) = ∀ building: decl.permit && decl.landRight && decl.zos && decl.url && decl.date ≤ asOf
saleState = state === 'commissioned' ? 'built' : !salesOpen ? 'concept' : asOf < salesStart ? 'presale' : 'sale'
«в продаже» = status === 'free' && saleState ∈ {sale, built};   readyQuarter < asOf ⇒ state === 'commissioned'
```

| Состояние | Можно | Нельзя |
|---|---|---|
| `concept` (vl-2) | концепция, рендеры, подписка на новости компании, «Продажи откроются после получения РНС и публикации проектной декларации» | цены, «от X ₽», калькулятор, бронь, шахматка, лист ожидания, «старт продаж», «приоритет», лоты в JSON и фидах, `Offer` (ч. 8) [юрист, →01] |
| `presale` (vl-1 до 14.11) | цены, калькулятор, лист ожидания, «Старт продаж 14.11.2026» | бронь; счётчик «627 + 102 со старта» |
| `sale` | всё; строка ч. 7 со ссылкой на декларацию корпуса | — |
| `built` (sg, sl) | «Ключи сразу», ДКП, РВЭ, кадастровый номер, `installmentDkp` | эскроу, `installment30/50`, «проектная декларация», сроки сдачи |

**Тесты по `dist`:**
- В `main [data-phase-state=concept]` нет «₽», «%», «ставк», «ипотек», «платёж», «старт продаж», «бронь».
- В `built` нет `installment30` и «эскроу».
- Строка ч. 7 ведёт на `declarationId` лота.

**Инварианты сущностей:**
- Новый `ConstructionUpdate` бывает только у `unfinished`. У `commissioned` — архив с датами до РВЭ.
- `progressPct` по `(buildingId, stage)` не убывает.
- Даты ≤ `asOf`.
- У `concept` нет новостей `sales`.
- `rve` — только у `commissioned`.

## 8. Детерминированная генерация

**Вход:** `catalog.config.ts` (§3), `SEED = 20261101` (07), `finance.json`.
**Выход:** `src/data/catalog/*.json` в git. CI проверяет повтор: `git diff --exit-code`.

```
assertCapacity(project)                                         // §3.3
for building → section → floor → position (кроме поглощённых span):
  rnd = mulberry32(hash32(SEED + `${building}-${section}-${floor}-${pos}`)); layout = position.layoutId
  area = areaNominal + δ (−0,2…+0,2, шаг 0,1); комнаты × (area − Σoutdoor·k)/Σrooms, остаток — в крупнейшую
  views ∪ viewsFrom(floor); band по этажу; orientation = окна × (azimuthDeg + rotationDeg), mirrored: лево ↔ право
  ppm, price — §4.1; number — счётчик корпуса по ДДУ; id = `${zk}-k${k}-${number}`
корректор: тип отклонился > 2 п. п. → замена layoutId в шаблоне в пределах ёмкости
статусы: score = 0.4·floorNorm + 0.3·view + 0.3·popularity + 0.05·rnd; sold — лучшие, затем closed, reserved, free
коммерция — уличные позиции 1-го эт.; паркинг — ⌈квартиры × норма⌉; кладовые — шаблон подвала
```

| Очередь | Всего | free / reserved / closed / sold |
|---|---|---|
| sg-1 · sg-2 | 216 · 212 + 36 | 3/1/0/212 · 8+2 / 2+1 / 0 / 202+33 |
| sl-1 | 72 | 6/2/0/64 |
| tz-1 · tz-2 | 298 · 314 | 82/9/15/192 · 154/9/31/120 |
| oy-1 · oy-2 | 300 · 340 | 140/9/10/141 · 232/10/48/50 |
| vl-1 · vl-2 | 90 + 12 · 58 + 10 | 90+12 / 0 / 0 / 0 · 0/0/68/0 |

Свободно 627, вместе с vl-1 — 729; бронь 43. Счётчики на сайте только вычисляемые.

**Инварианты:**
1. Один сид — один sha256.
2. Количества и доли сходятся, `assertCapacity` проходит.
3. ppm и цена — в коридорах.
4. ppm растёт с этажом в стояке.
5. Σкомнат + Σoutdoor·k = area.
6. «От X ₽» = минимум.
7. `id` и URL уникальны.
8. Гейты §7.1.
9. Удаление корпуса не трогает другие лоты.
10. `priceOld` есть в `priceHistory` и выше `price`.

## 9. URL, клиентский JSON, фильтры

**URL — по 06 §3.1:**
- **Планировка** `/zhk/{zhk}/planirovki/{slug}/` индексируется. Slug строится по `roomsLegal` и не меняется: `1k-44m` (L03), `studiya-34m`, `dom-na-kryshe-204m`, `siti-villa-240m`.
- **H1 евроформата:** «Евродвушка 43,8 м² — спальня и кухня-гостиная». Тест: число комнат в URL, H1 и фиде = `roomsLegal`.
- **Лот** `/zhk/{zhk}/kvartira/k{korpus}-{nomer}/`: 200, canonical на планировку, вне sitemap, без `noindex`.
- **ТХ** — `taunhaus/t{nomer}/`, **коммерция** — `kommerciya/k{k}-p{n}/`. Паркинг и кладовые — в `<dialog>`.
- **≈ 772 страницы лотов** (free и reserved):
  - проданные — `<span>` в шахматке;
  - лот, проданный после публикации, 60 дней отдаёт 200 с плашкой «Продана», затем 301;
  - «ЖК сдан → 301» (06) понимаем как «распродан».

**`catalog.<hash>.json` v3:** ≈ 772 строки, ≈ 7 КБ br (у 07 600 строк — 5,9 КБ), immutable.

```json
{"v":3,"asOf":"2026-11-01",
 "dict":{"b":[["oy-k1","oy",1,"2027-Q4",0],"…"],"fp":["oy-1k-44m","…"],"fin":["none","prefinish","final","design"],
         "vw":["water","valley","forest","ravine","park","meadow","yard","street"],"ft":["terrace","…"]},
 "cols":["b","n","s","f","fp","bed","a10","price","po","st","fin","vw","ft"],
 "rows":[[0,145,1,7,2,1,438,14410200,0,0,2,72,0]]}
```

- `dict.b[i]` = `[id, проект, корпус, readyQuarter, saleState]`, поэтому колонки `p`, `ready`, `ps` не нужны.
- `vw` и `ft` — битовые маски: 72 = `ravine` | `yard`.
- `po` — `priceOld`.
- Ключ строки — `(b, n)`.

**Загрузка:**
- SSR — 24 карточки.
- JSON — по `pointerdown`/`focusin` у фильтров, IntersectionObserver у «Показать ещё» или в idle через 3 с.
- **Ссылка с фильтром** (`location.search`):
  - инлайн-скрипт в `<head>` ставит `<link rel=preload as=fetch fetchpriority=high>` и класс `is-filtering`;
  - SSR-список скрыт через `visibility`, `min-height` зарезервирована;
  - отфильтрованный список встаёт на его место;
  - ширина счётчика фиксирована;
  - CLS 0 и в CrUX.

**Шахматка** — SSR по корпусу. Самый большой корпус — 146 квартир. P2 — «Статус ⇄ ₽/м²» на CSS (`color-mix()`), значение подписано.

**Фильтры:**
- проект, корпус, спальни, цена ⇄ платёж, площадь, этаж, срок, отделка;
- вид и «Вид дальше 5 км»;
- 17 признаков;
- «В лимите семейной», «IT-ипотека».

На 1 000 строк фильтры работают < 2 мс. Избранное — `localStorage` в try/catch.

## 10. Планировки

### 10.1. 43 планировки (с зеркалами ≈ 75)

Площадь приведённая (лоджия × 0,5, терраса × 0,3); сад и участок — отдельно.

| ЖК | Планировки (код — тип, м²; «+» — терраса или сад) |
|---|---|
| ОЯ и ТЗ | L03 1С 43,8, гардеробная, кладовая, лоджия (эталон) · L04 1С 48, угловая · L05 2С 62, 2 санузла · L06 2С 68, угловая · L08 3С 86, мастер · L09 4С 104, кабинет · L10 2С 64 + патио 30 |
| ОЯ | L01 евро-студия 34 · L07 3С 78, кухня-гостиная 22 · L11 3С 92 + 24 · L12 4С 118 + 30 |
| ТЗ | L02 евро-студия 36 · L13 2С 72 на воду · L14 3С 98, сквозная · L15 2С 76 + 22 · L16 3С 110 + 40 · L17 ПХ 186 + 60, 3,2 м |
| СГ | L18 1С 46 · L19 2С 64 · L20 3С 96, постирочная · L21 3С 112, сквозная, кухня отдельно · L22 2С 80 + сад 50 · L23 3С 104 + 30 · L24 4С 148 + 40 · T01 ТХ 172 + 1,5 сотки · T02 торцевой 236 + 3 сотки |
| СЛ | L25 2С 92, гостевой санузел · L26 3С 146, мастер-блок · L27 4С 182, 2 мастер-спальни · L28 3С 156 + сад 120 · L29 ПХ 248 + 96, 4,2 м, камин · L30 ПХ в 2 уровня 318 + 140, лифт в квартиру |
| ВЛ | L31 2С 64 + 12 · L32 2С 82 + сад 60 · L33 3С 108 + 18 · L34 3С 126 + сад 90 · L35 4С 168 + 40 · L36 4С 246 + 90, угловая · **L37 сити-вилла в 2 уровня 240 + сад 100, вход с улицы, 3,6 м** · L38 ДнК 204 + 80 · L39 ДнК 316 + 150, угловой, лифт в дом · T03 ТХ 196 + 3 сотки · T04 торцевой 284 + 5 соток |

`FloorPlan` = 43 + 7 общих для ОЯ и ТЗ = **50 страниц**, у каждой PDF «Планировка и цены» (P2).

### 10.2. `PlanGeometry` (мм, ось Y вниз, прямые углы)

```ts
interface PlanGeometry { level: 1|2|3; outline: XY[];                  // внешняя грань стен
  rooms: { id: string; type: RoomType; name: string; poly: XY[]; area: M2 }[];
  openings: { type: 'door'|'doorway'|'slide'|'entry'|'window'|'panoramic'|'balconyDoor';
              at: XY; axis: 'h'|'v'; w: number; hinge?: 'start'|'end'; into?: string }[];
  outdoor?: { type: 'loggia'|'balcony'|'terrace'|'garden'; poly: XY[]; area: M2; k: number }[];
  bearing?: [number, number, number, number][]; stairs?: { poly: XY[]; dir: 'up'|'down' }[];
  columns?: [number, number, number, number][]; furniture: { sym: string; x: number; y: number; r?: 0|90|180|270 }[];
  dims?: { a: XY; b: XY; off: number }[] }
```

**Север.** Поля `north` нет. Роза поворачивается на `−(azimuthDeg + rotationDeg)`, у `mirrored` знак меняется. Так же выводится `orientation` лота; тест сверяет её с окнами.

**Эталон L03** (`fixtures/L03.json`, без изменений; ревьюер сверил shoelace). Контур 8 700 × 5 800, стены 250, перегородки 100. Комнаты (x1, y1, x2, y2):
- КГ 250, 250, 5 050, 3 750 = 16,80; спальня 5 150, 250, 8 450, 3 750 = 11,55;
- санузел 250, 3 850, 2 350, 5 550 = 3,57; прихожая 2 450, 3 850, 6 050, 5 550 = 6,12;
- кладовая 6 150, 3 850, 7 150, 5 550 = 1,70; гардеробная 7 250, 3 850, 8 450, 5 550 = 2,04;
- лоджия 5 250, −1 300, 8 350, 0 = 4,03 × 0,5. Итого **43,8 м²**.

Проёмы:
- вход (4 200, 5 675) 900; проём КГ (3 300, 3 800) 900;
- двери 700: (5 600, 3 800), (7 850, 3 800), (2 400, 4 700); дверь 600: (6 100, 4 700);
- окна (2 650, 125) 3 000 панорама, (5 800, 125) 900 балконная дверь, (7 500, 125) 1 200.

### 10.3. Рендер на сборке (`lib/plan-svg.ts`, без JS)

**Слои:**
1. Заливки — токенами.
2. Стены — один `<path fill-rule="evenodd">`, `bearing` — штриховкой.
3. Проёмы: дуга двери к `into`; окно — 3 линии.
4. Мебель — `<use>` из спрайта.
5. Подписи — от 12 px при 320 px. Если подпись + 8 px шире комнаты, ставим номер-маркер, а строку выносим в `<table>` экспликации. Пример L03 при 320 px: санузел 77 px против ≈ 90 px подписи, кладовая 37, гардеробная 44 → маркеры 1–3.
6. Размеры и роза.

**Вывод:**
- зеркало — `scale(-1,1)`, текст отдельным слоем;
- миниатюра 2–4 КБ, `<img width height alt>`;
- полный план — `<svg role="img">` с `<title>`;
- у двухуровневых, ТХ и ДнК — табы;
- для фидов — PNG ≥ 1 200 px.

**Тесты (L03 проходит):**
- `|area − shoelace|` ≤ 0,01 м²;
- комнаты не пересекаются;
- зазоры — 250 и 100 мм;
- проём — на стене между помещениями;
- окна — на наружных стенах, у жилых комнат и кухни есть окно (СП 54);
- мебель — внутри комнаты;
- bbox подписей не пересекаются (320 и 1440 px).

## 11. Маппинг в фиды

| Поле | Правило | Ист. |
|---|---|---|
| `building-state` | `unfinished`, `constructed → built` (не сдан), `commissioned → hand-over`; прошедший `readyQuarter` → `hand-over` | [12] |
| `deal-status` | ДДУ → «214ФЗ» (06); ДКП → «продажа от застройщика» | [12] |
| `renovation` | `none` → «без отделки», `prefinish` → «предчистовая», `final` → «чистовая», `design` → «под ключ» | [12] |
| `rooms` | `= roomsLegal`; у студии нет, `studio = true`; `open-plan` со `studio` не ставим | [12] |
| Отбор | только `free` в `sale` и `built`; без ID корпуса фида нет | — |
| Картинки | план — первым `<image tag="plan">`; в YRL Директа — без `tag` (06) | [12] |
| Категории | ДнК и сити-вилла — «квартира»; ТХ — «дом с участком», `house-type` «таунхаус» | 06 |

## 12. Решения для SPEC

1. Ассортимент §3 (= 01) с `assertCapacity`; апартаментов нет; площадь по 854/пр.
2. Цена §4.1, 10 фикстур. «От X ₽» и «N в продаже» — на сборке (ст. 5 38-ФЗ).
3. `paymentDeltas` — в `Phase`; субсидия выключена. `finance.json` — с `source` и `asOf`.
4. `<mortgage-calc>`, 20 тестов. Контракт `[data-disclosure]`, QA по площади, один док.
5. Модель §7 + zod, гейты §7.1, генератор §8, URL и JSON v3 §9, планировки §10, фиды §11.
6. Коммерция: НДС 22 % ([13], [юрист]), без окупаемости.
7. P2: «Агентам», 50 PDF, стоимость владения, «Продам позже», тепловая карта.

## 13. Открытые вопросы и риски

1. **Семейная.** «КС + 3» или «+ 3,5» — справочно. Маткапитал в «≥ 50 % своих» — [проверить].
2. **Рассрочка:**
   - закон (ориентир 09.2027) может сделать скидку скрытой ценой;
   - ДКП с залогом — [юрист].
3. **ВЛ.** Без РНС, ЗОС или земли к 14.11 очередь остаётся `concept`: −102 лота.
4. **Соседям:**
   - 01 — СЛ К1 в 3 секции; у vl-2 вместо листа ожидания — подписка;
   - 03 — убрать платёж из карточек;
   - 06 — slug, `kommerciya/`, `deal-status`, `tag="plan"`;
   - 07 — JSON v3.
5. **Оценки:** паркинг, коммерция, страхование, эксплуатация, НДС по ДДУ. Ставки меняются (ЦБ — 18.12.2026). Нужна плашка «Демо».
6. **Проверка источников.** Веб-поиск на прогоне исчерпан. Новое проверено через WebFetch: [3], [10], [12], [14], [15].

## 14. Журнал ревью

**Раунд 1:** принято всё (портфель, canonical без `noindex`, семейная, ПСК, URL, фикстуры, `Declaration`, ЗОС, фиды, L03).

### Журнал ревью (раунд 2)

| # | Решение |
|---|---|
| Сверх ревью | **Синхронизация с 01 ред. 2:** ОЯ бизнес 640 кв., ТЗ 300–390, ВЛ 390–560 и 6 ДнК, 627 + 102. Пересчитаны корпуса, доли, цена, фикстуры, тесты №9–14, цели. Найдено противоречие 01 по СЛ |
| P1-1 | **Принято:** NPV, НДФЛ, «выше 13,6 %»; числа ревьюера сверены скриптом |
| P1-2 | **Принято с изменением:** сводка — 4 строки, 88 px. В 3 строки не входит: «кредитор + Изучите…» ≈ 420 px при 328. Блок — карточка результата; в выдаче платёж только в полосе раскрытия |
| P1-3 | **Частично.** Отклонено «ДКП → прямая продажа»: по [12] это продажа не от застройщика, а у нас продаёт СЗ |
| P1-4 | **С поправкой:** доли ВЛ по 01 ред. 2 — 26/28/20/22/4. Проверка ёмкости поймала и ТЗ: терраса 16 % > 57 мест → 11 % + уступы |
| P1-5, 6 | **Принято** |
| P2-1…17, 20–24 | **Принято:** субсидия 13 % [3]; горизонт 5/22 мес.; URL 06; `priceOld`; акции от `asOf`; concept без продаж; маркеры SVG; L37; НДС в `LotBase`; ОСС; кадастр; preload; маски; срок 1–30; IT; НИС; страхование; без `paybackYears`. P2-8 — вариант `1k-44m` (схема 03) |
| P2-18, 19 | **Закрыто 01:** ТЗ +30, ОЯ — бизнес, 2,9–3,0 м |
| Смелые 1, 3, 5 | **P2** |
| Смелое 2 | **P3:** без тени соседних корпусов часы солнца недостоверны |
| Смелое 4 | **Отклонено:** «все цены открыты» (01 §7.6), YRL требует `price`. Вместо этого у ≈ 33 лотов дороже 80 млн — «Закрытый показ» |

## Источники

1. КС 23.10.2026: https://bankiros.ru/news/klyuchevuyu-stavku-sohranili-na-urovne-14-23-oktyabrya-chego-dalshe-zhdat-ot-cb-22788
2. ДОМ.РФ, ставки 28.10.2026: https://xn--h1alcedd.xn--d1aqf.xn--p1ai/news/obzor-stavok-po-ipoteke-v-bankakh-na-28-oktyabrya-2026-goda/
3. Т—Ж, субсидии, 12.09.2026: https://t-j.ru/ipoteka-developers/
4. Маткапитал: https://www.rbc.ru/life/news/69ba3abc9a79474f38cf830b
5. Эскроу, 30 млн: https://realty.rbc.ru/news/6a10243b9a79476e4a30ac6a
6. Семейная с 01.10.2026: https://xn--h1alcedd.xn--d1aqf.xn--p1ai/news/chto-izmenitsya-v-semeynoy-ipoteke-s-1-oktyabrya-2026-goda/
7. IT-ипотека: https://www.sravni.ru/text/it-ipoteka-pravila/
8. ЦБ о рассрочке: https://eanews.ru/rossiya/20260917114937/tsb-predlozhil-ogranichit-rassrochku-na-kvartiry-tremya-godami
9. Законопроект о рассрочке: https://realty.rbc.ru/news/6a85bace9a7947f8cb0bf01b
10. 38-ФЗ, ст. 28: https://www.consultant.ru/document/cons_doc_LAW_58968/0021818db8b93ae5fbd38076074a7182e157186c/
11. ФАС, «0,1 %»: https://pravo.ru/news/254501/
12. Яндекс, фид новостроек: https://yandex.ru/support/realty/ru/requirements/requirements-sale-new
13. ФНС, НДС: https://www.nalog.gov.ru/rn77/taxation/taxes/nds/
14. ЦБ, ключевая ставка: https://www.cbr.ru/hd_base/KeyRate/
15. 214-ФЗ, ст. 9: https://www.consultant.ru/document/cons_doc_LAW_51038/ec477af1fa0c9ca283f1c6b7e9262650fdc94940/
