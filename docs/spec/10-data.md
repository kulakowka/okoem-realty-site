# 10-data — данные, генератор каталога, калькуляторы, планировки

> **Модуль SPEC v1.1, 01.11.2026.** Детализирует ядро (D2–D3, D6–D25, D47–D48, D50–D54, D63, D65–D67, D75, D81–D82, D85, D90, D92–D96, D100, D104; §2; §3 п. 3–4, 10–11; §6.6; §7.3 А). Ядро главнее; имена, пути и сигнатуры §7.3 здесь не повторяются. Числа — вывод прототипа генератора `docs/spec/10-data-proto/` (`node gen.mjs`, `node landings.mjs`: шаблоны, штуки, доли, цены, статусы, посадочные; не код сайта), это эталоны тестов. Без пометки P1/P2 — **MVP**. Вопросы к ядру — §10.30, журнал ревью — §10.31.

---

## 10.1 Файлы и конвейер

| Файл | Зона | § |
|---|---|---|
| `src/data/projects.yaml` — легенда, 5 ЖК, 9 очередей, СЗ, декларации, ранние очереди, паркинг, кладовые, стройка, POI | data | 10.4, 10.21, 10.24 |
| `src/data/catalog.config.ts` — `SEED`, 43 планировки, корпуса, секции, 21 шаблон этажей, коммерция | data | 10.5–10.8 |
| `src/data/catalog/{sg,sl,tz,oy,vl}.json`, `manifest.json` — все лоты (генератор, в git) | data | 10.13 |
| `src/data/{offers.yaml,documents.json,market.json,company.ts}` | data | 10.19, 10.20, 10.16, 10.23 |
| `src/data/mortgage-programs.json` (схема — здесь) · `src/lib/{mortgage,psk,installment}.ts` | buy | 10.17, 10.18 |
| `src/data/plans/{id}.json`, `plans/overrides/{id}.json`, `plans/derived.json`, `src/data/{genplan,location}/*.json`, `scripts/plans/{scaffold,derive}.mjs` | plans | 10.7, 10.24 |
| `src/types/catalog.ts` (zod, `contracts-v1`) · `src/lib/catalog/{load,schema,indexes,status}.ts` · `src/lib/pricing.ts` | data | 10.26 |
| `scripts/catalog/{generate,client,rng}.mjs` · `scripts/docs/make-pdf.mjs` · `src/.generated/**` · `src/pages/feeds/**` | data | 10.10, 10.14, 10.20, 10.25 |
| `src/lib/legend.ts` · `site/seo/{landings.json,epoch.lock}` | core | 10.3, 10.8 |

**Конвейер:** YAML + config + `plans/derived.json` → `generate.mjs` (время anchor) → `catalog/*.json` (CI `git diff --exit-code`) → `load.ts` (zod `.strict()`, сдвиг дат, производные, инварианты — иначе сборка падает) → страницы, фиды, `client.mjs` → `src/.generated/catalog.json` → `/_astro/catalog.<hash>.json` (D18). TS-данные — стираемый синтаксис (Node 24 без сборки), YAML — `yaml` 2.x. Литералов легенды в шаблонах нет.

## 10.2 Общие типы и id

```ts
type ID = string; type ISODate = string /* YYYY-MM-DD, МСК */; type Quarter = `${number}-Q${1|2|3|4}`; type Rub = number; type M2 = number;
type XY = [number, number]; type ProjectId = 'sg'|'sl'|'tz'|'oy'|'vl'; type Band = 'low'|'mid'|'high'|'roof'; type Side = 'T'|'R'|'B'|'L';
type SaleState = 'concept'|'presale'|'sale'|'built'; type BuildState = 'unfinished'|'constructed'|'commissioned';
type LotStatus = 'free'|'reserved'|'sold'|'closed'; type FinishId = 'none'|'prefinish'|'final'|'design';
type ViewId = 'water'|'valley'|'forest'|'ravine'|'park'|'meadow'|'yard'|'street';  // порядок = биты JSON
type Feature = 'terrace'|'garden'|'twoLevel'|'penthouse'|'fireplace'|'masterBedroom'|'walkInCloset'|'laundry'|'twoBaths'
  |'guestWc'|'study'|'cornerGlazing'|'windowsTwoSides'|'highCeiling'|'kitchenSeparate'|'privateEntrance'|'storageIncluded';
type Source = { title: string; url?: string; asOf: ISODate; method?: string };
// src/types/catalog.ts: схема = z.object({...}).strict(), тип = z.infer; даты легенды — брендированные, их сдвигает load.ts (§10.3)
export const legendDate = () => z.string().regex(/^\d{4}-\d{2}-\d{2}$/).brand<'LegendDate'>();   // + legendQuarter, legendMonth, legendYear
export const Lot = z.discriminatedUnion('kind', [ApartmentLot, TownhouseLot, CommercialLot]);       // §10.13
```

`id`: ЖК `oy`; очередь `oy-2`; корпус `oy-k5`; блок ТХ `sg-t3`; секция `oy-k5-s1`; квартира `oy-k5-145`; ТХ `sg-t3-2`; коммерция `tz-k4-p2`; планировка `L03`, `T01`; `FloorPlan` `oy-2e-44m`; шаблон этажей `oy-e`. Номер квартиры — сквозной в корпусе: секции ↑, этажи снизу вверх (кровля последней), `pos` ↑; двухуровневая — по нижнему этажу; ТХ — номер в блоке. URL — только `lib/routes.ts`; числа — `Intl.NumberFormat('ru-RU')`, площадь 0,1 м², ppm кратен 100.

## 10.3 Время легенды — `lib/legend.ts` (core)

`ANCHOR = '2026-11-01'`; `epoch()` — env `LEGEND_EPOCH` (`process.env`, не `astro:env`: модуль импортируют и Astro, и prebuild); пусто → в `open`/`prod` `site/seo/epoch.lock`, иначе `ANCHOR` (сдвига нет: `verify`, зоны, тесты); `deploy-demo` в `closed` ставит сегодня по МСК (D7). `deltaDays = epoch − ANCHOR`; `d(iso)` + Δ дней; `m('YYYY-MM')` — месяц `d('YYYY-MM-15')`; `q(qq)` + round(Δ/91) кварталов; `y(year)` + floor(Δ/365); `asOf() = epoch()`. Сдвигает только `load.ts` (zod-`transform` полей `legend*()` данных и фронтматтера); `market.json`, `mortgage-programs.json` не сдвигаются. Год в номере документа — токен `{Y}` (год сдвинутой `date`). В Markdown, title, h1, description даты легенды — токены `{{d 2026-11-14}}`, `{{m 2026-10}}`, `{{q 2027-Q2}}`, `{{y 2011}}` (`[legend-words]`, D105), в слагах их нет. Тесты: Δ 92 (`2027-02-01`) → `d('2026-11-14') = '2027-02-14'`, `m('2026-10') = '2027-01'`, `q('2027-Q2') = '2027-Q3'`, `y(2011) = 2011`; Δ 400 → `y(2011) = 2012`; Δ 0 — тождество.

## 10.4 `projects.yaml`

### 10.4.1 Схема (zod 1:1, `.strict()`)

```ts
interface Root { legend: { anchor: '2026-11-01'; seed: 20261101; priceScenario: 'a'|'b' /* b выключен, D71 */ };
  early: { queues: { id; name; city; year /* legendYear */; units; m2; rve: { number; date }; keysByDdu: Quarter; keysFact: Quarter }[] };
  developers: { id: ID; legalName; inn; ogrn }[] /* нули, D32 */; declarations: Declaration[]; projects: Project[] }
interface Declaration { id; projectId; developerId; phaseIds: ID[]; commercialName; rns: { number; date }; declaration: { date; url };
  zos: { date }; land: { kind: 'own'|'lease'; date }; escrowBank?: { name; license } /* нет → company.bank */ }
interface Project { id: ProjectId; slug; name; class: 'business'|'business_plus'|'premium'; formats: ('club'|'midrise'|'townhouse'|'roofHouse')[];
  locality /* «г. о. Истра» — карточки, фиды */; address; highway; kmFromMkad; minsToMkad: { am; pm; method }; usp: string[]; ukTariff: [Rub, Rub];
  classSpec: Record<string, string|number> /* 01 §5.4 */; finish: { base: FinishId; upgrades: { id: FinishId; ppmAdd: Rub }[] };
  pricing: { base; lambda; areaAnchor?; areaSlope?; corridor: [Rub, Rub]; budget: [Rub, Rub]; townhouse?: Sub; roof?: Sub };  // Sub = {base, lambda, corridor, budget}
  views: { azimuthDeg /* фасад T */; sides: Record<Side, ViewId>; sectorDeg: [number, number]; horizonKm: Partial<Record<ViewId, number[]>>; near: Partial<Record<ViewId, string>> };
  seo: { place: { prep /* ≤ 20 */; text /* ≤ 60 */ }; okrug };  feed: { yandexBuildingId: string /* демо '0' */ };
  developerId; salesOfficeId; phases: Phase[]; poi: Poi[]; construction: ConstructionUpdate[] }
interface Phase { id; n; state: BuildState; contract: 'ddu'|'dkp'|null; readyQuarter: Quarter; keysByDdu?; keysFact?; salesStart?: ISODate;
  declarationId?; rve?: { number; date } /* разрешение на ввод */; sales: { free; reserved; closed } /* sold = остаток */; salesTh?: Phase['sales'];
  priceSteps: { date; pct }[]; installment: { downMinPct; maxMonths: number|'auto' } | null;
  parking: { count; free; priceFrom?; priceTo? }; storage: { count; free; areaFrom?; areaTo?; priceFrom?; priceTo? } }  // агрегаты, D25
```

### 10.4.2 Данные (даты — anchor)

`developers`: `gk` ООО «ГК „Окоём“» — оператор ПДн, агент застройщиков (сайт и офис продаж, D81); `sz-sg` ООО «СЗ „Окоём Гряда“», `sz-sl` «…Липы», `sz-tz` «…Затон», `sz-oy` «…Яр», `sz-vl` «…Луг» — стороны ДДУ и ДКП; `uk` ООО «Окоём Сервис»; `inn` `0000000000`, `ogrn` `0000000000000`.

**Ранние очереди** (D100; доказательство «Ключи по 9 из 9…», таблица `#sdannye`): Σ 610 квартир, 48 000 м².

| id | name · city | year · units · m² | `rve` | keysByDdu · keysFact |
|---|---|---|---|---|
| e1 | «Дом на Речной» · Красногорск | 2014 · 74 · 5 800 | `50-00-000011-{Y}` · 2014-10-15 | 2014-Q4 · 2014-Q4 |
| e2 | «Дом у пруда» · Красногорск | 2015 · 96 · 7 500 | `…012-{Y}` · 2015-08-20 | 2015-Q4 · 2015-Q3 |
| e3 | «Дом на Лесной» · Нахабино | 2016 · 104 · 8 200 | `…013-{Y}` · 2016-11-10 | 2016-Q4 · 2016-Q4 |
| e4 | «Дом на Школьной» · Дедовск | 2017 · 112 · 8 800 | `…014-{Y}` · 2017-10-25 | 2017-Q4 · 2017-Q4 |
| e5 | «Дом на Садовой» · Истра | 2018 · 108 · 8 500 | `…015-{Y}` · 2018-08-30 | 2018-Q4 · 2018-Q3 |
| e6 | «Дом у парка» · Красногорск | 2019 · 116 · 9 200 | `…016-{Y}` · 2019-11-15 | 2019-Q4 · 2019-Q4 |

| Декларация | Очереди · СЗ | РНС | Декларация · ЗОС · земля |
|---|---|---|---|
| `tz-decl` | tz-1, tz-2 · sz-tz | `50-00-000001-{Y}`, 2024-03-18 | 2024-03-22 · 2024-04-12 · own 2023-11-20 |
| `oy-decl` | oy-1, oy-2 · sz-oy | `50-00-000002-{Y}`, 2025-06-10 | 2025-06-16 · 2025-07-04 · lease 2024-12-10 |
| `vl1-decl` | vl-1 · sz-vl | `50-00-000003-{Y}`, 2026-10-02 | 2026-10-06 · 2026-10-27 · own 2026-03-02 |

`commercialName` = имя ЖК, `declaration.url` = `https://xn--80az8a.xn--d1aqf.xn--p1ai/`, `escrowBank` не задан.

**ЖК** (`classSpec` — 01 §5.4; `salesOfficeId` — `office-{zk}`, у sg и sl `office-main`; `pricing` — §10.9; `corridor`, `budget` — SPEC §2.2 Б; `feed.yandexBuildingId: '0'`):

| Ключ | `sg` | `sl` | `tz` | `oy` | `vl` |
|---|---|---|---|---|---|
| slug · class · formats | `sosnovaya-gryada` · business_plus · club, townhouse | `starye-lipy` · premium · club | `tihiy-zaton` · business_plus · midrise | `olhovyy-yar` · business · midrise | `vysokiy-lug` · premium · club, roofHouse, townhouse |
| locality · км · мин | г. о. Истра · 27 · 30/40 | Одинцовский г. о. · 14 · 30/45 | Мытищинский г. о. · 26 · 35/50 | Наро-Фоминский г. о., Апрелевка · 24 · 35/50 | Одинцовский г. о., Звенигород · 46 · 45/60 |
| highway · ukTariff | Новорижское · 85–110 | Рублёво-Успенское · 160–220 | Дмитровское · 85–110 | Киевское · 65–75 | Звенигородское · 160–220 |
| finish | final | none; design +95 000 | prefinish; final +30 000 | final | prefinish; final +28 000, design +85 000 |
| views: азимут T · T/R/B/L · сектор | 110 · forest/yard/yard/yard · 60–90 | 135 · park/yard/yard/yard · 90–140 | 120 · water/forest/yard/street · 120–180 | 160 · ravine/park/yard/street · 90–150 | 150 · valley/yard/yard/meadow · 150–220 |
| horizonKm | forest [0.04, 0.6]; yard [0.05, 0.05] | park [0.03, 1.8]; yard [0.04, 0.04] | water [1.4, 4, 7]; forest [0.06, 0.8, 2.5]; yard [0.05, 0.05, 0.06]; street [0.1, 0.3, 0.8] | ravine [0.06, 1.5, 3]; park [0.05, 0.6, 1.2]; yard [0.05, 0.05, 0.06]; street [0.1, 0.3, 0.6] | valley [8, 12, 14]; meadow [0.4, 1.2, 14]; yard [0.05, 0.06] |
| near | forest «Сосны в {m} метрах» | park «Липы в {m} метрах» | water «Вода в {m} метрах»; forest «Лес в {m} метрах» | ravine «Овраг в {m} метрах»; park «Парк в {m} метрах» | meadow «Луг в {m} метрах» |
| seo.place: prep / text | на Новорижском шоссе / у соснового бора в Истринском округе | на Рублёвке / у липового парка в Одинцовском округе | на Дмитровском шоссе / у Пестовского водохранилища в Мытищинском округе | в Апрелевке / у лесного оврага в Апрелевке | в Звенигороде / на берегу Москвы-реки в Звенигороде |
| seo.okrug | городской округ Истра | Одинцовский городской округ | городской округ Мытищи | Наро-Фоминский городской округ | Одинцовский городской округ |

Азимуты сторон (T; R = T + 90°; B; L) = 90 §90.3 (D66). `address` — «{шоссе}, {км} км, квартал «{ЖК}»»; `usp` — §2.2 А; `minsToMkad.method` — «Яндекс Карты, вт–чт, медиана 4 недель, 7:30 и 19:00 (оценка)». `seo` читает только `meta()` (50): T03, T05, T07, T12 (D94 п. 4).

**Очереди** (`priceSteps` tz-1/tz-2: 2026-06-07 +1,5; 2026-10-04 +1,0; oy-1/oy-2: 2026-06-07 +2,0; 2026-09-13 +1,5; у остальных пусто):

| Очередь | state · contract | ready · keysByDdu · keysFact | salesStart · документ | sales free/res/closed | installment | parking count/free · ₽ | storage count/free · м² · ₽ |
|---|---|---|---|---|---|---|---|
| sg-1 | commissioned · dkp | 2022-Q4 · 2023-Q1 · 2022-Q4 | 2020-06-01 · `rve` `50-00-000101-{Y}` 2022-12-20 | 3/1/0 | null | 200/6 · 1,6–2,2 млн | 30/5 · 3,5–7,0 · 525 000–1 260 000 |
| sg-2 | то же | 2024-Q3 · 2024-Q4 · 2024-Q3 | 2021-09-01 · `rve` `…102-{Y}` 2024-09-10 | 8/2/0; ТХ 2/1/0 | null | 230/18 · то же | 30/7 · то же |
| sl-1 | то же | 2025-Q4 · 2026-Q1 · 2025-Q4 | 2023-03-01 · `rve` `…103-{Y}` 2025-11-20 | 6/2/0 | null | 144/8 · 4,2–5,6 млн | 40/6 · 4,0–9,0 · 1 000 000–2 700 000 |
| tz-1 | unfinished · ddu | 2027-Q2 · 2027-Q3 | 2024-04-20 · `tz-decl` | 82/9/15 | 30 % · auto | 240/130 · 1,7–2,4 млн | 120/70 · 3,2–7,8 · 512 000–1 482 000 |
| tz-2 | то же | 2027-Q4 · 2028-Q1 | 2024-04-20 · `tz-decl` | 154/9/31 | 30 % · auto | 250/160 · то же | 140/100 · то же |
| oy-1 | то же | 2027-Q4 · 2028-Q1 | 2025-07-10 · `oy-decl` | 140/9/10 | 30 % · auto | 220/80 · 1,3–1,8 млн | 110/50 · 3,0–7,0 · 360 000–1 050 000 |
| oy-2 | то же | 2028-Q3 · 2028-Q4 | 2025-07-10 · `oy-decl` | 232/10/48 | 30 % · auto | 230/120 · то же | 130/90 · то же |
| vl-1 | то же | 2028-Q4 · 2029-Q1 | **2026-11-14** · `vl1-decl` | 90/0/0; ТХ 12/0/0 | null | 128/128 · 2,6–3,4 млн | 72/72 · 4,0–9,0 · 800 000–2 160 000 |
| vl-2 | unfinished · null | 2029-Q3 | — | 0/0/58; ТХ 0/0/10 | null | 94/0 | 0/0 |

Рассрочка — только `sale` (D50); у `built` — текст «Условия рассрочки по ДКП — у менеджера» (70).

---

## 10.5 `catalog.config.ts` — корпуса, секции, шаблоны этажей

```ts
export const SEED = 20261101, HIGH_CEILING_M = 3.15;
interface Building { id; projectId; phaseId; n; name /* «Корпус 4», «Дом 3», «Блок Т2» */; kind: 'house'|'townhouseBlock'; floors; ceiling;
  azimuthDeg? /* нет → Project.views.azimuthDeg */; views?: Partial<Record<Side, ViewId | [ViewId, number, ViewId]>>;
  units?: ID[] /* блок ТХ: планировки по номерам */; feed: { yandexHouseId: string /* демо '0' */ } }
interface Section { id; buildingId; n; templateId; kSection /* 0,98…1,02 */ }
interface FloorTemplate { id; first: string; typ: string; sb?: string; top: string; roof?: string }  // 'L04TL L03T …', pos = порядок
```

1. **Этажи** (n): `first` — 1; `typ` — 2…n−1 (ТЗ 2…n−2); `sb` — ТЗ, n−1 (2 позиции уступа с террасой); `top` — n; `roof` — ВЛ, n+1 (ДнК, этажность не меняет). **Стояк = `pos`:** на типовых этажах `pos` несёт одну планировку. Шаблон этажей — стек секции; их **21** (≤ 24, SPEC §5), рисует `<FloorScheme>` (plans).
2. **Позиция** `L04TL` — планировка и фасады секции с её окнами: T (азимут корпуса), R (+90°), B, L. `placement(win, at)` → `{mirrored, rotationDeg}` — первая пара (зеркало L↔R, поворот по часовой) из (нет, 0) · (да, 0) · (нет, 180) · (да, 180) · (нет, 90) · (да, 90) · (нет, 270) · (да, 270), при которой `win` = `at`; нет — ошибка. Планы `{-m}` — у 15: L04, L06, L12, L17, L24–L26, L28, L29, L33–L36, T02, T04.
3. **Виды и румбы:** `views` — уникальные `building.views[s] ?? project.views.sides[s]` по буквам `at` (форма `[ниже, с этажа N, выше]`: задний ряд ТЗ и ОЯ видит воду и овраг с 7-го этажа); `orientation` — румбы азимутов сторон.

**Шаблоны этажей** (снимок прототипа; штуки планировок — их вывод, §10.6):

| Шаблон | Секции | Этаж 1 | Типовой | `sb` | Верхний | Кровля |
|---|---|---|---|---|---|---|
| `sg-a` | k1–k8, k13, k14 | L22T L22T L19T L22B L22B L20B | L21TB L19T L18T L19T L20B L18B L19B | — | L24TL L23T L23T L24TR L24BR L23B L23B | — |
| `sg-b` | k9–k12 | L22T L22T L18T L20B L22B L19B | L21TB L21TB L19T L18T L19T L20B L19B L19B | — | L24TL L23T L23T L24TR L23B L23B | — |
| `sl-a` | k1·1 | L28TL L28TR | L25TL L26TR L27RBL | — | L30TRB | — |
| `sl-b` | k1·2, k1·3 | как `sl-a` | L26TL L26TR L27RBL | — | как `sl-a` | — |
| `sl-c` | k2·1 | L28TL L28TR L27RBL | как `sl-a` | — | L29TRB | — |
| `sl-d` | k2·2 | как `sl-c` | как `sl-a` | — | L29TLB L29TRB | — |
| `tz-a` | k1, k2, k4·1, k4·2 | L10T L10B L02B | L04TL L03T L06TR L14TB L08B L05B | L04TL L15T L15T L14TB L08B L05B | L17TLB L16T L15B L17TRB | — |
| `tz-b` | k3 | L10T L10T L10B L03B | L04TL L03T L09T L06TR L14TB L09B L05B | L04TL L15T L15T L06TR L14TB L09B L05B | L16T L15T L16B L15B | — |
| `tz-c` | k4·3 | как `tz-a` | L04TL L02T L06TR L14TB L13B L05B | L04TL L15T L15T L14TB L13B L05B | L16T L15T L16B | — |
| `tz-d` | k5, k6 | L10T L10T L10B L05B | L04TL L02T L06TR L13B L08B L13B | L04TL L15T L15T L13B L08B L13B | L16T L15T L16T L15B L16B | — |
| `oy-a` | k1 | L10T L03B L08B | L04TL L03T L05T L06TR L07B L01B L05B | — | L12TL L11T L09T L12TR L08B L09B | — |
| `oy-b` | k2 | L03T L08B L05B | L04TL L03T L01T L06TR L06BR L05B L07B L04BL | — | L12TL L11T L09B | — |
| `oy-c` | k3 | L10T L10T L03T L05B L08B L03B | L04TL L03T L08T L06TR L06BR L07B L01B L04BL | — | L12TL L11T L05T L12TR L09B L08B L07B L09B | — |
| `oy-d` | k4 | как `oy-b` | L04TL L03T L07T L06TR L06BR L08B L01B L04BL | — | L12TL L11T L09T L12TR L08B L07B | — |
| `oy-e` | k5 | L10T L03T L08B L05B | L04TL L03T L07T L06TR L06BR L05B L01B L04BL | — | как `oy-d` | — |
| `oy-f` | k6 | L10T L10T L03T L05T L08B L03B L05B | L04TL L03T L09T L06TR L06BR L08B L01B L04BL | — | как `oy-c` | — |
| `vl-a` | k1, k2·1, k4·1 | L32T L34TR L32B | L33TL L33TR L31B L31B | — | L36TLB L35TR L35BR | L38TRBL |
| `vl-b` | k3·1, k5·1 | L34TL L32T L34TR | как `vl-a` | — | как `vl-a` | L39TRBL |
| `vl-c` | k2·2, k4·2 | как `vl-b` | как `vl-a` | — | L35TL L35TR L35BL L35BR | — |
| `vl-d` | k3·2 | L37TB L34TR L37TB | как `vl-a` | — | как `vl-c` | — |
| `vl-e` | k5·2 | как `vl-d` | как `vl-a` | — | L36TLB L36TRB | — |

**Корпуса** («k4·3» — корпус 4, секция 3; `kSection` — по секциям; `views` — отличия от ЖК):

| Очередь | Корпуса · этажей · потолок | Шаблон · `kSection` | Квартир |
|---|---|---|---|
| sg-1 | `sg-k1…k8` «Дом 1–8» · 4 · 3,0 | `sg-a` · 1,02 1,01 1,00 0,99 0,98 0,99 1,00 1,01 | 27 × 8 |
| sg-2 | `sg-k9…k12` · 5 · 3,15; `k13, k14` · 5 · 3,15 | `sg-b` · 1,02 1,01 1,00 0,99; `sg-a` · 0,98 0,99 | 36 × 4, 34 × 2 |
| sg-2 | `sg-t1…t6` «Блок Т1–Т6» · 3,0 | `units` T02 T01 T01 T01 T01 T02 | 36 ТХ |
| sl-1 | `sl-k1` · 6; `sl-k2` · 5 · 3,4 | `sl-a` 1,02 · `sl-b` 1,01 · `sl-b` 1,00; `sl-c` 0,99 · `sl-d` 0,98 | 45, 27 |
| tz-1 | `tz-k1` · 9; `k2` · 8; `k3` · 9 · 3,0 | `tz-a` 1,02 1,01; `tz-a` 1,00 0,99; `tz-b` 1,02 1,01 | 98, 86, 114 |
| tz-2 | `tz-k4` · 9; `k5` · 8; `k6` · 7 · 3,15; `views.T` [yard, 7, water] | `tz-a` 1,00 · `tz-a` 0,99 · `tz-c` 0,98; `tz-d` 0,99 0,98; `tz-d` 1,00 0,98 | 146, 90, 78 |
| oy-1 | `oy-k1` · 9; `k2` · 7; `k3` · 6 · 2,9 | `oy-a` 1,02 1,01; `oy-b` 1,01 1,00; `oy-c` 1,00 0,99 | 116, 92, 92 |
| oy-2 | `oy-k4` · 9; `k5` · 8; `k6` · 6 · 3,0; `views.T` [yard, 7, ravine] | `oy-d` 1,00 0,99; `oy-e` 0,99 0,98; `oy-f` 0,99 0,98 | 130, 116, 94 |
| vl-1 | `vl-k1…k3` «Дом 1–3» · 4 · 3,3 | `vl-a` 1,02 1,01; `vl-a` 1,00 · `vl-c` 0,99; `vl-b` 1,01 · `vl-d` 0,98 | 30 × 3 (4 ДнК, 2 сити-виллы) |
| vl-1 | `vl-t1…t3` · 3,3; `azimuthDeg` 60, `views` T meadow, R yard, L yard | `units` T04 T03 T03 T04 | 12 ТХ |
| vl-2 | `vl-k4`, `vl-k5` · 4 · 3,3 | `vl-a` 1,00 · `vl-c` 0,99; `vl-b` 0,99 · `vl-e` 0,98 | 30, 28 |
| vl-2 | `vl-t4`, `t5` (как vl-1) | `units` T04 T03 T03 T03 T03 | 10 ТХ |

ТХ: `floor 1`, торцы `TLB` и `TRB`, рядовые `TB`. `floorTo = floor + levels − 1` (L30 — надстройка над 6-м; L37 — второй уровень в своём объёме, позиций этажа 2 не занимает; L39 — над кровлей). **Коммерция** (`COMMERCIAL`): ТЗ `k1` 3, `k2` 2, `k3` 3, `k4` 3, `k5` 2, `k6` 1; ОЯ по 2 в корпусе.

---

## 10.6 43 планировки

`LAYOUTS` в `catalog.config.ts` — метаданные. **Источник правды площадей — геометрия** (D75, §10.7): `derived.json` задаёт `areaNominal`, `areaLiving`, `areaKitchen`; столбец «Жилая · кухня» — цель `[plan-target]` (± 3 %). Приведённая площадь: лоджия × 0,5, терраса × 0,3, сад и участок — 0.

**Комнатность (D21):** `euro` ⇔ `rooms = bedrooms + 1` и `legal = bedrooms` (кухня-гостиная); иначе `rooms = legal` = жилые комнаты; студия — `studio`, `rooms 0`, `roomsLegal null`; всё публичное — по `roomsLegal`, название «1-комнатная (евро-2) · 43,8 м²». Слаг — D20 от `rooms` и `round(areaNominal)`: L03 `2e-44m`, L21 `4k-112m`, L39 `dom-na-kryshe-316m`; тест — снимок 50 слагов; целое площади после `derived.json` не меняется (гейт).

Признаки: `ter` terrace, `gar` garden, `2lv` twoLevel, `ph` penthouse, `fp` fireplace, `mb` masterBedroom, `wic` walkInCloset, `lau` laundry, `stu` study, `cg` cornerGlazing, `w2` windowsTwoSides, `ks` kitchenSeparate, `pe` privateEntrance; `twoBaths` — с/у ≥ 2, `guestWc` — «г», `highCeiling` — по потолку. «Шт.» — вывод шаблонов §10.5 (снимок `generate.test.ts`); «vl 24 + 16» — vl-1 + vl-2. **Жирные** — планировки фикстур цен: Σ комнат + Σ outdoor·k = `areaNominal` ± 0,01 (D75).

| Код | м² | bed·rooms·legal | kLayout | Наружное, м² | Жилая · кухня | С/у | `win` | Признаки | Шт. |
|---|---|---|---|---|---|---|---|---|---|
| L01 | 34 | 0·0·— | std | лоджия 3,0 | 23,4 · — | 1 | T | — | oy 66 |
| L02 | 36 | 0·0·— | std | лоджия 3,2 | 24,6 · — | 1 | T | — | tz 31 |
| **L03** | 43,8 | 1·2·1 | std | лоджия 4,03 | 11,55 · 16,80 | 1 | T | wic | oy 82, tz 48 |
| L04 | 48 | 1·2·1 | corner | лоджия 4,4 | 13,2 · 18,6 | 1 | TR | cg w2 | oy 118, tz 83 |
| **L05** | 62 | 2·3·2 | std | лоджия 4,0 | 24,8 · 18,2 | 2 | T | — | oy 66, tz 65 |
| L06 | 68 | 2·3·2 | corner | лоджия 4,8 | 26,4 · 20,4 | 2 | TR | cg w2 | oy 118, tz 72 |
| L07 | 78 | 3·4·3 | std | лоджия 4,0 | 33,6 · 22,0 | 1 | T | — | oy 66 |
| L08 | 86 | 3·4·3 | std | лоджия 5,0 | 38,2 · 21,6 | 2 | T | mb wic | oy 52, tz 62 |
| L09 | 104 | 4·5·4 | std | лоджия 5,6 | 50,4 · 22,8 | 2 | T | stu mb | oy 26, tz 26 |
| L10 | 64 | 2·3·2 | garden | патио 30 | 25,2 · 19,4 | 1 | T | gar | oy 12, tz 32 |
| L11 | 92 | 3·4·3 | terrace | терраса 24 | 36,0 · 24,2 | 2 | T | ter | oy 12 |
| L12 | 118 | 4·5·4 | terrace | терраса 30 | 48,6 · 26,0 | 2 | TR | ter mb | oy 22 |
| **L13** | 72 | 2·3·2 | std | лоджия 5,2 | 27,2 · 21,8 | 1 | T | — | tz 51 |
| L14 | 98 | 3·4·3 | through | лоджия 5,6 | 41,6 · 24,4 | 2 | TB | w2 | tz 61 |
| L15 | 76 | 2·3·2 | terrace | терраса 22 | 27,8 · 21,6 | 1 | T | ter | tz 45 |
| L16 | 110 | 3·4·3 | terrace | терраса 40 | 42,4 · 26,2 | 2 | T | ter mb | tz 24 |
| L17 | 186 | 3·4·3 | ph | терраса 60 | 76,8 · 34,6 | 2 | TRB | ph ter mb wic | tz 12 |
| L18 | 46 | 1·2·1 | std | лоджия 4,0 | 14,6 · 17,4 | 1 | T | — | sg 60 |
| L19 | 64 | 2·3·2 | std | лоджия 4,4 | 25,6 · 19,0 | 1 | T | — | sg 128 |
| L20 | 96 | 3·4·3 | std | лоджия 5,2 | 40,8 · 23,4 | 2 | T | lau | sg 48 |
| L21 | 112 | 3·4·4 | through | лоджия 5,6 | 61,6 · 12,8 | 2 | TB | w2 ks | sg 46 |
| L22 | 80 | 2·3·2 | garden | сад 50 | 27,6 · 24,8 | 1 | T | gar | sg 52 |
| L23 | 104 | 3·4·3 | terrace | терраса 30 | 40,6 · 25,4 | 2 | T | ter | sg 56 |
| **L24** | 148 | 4·5·4 | terrace | терраса 40 | 60,2 · 30,6 | 2 | TR | ter mb lau | sg 38 |
| L25 | 92 | 2·3·2 | std | лоджия 6,0 | 34,8 · 28,6 | 1г | TR | — | sl 10 |
| L26 | 146 | 3·4·4 | std | лоджия 7,2 | 76,4 · 16,8 | 2 | TR | mb wic ks lau | sl 26 |
| L27 | 182 | 4·5·5 | std | лоджия 8,0 | 98,6 · 19,4 | 2г | TRB | mb wic ks lau | sl 20 |
| L28 | 156 | 3·4·4 | garden | сад 120 | 80,2 · 18,2 | 2 | TR | gar ks mb | sl 10 |
| L29 | 248 | 3·4·4 | ph | терраса 96 | 112,4 · 24,6 | 2г | TRB | ph ter fp mb wic ks lau | sl 3 |
| **L30** | 318 | 4·5·5 | ph2 | терраса 140 | 132,0 · 28,8 | 3г | TRB | как L29 + 2lv | sl 3 |
| **L31** | 64 | 2·3·2 | std | терраса 12 | 24,4 · 18,6 | 1 | T | ter | vl 24 + 16 |
| L32 | 82 | 2·3·2 | garden | сад 60 | 29,4 · 24,6 | 1 | T | gar | vl 8 + 4 |
| L33 | 108 | 3·4·3 | std | терраса 18 | 44,2 · 26,4 | 2 | TR | ter | vl 24 + 16 |
| L34 | 126 | 3·4·3 | garden | сад 90 | 48,8 · 30,2 | 2 | TR | gar mb | vl 8 + 6 |
| L35 | 168 | 4·5·4 | terrace | терраса 40 | 70,4 · 32,0 | 2 | TR | ter mb lau | vl 16 + 8 |
| L36 | 246 | 4·5·4 | terrace | терраса 90 | 98,0 · 38,4 | 2г | TRB | ter cg w2 mb wic lau | vl 4 + 4 |
| **L37** | 240 | 4·5·5 | villa | сад 100 | 104,6 · 26,2 | 2г | TB | gar 2lv pe ks mb lau | vl 2 + 2 |
| L38 | 204 | 3·4·4 | roof | терраса 80 | 86,4 · 30,8 | 2 | TRBL | ph ter fp mb lau | vl 3 + 1 |
| **L39** | 316 | 4·5·5 | roofCorner | терраса 150 | 124,6 · 34,2 | 3г | TRBL | как L38 + 2lv cg w2 | vl 1 + 1 |
| T01 | 172 | 3·4·4 | th | участок 150 | 78,4 · 22,6 | 2 | TB | 2lv fp pe gar lau | sg 24 |
| T02 | 236 | 4·5·5 | thEnd | участок 300 | 104,2 · 26,8 | 2г | TRB | как T01 | sg 12 |
| T03 | 196 | 3·4·4 | th | участок 300 | 88,6 · 24,4 | 2 | TB | как T01 | vl 6 + 8 |
| **T04** | 284 | 4·5·5 | thEnd | участок 500 | 126,4 · 30,2 | 2г | TRB | как T01 | vl 6 + 2 |

Два уровня — L30, L37, L39, T01, T03; три — T02, T04. `format`: `penthouse` — L17, L29, L30; `roofHouse` — L38, L39; `cityVilla` — L37; прочие квартиры — `flat`. Потолок лота = потолку корпуса, кроме L17 3,2; L29, L30 4,2; L37–L39 3,6. **`FloorPlan`** (планировка × ЖК) — **50**: ОЯ 11, ТЗ 13, СГ 9, СЛ 6, ВЛ 11 (L03–L06, L08–L10 общие для ОЯ и ТЗ); `status: 'active'|'archived'`, `archivedAt?` (301 через 60 дней — 50).

---

## 10.7 `PlanGeometry`, эталон L03, `derived.json`

```ts
type RoomType = 'kitchenLiving'|'kitchen'|'living'|'bedroom'|'master'|'study'|'studio'|'bath'|'wc'|'hall'|'corridor'|'storage'|'wardrobe'|'laundry'|'stair'|'technical';
interface PlanFile { layoutId: ID; levels: PlanGeometry[] }  // src/data/plans/{id}.json
interface PlanGeometry { level: 1|2|3; outline: XY[];  // мм, ось Y вниз, прямые углы
  rooms: { id: string; type: RoomType; name: string; poly: XY[]; area: M2 /* 0,01 */ }[];
  openings: { type: 'door'|'doorway'|'slide'|'entry'|'window'|'panoramic'|'balconyDoor'; at: XY; axis: 'h'|'v'; w: number; hinge?: 'start'|'end'; into?: string }[];
  outdoor?: { type: 'loggia'|'balcony'|'terrace'|'garden'; poly: XY[]; area: M2; k: 0|0.3|0.5 }[];
  bearing?: [x1, y1, x2, y2][]; stairs?: { poly: XY[]; dir: 'up'|'down' }[]; columns?: [x, y, w, h][];
  furniture: { sym: string; x: number; y: number; r?: 0|90|180|270 }[]; dims?: { a: XY; b: XY; off: number }[] }
type Derived = Record<ID, { areaNominal; areaLiving; areaKitchen; rooms: { id; type; name; area }[] }>  // plans/derived.json
```

Жилые типы (`living, bedroom, master, study, studio`) → `areaLiving`; `kitchenLiving, kitchen` → `areaKitchen`. Стены 250, перегородки 100, координаты кратны 50. Север не хранится: роза = −(`azimuthDeg + rotationDeg`), у `mirrored` знак меняется. `sym` — id спрайта (минимум `bed2 bed1 sofa table kitchen fridge bath shower wc sink washer wardrobe desk fireplace stair`), вид — 30.

**Порядок (D75, зона plans).** `scaffold.mjs` — черновик по мастеру `kLayout` (контур из площади, глубина 5,8–6,6 м, фасадная полоса жилых и кухни по `win`, ядро у входа, снап 50 мм, двери по правилу; уровни 2–3 — тот же контур, лестница 1 000 × 3 000 у ядра); агент правит мебель, подписи, `plans/overrides/{id}.json`; `derive.mjs` пишет `derived.json` (жирные — Σ ± 0,01, прочие — ± 0,1, затем `areaNominal := round1(Σ)`). Генератор берёт `derived.json`, где он есть, иначе §10.6. Фаза 0 — L03 + 5 архетипов (L01, L05, L04, L23, T01), остальные — первая половина фазы 1: каталог пересобирается, меняются площади и цены, не штуки.

**`src/data/plans/L03.json`** (контур 8 700 × 5 800, Σ 43,795 → 43,8):

```json
{"layoutId":"L03","levels":[{"level":1,"outline":[[0,0],[8700,0],[8700,5800],[0,5800]],
"rooms":[
 {"id":"kg","type":"kitchenLiving","name":"Кухня-гостиная","poly":[[250,250],[5050,250],[5050,3750],[250,3750]],"area":16.80},
 {"id":"br","type":"bedroom","name":"Спальня","poly":[[5150,250],[8450,250],[8450,3750],[5150,3750]],"area":11.55},
 {"id":"ba","type":"bath","name":"Санузел","poly":[[250,3850],[2350,3850],[2350,5550],[250,5550]],"area":3.57},
 {"id":"hl","type":"hall","name":"Прихожая","poly":[[2450,3850],[6050,3850],[6050,5550],[2450,5550]],"area":6.12},
 {"id":"st","type":"storage","name":"Кладовая","poly":[[6150,3850],[7150,3850],[7150,5550],[6150,5550]],"area":1.70},
 {"id":"wd","type":"wardrobe","name":"Гардеробная","poly":[[7250,3850],[8450,3850],[8450,5550],[7250,5550]],"area":2.04}],
"openings":[
 {"type":"entry","at":[4200,5675],"axis":"h","w":900,"into":"hl"},{"type":"doorway","at":[3300,3800],"axis":"h","w":900,"into":"kg"},
 {"type":"door","at":[5600,3800],"axis":"h","w":700,"hinge":"start","into":"br"},{"type":"door","at":[7850,3800],"axis":"h","w":700,"hinge":"end","into":"wd"},
 {"type":"door","at":[2400,4700],"axis":"v","w":700,"hinge":"start","into":"ba"},{"type":"door","at":[6100,4700],"axis":"v","w":600,"hinge":"start","into":"st"},
 {"type":"panoramic","at":[2650,125],"axis":"h","w":3000},{"type":"balconyDoor","at":[5800,125],"axis":"h","w":900},
 {"type":"window","at":[7500,125],"axis":"h","w":1200}],
"outdoor":[{"type":"loggia","poly":[[5250,-1300],[8350,-1300],[8350,0],[5250,0]],"area":4.03,"k":0.5}],
"furniture":[{"sym":"kitchen","x":1500,"y":700},{"sym":"sofa","x":4100,"y":2600,"r":90},{"sym":"bed2","x":6800,"y":2300},{"sym":"bath","x":800,"y":4700,"r":90}]}]}
```

**`plan.test.ts`** (каждый файл, SPEC §6.6): 1) |`area` − shoelace| ≤ 0,01; 2) Σ комнат + Σ outdoor·k = `areaNominal` ± 0,01 (жирные) / ± 0,1, целое не меняется; 3) `[plan-target]` — жилая и кухня ± 3 % к цели; 4) комнаты не пересекаются, внутри `outline`, зазор 100 или ≥ 250; 5) проём — на стене между помещениями (`entry` и окна — на наружной), у жилых и кухни есть окно, окна только на сторонах `win`; 6) мебель внутри комнаты; подписи не пересекаются при `--plan-k` 1 и 0,45 (метрики TTF Onest, `fontkit`).

**Экспликация** (D90 п. 2): в SVG — только названия помещений. HTML: T07 — `derived.rooms`; T08 — `round2(room.area × k)` (`k` — §10.10 п. 2), последняя комната добирает остаток: Σ комнат + Σ outdoor·k = `area` лота точно. Функция `explication(lot | plan)` (§10.26).

---

## 10.8 Квартирография, `assertCapacity`, посадочные

Доли — от квартир ЖК на сайте (ТХ отдельно; ВЛ — vl-1, D82); гейт **± 2 п. п. к цели** 02 §3.3. Ячейка: штуки (доля · цель, %).

| Группа | СГ 428 | СЛ 72 | ТЗ 612 | ОЯ 640 | ВЛ 90 |
|---|---|---|---|---|---|
| Студия | — | — | 31 (5,1 · 6) | 66 (10,3 · 10) | — |
| 1 спальня | 60 (14,0 · 14) | — | 131 (21,4 · 22) | 200 (31,3 · 32) | — |
| 2 спальни | 128 (29,9 · 30) | 10 (13,9 · 14) | 188 (30,7 · 31) | 184 (28,8 · 30) | 24 (26,7 · 26) |
| 3 спальни | 94 (22,0 · 22) | 26 (36,1 · 35) | 123 (20,1 · 20) | 118 (18,4 · 18) | 24 (26,7 · 28) |
| 4 спальни | — | 20 (27,8 · 28) | 26 (4,2 · 3) | 26 (4,1 · 4) | — |
| Сад, патио, сити-вилла | 52 (12,1 · 12) | 10 (13,9 · 15) | 32 (5,2 · 5) | 12 (1,9 · 2) | 18 (20,0 · 20) |
| Терраса | 94 (22,0 · 22) | — | 69 (11,3 · 11) | 34 (5,3 · 4) | 20 (22,2 · 22) |
| ПХ, ДнК | — | 6 (8,3 · 8) | 12 (2,0 · 2) | — | 4 (4,4 · 4) |

Группа: `garden`/`villa` → сад; `terrace` → терраса; `ph`/`ph2`/`roof*` → ПХ; иначе по `bedrooms` (L31, L33 — в спальнях).

**`assertCapacity`** (до генерации; ошибка вида `tz-k4-s3 top L22: garden не на этаже 1`): 1) `garden`, `villa` — `first`; `terrace` — `top`, `sb`; `ph`, `ph2` — `top`; `roof*` — `roof`; `std`, `corner`, `through` — `first`, `typ`, `sb`, `top`; 2) `placement()` существует; 3) квартир в корпусе = §10.5; 4) доли — таблица; 5) все 50 `FloorPlan` встречаются.

**Посадочные** (D21, D94; свободные `sale`/`built`, комнаты по `roomsLegal`; снимок `landings.test.ts`, вход `scripts/seo/landings.mjs`):
- **T05 — 17:** sg `2-komnatnye` 5, `3-komnatnye` 4; tz `studii` 14, `1-` 48, `2-` 110, `3-` 57, `4-komnatnye` 7, `penthausy` 4, `s-terrasoy` 32, `s-patio` 13; oy `studii` 38, `1-` 117, `2-` 113, `3-` 75, `4-komnatnye` 29, `s-terrasoy` 19, `s-patio` 7. У порога: sg `s-terrasoy` (2), sg `s-otdelkoy` (доля 0,85), sl `4-komnatnye` (0,83), oy `s-otdelkoy` (1,00).
- **T16 — 10:** `studii` 52, `1-komnatnye` 166, `2-` 229, `3-` 136, `4-komnatnye` 42, `s-terrasoy` 53, `s-patio` 22, `gotovye` 17, `sdacha-2027` 376, `pod-semeynuyu-ipoteku` 261 (цена ≤ `familyLimitPrice()`). Не проходят: `penthausy`, `s-vysokimi-potolkami`, `sdacha-2028` (один ЖК), `dvuhurovnevye` (0), **`s-otdelkoy`** (oy 0,97 > `maxZhkShare`, §10.30 в. 11).

---

## 10.9 Цена — `lib/pricing.ts`

```
eff(K) = 1 + λ·(K − 1)
ppmBase = round100(base · eff(K_floor) · eff(K_view) · eff(K_layout) · eff(K_area) · eff(K_section) · eff(noise))  // порядок фиксирован
K_floor   эт. 1 — 0,97; эт. 2 — 0,985; эт. ≥ 3 — 1 + 0,006·(эт − 3); верхний этаж корпуса — ещё +0,03; ТХ, ДнК — 1
K_view    max по lot.views: water, valley 1,08 · forest, ravine 1,05 · park, meadow 1,04 · yard 1 · street 0,96; ДнК — valley
K_layout  std 1 · corner 1,02 · through 1,03 · garden 1,06 · terrace 1,08 · villa 1,10 · ph 1,20 · ph2 1,22 · th 1 · thEnd 1,12 · roof 1 · roofCorner 1,04
K_area    clamp(1 + areaSlope·(areaAnchor − areaNominal), 0,93, 1,06) при заданном areaAnchor, иначе 1
K_section из секции (ТХ — 1);   noise = (0,99 + 0,02·u₁) · (0,9995 + 0,001·u₂)  // стояк ±1 % × лот ±0,05 %
price = round(area · ppm), area — фактическая; ТХ — pricing.townhouse, ДнК — pricing.roof, коммерция — §10.15
```

**Параметры и факт каталога** (снимок прототипа до `derived.json`; гейты: ppm в коридоре, цены ± 5 % к бюджету §2.2):

| ЖК | base · λ · A0 · slope | ppm | Цена, млн | К бюджету |
|---|---|---|---|---|
| ОЯ | 290 000 · 0,64 · 70 · 0,001 | 278 600–328 100 | 9,78–38,02 | +4,0 / −2,3 % |
| ТЗ | 328 000 · 0,50 · 60 · 0,002 | 312 500–376 700 | 11,77–70,07 | −0,3 / −3,4 % |
| СГ · ТХ | 349 000 · 0,55 · ТХ 338 000 · 0,50 | 340 400–387 600 · 344 700–368 900 | 15,77–57,23 · 59,34–87,06 | −1,4 / −0,8 · +0,6 / −1,1 % |
| СЛ | 653 000 · 0,58 | 634 100–784 600 | 60,11–249,35 | +3,6 / −0,7 % |
| ВЛ | 465 000 · 0,84 | 447 800–557 800 | 28,57–136,07 | +1,3 / −1,4 % |
| ВЛ ТХ · ДнК | 367 000 · 0,60 · 595 000 · 1,00 | 373 700–404 100 · 639 500–671 600 | 73,28–114,72 · 130,33–212,09 | −1,0 / −3,6 · +4,3 / −4,0 % |

СЛ и ВЛ — D2, вложенность коридоров — D3. «От» на сайте (свободные): СГ 15,8 · СЛ 60,2 · ТЗ 11,8 · ОЯ 9,8 млн ₽.

**Фикстуры `pricing.test.ts`** (точное равенство; `ppmFrom(base, λ, ks[])` — чистая функция, лот может не существовать):

| # | Лот | K_floor · view · layout · area · section · noise | base · λ → Π eff | ppm | Цена, ₽ |
|---|---|---|---|---|---|
| 1 | ОЯ L03 43,8, эт. 7/9, овраг | 1,024 · 1,05 · 1 · 1,0262 · 1,01 · 1,0042 | 290 000 · 0,64 → 1,0751 | 311 800 | 13 656 840 |
| 2 | тот же стояк, эт. 8 | 1,030 · 1,05 · 1 · 1,0262 · 1,01 · 1,0038 | → 1,0789 | 312 900 | 13 705 020 |
| 3 | ОЯ L05 62,1, эт. 2/9, двор | 0,985 · 1 · 1 · 1,0079 · 0,99 · 0,996 | → 0,9865 | 286 100 | 17 766 810 |
| 4 | ТЗ L13 72,1, эт. 8/9, вода | 1,030 · 1,08 · 1 · 0,9758 · 1,02 · 0,996 | 328 000 · 0,50 → 1,0511 | 344 800 | 24 860 080 |
| 5 | СГ L24 148, эт. 5/5, лес | 1,042 · 1,05 · 1,08 · 1 · 0,99 · 1,006 | 349 000 · 0,55 → 1,0951 | 382 200 | 56 565 600 |
| 6 | СЛ L30 318, эт. 6/6, парк | 1,048 · 1,04 · 1,22 · 1 · 1,02 · 1,01 | 653 000 · 0,58 → 1,2066 | 787 900 | 250 552 200 |
| 7 | ВЛ L31 64, эт. 2/4, двор | 0,985 · 1 · 1 · 1 · 0,98 · 0,99 | 465 000 · 0,84 → 0,9627 | 447 600 | 28 646 400 |
| 8 | ВЛ T04 284, торец, луг | 1 · 1,04 · 1,12 · 1 · 1 · 1,002 | 367 000 · 0,60 → 1,0990 | 403 300 | 114 537 200 |
| 9 | ВЛ L39 ДнК 316, долина | 1 · 1,08 · 1,04 · 1 · 1,01 · 1,003 | 595 000 · 1,00 → 1,1378 | 677 000 | 213 932 000 |
| 10 | ВЛ L37 сити-вилла 240, эт. 1, луг | 0,97 · 1,04 · 1,10 · 1 · 1 · 0,997 | 465 000 · 0,84 → 1,0894 | 506 600 | 121 584 000 |

**Одна цена** (D11): `allowPaymentMethodDiscount = false`, `paymentDeltas` нет. Акция-процент: `ppm = round100(ppmBase·(1 − d))`, `price = round(area·ppm)`, `priceOld = round(area·ppmBase)` — только у лота под активной акцией. **Отделка** — другой товар (D11 не нарушает): `finishOptions` = `price + round(area · ppmAdd)` по каждому `upgrades`. `priceHistory` — P1.

---

## 10.10 Генератор — `scripts/catalog/generate.mjs`

```js
// rng.mjs (его же импортируют тесты)
export const hash32 = (s) => { let h = 0x811c9dc5; for (const b of new TextEncoder().encode(s)) h = Math.imul(h ^ b, 0x01000193) >>> 0; return h; };
export const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const rng = (key) => mulberry32(hash32(`${SEED}:${key}`));
```
В `scripts/catalog/**` запрещены `Date.now()`, `Math.random()`, `new Date()` без аргумента, обход объекта без сортировки ключей.

1. **Вход:** zod; `assertCapacity` (§10.8). Корректора квот нет: штуки — вывод шаблонов.
2. **Обход** ЖК → корпус (порядок §10.5) → секция ↑ → этаж ↑ (`first`, `typ`, `sb`, `top`, `roof`) → `pos` ↑. `r = rng(`lot:${sectionId}:${floor}:${pos}`)`, вызовы по порядку `δ, u₂, uStatus, uDate`; `u₁ = rng(`riser:${sectionId}:${pos}`)()`. `area = round1(areaNominal + (⌊5δ⌋ − 2)·0,1)`; `k = (area − Σout·k)/(areaNominal − Σout·k)`; `areaLiving`, `areaKitchen` = `round2(derived·k)`; `views`, `orientation` — §10.5 п. 3; паспорт §10.12; цена §10.9; номер и `id` §10.2.
3. **ТХ** — по `units`: `r = rng(`th:${blockId}:${n}`)` → `δ, u₂, uStatus, uDate, uPlot`, `u₁ = rng(`riser:${blockId}:${n}`)()`; `plotArea = участок + ⌊5·uPlot⌋·4` м². **Коммерция** — §10.15.
4. **Статусы** — в очереди, отдельно квартиры и ТХ, квоты `sales`: `score = 0,35·floorNorm + 0,25·viewNorm + 0,20·popularity + 0,20·uStatus` (`floorNorm = min(1, (floor − 1)/(floors − 1))`, ТХ 0; `viewNorm = (K_view − 0,96)/0,12`; popularity: студия 0,9 · 1С 1,0 · 2С 0,9 · 3С 0,6 · 4С 0,4 · сад 0,4 · терраса 0,3 · ПХ, ДнК 0,2 · ТХ 0,5). Каждая квота делится между группами §10.8 по размеру (наибольший остаток, равенство — порядок групп); в группе по `score` ↓, `id` ↑ — `sold`, `closed`, `reserved`, остальные `free`. vl-1 — все `free`, vl-2 — все `closed`.
5. **`statusDate`** (D93, ≤ anchor): `free` — `max(salesStart, anchor − ⌊uDate·365⌋)`; `reserved` — `anchor − ⌊uDate·3⌋` (бронь 72 ч); `sold` — `salesStart + ⌊uDate·(anchor − salesStart)⌋`; `closed` — `salesStart`; `presale`, `concept` — `anchor`.
6. **Акции**, активные на anchor, — лотам `free`/`reserved` под `appliesTo`: `ppm`, `price`, `priceOld`, `promoIds` (§10.19; сейчас 34 лота ТЗ, min ppm после скидки 316 900).
7. **Запись:** `catalog/{zk}.json` = `{"v":1,"projectId":"tz","lots":[…]}`, лот на строку, ключи в порядке схемы; `manifest.json` = `{seed, configSha256, files: {имя: sha256}, counts: {phaseId: {total, free, reserved, closed, sold}}}`.

**Инварианты** (`generate.test.ts`, `load.ts`): 1) два прогона — один sha256; 2) количества = §10.5 и SPEC §2.2: в `sale`/`built` 627 `free` + 43 `reserved` = 670 (ТХ 2 + 1), коммерции 26; штуки = снимок §10.6; 3) доли ± 2 п. п.; 4) `ppm` (после акции) в коридоре, min и max `priceOld ?? price` ЖК (не `concept`) ± 5 % к бюджету; 5) `ppmBase` стояка на типовых этажах не убывает; 6) экспликация лота Σ = `area`; 7) `id`, (`buildingId`, `number`), URL, title и H1 лота (D90) уникальны; удаление корпуса не меняет площадь, цену и номер чужих лотов; 8) «от X» = минимум свободных, `priceOld > price`; 9) `statusDate ≤ anchor`, `updatedAt ≤ asOf`; 10) гейты §10.11. **Снимок статусов** (free/res/closed/sold): sg-1 3/1/0/212, sg-2 8/2/0/202 + ТХ 2/1/0/33, sl-1 6/2/0/64, tz-1 82/9/15/192, tz-2 154/9/31/120, oy-1 140/9/10/141, oy-2 232/10/48/50.

## 10.11 Статусы очередей и публикация

```
salesOpen(phase) = есть декларация ∧ даты rns, declaration, zos, land ≤ asOf
saleState(phase) = state = 'commissioned' ? 'built' : !salesOpen ? 'concept' : asOf < salesStart ? 'presale' : 'sale'
projectSaleState = первый из sale → presale → built → concept среди очередей  // ВЛ = presale (D8)
hasPage(lot)  = status ∈ {free, reserved} ∧ saleState ∈ {sale, built} ∧ kind ≠ commercial  // 670
inSale(lot)   = status = free ∧ saleState ∈ {sale, built}  // 627
feedBuildingState: unfinished → unfinished · constructed → built · commissioned → hand-over
```

| `saleState` | Публикуется | Нет |
|---|---|---|
| `sale` (tz, oy) | лоты, JSON, фиды, шахматка, «от», счётчики, ипотека, рассрочка 30 % | — |
| `built` (sg, sl) | лоты, JSON, фиды, «от», РВЭ, ДКП, ипотека, «Условия рассрочки по ДКП — у менеджера» | эскроу, 30/70, декларация, сроки сдачи, калькулятор рассрочки |
| `presale` (vl-1) | планировки с «от», калькулятор ипотеки, лист ожидания, `salesStart`, акция «Начнётся», запись в демонстрационный зал (D9) | лоты, `kvartiry/`, JSON, фиды, шахматка, бронь, рассрочка |
| `concept` (vl-2) | очередь без чисел | цены, площади, число квартир, даты (D10, D82) |

`status.test.ts`: `readyQuarter < asOf ⇒ commissioned`; `rve` только у `commissioned`; у `concept` нет декларации, новостей `sales`, стройки; у ДДУ есть `declarationId`; у не-`sale` `installment = null`; «9 из 9» = 6 ранних + sg-1, sg-2, sl-1 по `keysFact ≤ keysByDdu`. Гейты по `dist` — qa-gates.

## 10.12 Паспорт вида

`view = {side, band, horizonKm, openSectorDeg, sunHoursMarch, note, asOf}` (D66); `firstObstacleM`, `aboveCanopy` — P1.

| Поле | Правило |
|---|---|
| `side` | лучшая из `lot.views` по `K_view`, при равенстве — первая по буквам `at`; ДнК — `valley` |
| `band` | n ≤ 6: `low` 1…⌊n/2⌋, `high` — остальные; n ≥ 7: `low` 1…⌊n/3⌋, `high` — верхние ⌊n/3⌋, `mid` — между; ДнК, ПХ — `roof` (D48) |
| `horizonKm` | `views.horizonKm[side]` — значения полос ЖК по порядку `low, [mid,] high, [roof]` (mid — если в ЖК есть корпуса n ≥ 7, roof — если есть ДнК); по имени полосы, нет `roof` → `high` |
| `openSectorDeg` | природная сторона: `sectorDeg[0] + Δ·i/(полос корпуса − 1)`, i — индекс полосы (`roof` = max), шаг 5°; `yard` 45; `street` 70 |
| `sunHoursMarch` | окно азимута A (буквы `at`) видит [A − 90°, A + 90°]; объединение ∩ [97°, 263°] (21 марта, солнце выше 5°), длина / 15,4 °/ч; тень `low` −1,5 ч, `mid` −0,5; шаг 0,1, не ниже 0 |
| `note` | только при `horizonKm < 1`: природная сторона → `near[side]` (`m = round(horizonKm·1000)`); `yard` → «Окна во двор»; `street` → «Окна на улицу»; иначе `null` |

**`viewLine(view)`** (`lib/catalog/status.ts`, D66) — строка `HorizonMeter line`, карточек и мета: `horizonKm ≥ 2` → «Вид на {km} км»; природная сторона → «Окна на {лес · парк · воду · овраг · луг · долину}»; иначе «{h} ч солнца в марте». Сектор — только `scale`; шкала при `horizonKm < 1` показывает `note`.

`view.test.ts` (полоса `high`): Ю → 10,8 ч; ЮВ → 8,3; В → 5,4; Ю + З → 10,8; ОЯ `k1` эт. 7, T (160°) → `high`, 3 км, 150°, 9,9 ч, «Вид на 3 км»; ВЛ эт. 4, долина → «Вид на 12 км»; СГ эт. 1, лес → `low`, `note` «Сосны в 40 метрах», `viewLine` «Окна на лес»; эталон `viewLine` на каждом `side`. «Вид дальше 5 км» = `horizonKm > 5` (`view=far`).

## 10.13 Лот

```ts
interface LotBase { id; kind: 'apartment'|'townhouse'|'commercial'; phaseId; buildingId; number; floor;
  status: LotStatus; statusDate: ISODate /* legendDate */; ppm: Rub; price: Rub; priceOld?: Rub; promoIds: ID[]; area: M2 }
interface ApartmentLot extends LotBase { kind: 'apartment'; sectionId; pos; floorTo?; layoutId; at: string;
  areaLiving: M2; areaKitchen: M2; views: ViewId[]; orientation: ('С'|'СВ'|'В'|'ЮВ'|'Ю'|'ЮЗ'|'З'|'СЗ')[];
  view: { side: ViewId; band: Band; horizonKm; openSectorDeg; sunHoursMarch; note: string|null } }
interface TownhouseLot extends Omit<ApartmentLot, 'kind'|'sectionId'|'pos'> { kind: 'townhouse'; plotArea: M2 }
interface CommercialLot extends LotBase { kind: 'commercial'; ceiling; entrance: 'street'|'street+yard'; wetPoint: boolean; hood: boolean;
  powerKw; glazingM; purposes: string[] }
```

**Производные** (`load.ts`, не хранятся): `projectId`, `floorPlanId`, `bedrooms`, `rooms`, `euro`, `studio`, `roomsLegal`, `levels`, `format`, `outdoor`, `bathrooms`, `ceiling`, `features` (планировка + `twoBaths`, `guestWc`, `highCeiling`), `mirrored`, `rotationDeg`; `areaBasis` — `project` (ДДУ) | `actual` (ДКП); `vatRate` 0 у жилья и 0,22 у коммерции, паркинга, кладовых, `priceExVat = round(price/(1 + vatRate))`; `saleState`, `hasPage`, `inSale`; `finishOptions`; `explication`; `view.asOf`; **`updatedAt = max(statusDate, последний priceSteps.date очереди ≤ asOf)`** после сдвига (D93). Чипов `familyFit`/`itFit` нет (D85); порог фасета `pod-semeynuyu-ipoteku` — `familyLimitPrice()` = `limit(2 детей)/(1 − minDownPct)` = 18 750 000.

## 10.14 Клиентский `catalog.<hash>.json` v3

`scripts/catalog/client.mjs` (prebuild 2б, после сдвига) → `src/.generated/catalog.json` (gitignore) → `~/.generated/catalog.json?url` → `/_astro/catalog.<hash>.json` (D18). Строки — все `hasPage` (670) в порядке ЖК sg, sl, tz, oy → корпус → номер; индекс строки = `seq`.

```json
{"v":3,"asOf":"2026-11-01","fam":18750000,
 "dict":{"zk":[["sg","sosnovaya-gryada",[]],["sl","starye-lipy",[3]],["tz","tihiy-zaton",[2]],["oy","olhovyy-yar",[]]],
  "b":[["oy-k1",3,1,"2027-Q4","sale","k",9],["sg-t2",0,2,"2024-Q3","built","t",3]], "fp":[["oy-2e-44m","L03",2,1,1,1,1]],
  "fin":["none","prefinish","final","design"], "vw":[ViewId — порядок §10.2], "ft":[Feature — порядок §10.2], "pm":["tz-terrasy-5"]},
 "cols":["b","n","f","fp","m","a10","price","po","st","fin","vw","vs","hz","sec","sun","ft","pm","pl"],
 "rows":[[0,26,5,0,0,439,13657290,0,0,2,8,3,15,24,94,64,0,0]]}
```
Пример — `oy-k1-26` (L03, эт. 5/9, `mid`, овраг 1,5 км, 120°, 9,4 ч, «Окна на овраг»).

`zk` = `[id, slug, индексы fin опций отделки]`; `b` = `[buildingId, индекс zk, n корпуса/блока, readyQuarter, saleState, k|t, fl (этажей)]`; `fp` = `[floorPlanId '{zhk}-{slug}', layoutId, rooms, euro, bedrooms, levels, roomsLegal (0 — студия)]`; `m` — зеркало; `a10` — площадь × 10; `po` — `priceOld` или 0; `st` — 0 free, 1 reserved; `vw`, `ft`, `pm` — битовые маски; `vs` — индекс `view.side`; `hz` — `horizonKm × 10`; `sec` — `openSectorDeg / 5`; `sun` — `sunHoursMarch × 10`; `pl` — участок ТХ, м². URL — `url.lot()`. ≈ 8,5 КБ br (≤ 16), парсинг ≤ 2 мс. `client.test.ts`: 670 строк, 627 с `st = 0`, каждое поле = `LotView` SSR; побайтное равенство слотов `lotSlots()` — тест catalog. **P1 `status.json`** (D19): `{v: hash каталога, asOf, bits: base64}`, 2 бита на `seq` (0 free, 1 reserved, 2 sold, 3 closed), чужой `v` — игнор; «Осталось N» — только с ним.

## 10.15 Коммерция, паркинг, кладовые

**Коммерция** — лоты `commercial` в файлах ЖК: 26, в продаже 19 (ТЗ 9 из 14: 45–180 м², 330 000–420 000 ₽/м², потолок 4,2, 15–60 кВт; ОЯ 10 из 12: 40–260 м², 280 000–360 000, 4,0, 15–80 кВт), цены с НДС 22 % (колонка T25 «Цена с НДС, ₽», D24). `r = rng(`com:${buildingId}:${n}`)`: `area = round1(lerp(u₁))`, `ppm = round100(lerp(u₂))`, `powerKw = round(lerp(u₃))`, `entrance` street+yard при u₄ ≥ 0,5, `wetPoint` u₅ ≥ 0,3, `hood` u₆ ≥ 0,6, `glazingM = round1(area/12)`, назначение по кругу (кафе, магазин, услуги, офис / медицина), `sold` — первые по u₇ ↓. Без арендатора и окупаемости (08 §2.8). **Паркинг и кладовые** — агрегаты очередей §10.4.2 (поштучно — P2, D25): `{count, free, priceFrom, priceTo}` по ЖК и очереди, строки T26 «… ₽ с НДС»; в брони — чекбокс «+ машино-место / кладовая»; `oy-parking-30` — `priceFrom × 0,7` только в блоке акции.

## 10.16 `market.json` (не сдвигается)

```json
{"v":1,"fetchedAt":"2026-11-01",
 "keyRate":{"value":14,"decidedAt":"2026-10-23","nextReview":"2026-12-18","source":{"title":"Банк России. Ключевая ставка","url":"https://www.cbr.ru/hd_base/KeyRate/","asOf":"2026-10-23"}},
 "marketRate":{"value":18.74,"segment":"primary","asOf":"2026-10-28","source":{"title":"ДОМ.РФ. Обзор ставок на 28.10.2026","url":"https://xn--h1alcedd.xn--d1aqf.xn--p1ai/news/obzor-stavok-po-ipoteke-v-bankakh-na-28-oktyabrya-2026-goda/","asOf":"2026-10-28"}},
 "reference":{"asvLimit":10000000,"taxDeduction":{"property":2000000,"interest":3000000},"matcapital":{"first":728921.90,"second":963243.17}}}
```
`fetchedAt` старше 30 дней — предупреждение `verify`; `reference` в текстах — токенами.

## 10.17 `mortgage-programs.json` (владелец buy)

```ts
interface MortgagePrograms { v: 1; asOf: ISODate;
  creditors: { id: 'demo-bank'; name: 'АО «Банк-партнёр» (демо)'; license: '№ 0000'; conditionsUrl: string|null /* null → inline */ }[];
  insurance: { lifePctYear: 0.5; refusalPenaltyPp: 1 };  // 0,5 % остатка в год; без страховки ставка +1 п. п.
  programs: Program[]; combos: { id; structure: 'two-contracts'|'single'; parts: [ID, 'market'] }[] }
interface Program { id: 'market'|'family'|'it'|'military'; status: 'active'|'draft'; title; creditorId;
  rate?: number|'market'; rates?: { children: 1|2|3|4|5 /* 5 = «5 и более» */; rate; limit: Rub }[];
  rateDown50?; prefLimit?: Rub; subsidyMonths?: 180; rateAfter?: { plusPp: 4; keyPlusPp: 3 };
  minDownPct; minTermYears: 3; maxTermYears: 30; minLoan: 300000; maxLoan?: Rub; feesRub: 0;
  eligibility: { childUnder7OrDisabled?: true; onePerFamily?: true; ageMin?: 18; ageMax?: 50; incomeMinRub?: 150000; region: 'Москва и МО' }; source: Source }
```

| Программа | Значения на 01.11.2026 |
|---|---|
| `market` | `rate: "market"` (18,74) · взнос от 20 % |
| `family` | 1 реб. → 12 % / 12 млн; 2 → 10 / 15; 3 → 8 / 18; 4 → 6 / 18; 5+ → 4 / 18 · `rateDown50` 6 · 180 мес., затем +4, не выше КС + 3 · взнос от 20 % · `maxLoan` 30 млн |
| combos | `family+market` — `two-contracts`; `it+market` — P1 |
| `it` · `military` | `draft` (P1, D50); IT — 6 % на `prefLimit` 9 млн · `maxLoan` 18 млн · взнос от 20 % · 18–50 лет, доход от 150 000 ₽ |

`programs.test.ts`: `conditionsUrl` — `null` или https чужого домена; ставки и лимиты = таблице; `draft` в калькуляторе и `pskRange` MVP нет; «6 %» в `dist` — только рядом с «при взносе от 50 %»; строка ПСК в `dist` = `pskRange()` (D14).

## 10.18 Калькуляторы — `lib/{mortgage,psk,installment}.ts`

### 10.18.1 Формулы

```
annuity(S, y, n) = y = 0 ? S/n : S·r/(1 − (1 + r)^−n),  r = y/1200  // y — % годовых, n — месяцы
balance(S, y, P, k) = y = 0 ? S − P·k : S·(1 + r)^k − P·((1 + r)^k − 1)/r
pv(P, y, n) = y = 0 ? P·n : P·(1 − (1 + r)^−n)/r
down = round(price·downPct/100);  loan = price − down;  n = termYears·12
```
Округление (D104): каждая часть — `Math.round`, **итог = сумма округлённых частей**; переплата = Σ показанных платежей − кредит; «Нужный доход» = платёж × 2; «Страхование» = `round(loan·0,5 %/12)` за первый месяц; «Всего в месяц» = платёж + страхование.

### 10.18.2 Программы (MVP — рынок, семейная, комбо, D50)

- **Рыночная:** `marketRate` (+1 п. п. без страховки), одна часть.
- **Семейная:** `y = rates[min(children, 5)].rate`; взнос ≥ 50 % → `min(y, rateDown50)`; без страховки +1. Часть 1 = `min(loan, limit)`, остаток — рынок (`family+market`). После 180 мес.: `B = balance(L1, y, P1, 180)`, `y' = min(y + 4, keyRate + 3)`, `P1' = annuity(B, y', n − 180)` — **два платежа** (D15), при `n ≤ 180` один. `loan > maxLoan` → «Семейная — при кредите до 30 млн ₽. Увеличьте взнос до {price − 30 000 000} ₽»; «Уже есть семейная» → программа скрыта.
- **Проверки:** `loan ≥ 300 000`; взнос ≥ `minDownPct`; срок 3–30 лет (D17); цена 1–500 млн; пустое поле — последнее верное значение.
- **P1 — IT:** часть 1 = `min(loan, prefLimit)` под 6 %, остаток — рынок; `loan > maxLoan` → предупреждение.

### 10.18.3 ПСК — `lib/psk.ts`

```
поток: t = 0 → −L;  t = 1…n → P_t + B_{t−1}·ins/1200,  ins = 0,5 со страховкой, иначе 0 (и ставка +1 п. п.)
ПСК = i·12·100, где Σ CF_t/(1 + i)^t = 0 (бисекция по i ∈ [0; 0,1], 200 итераций), три знака
pskRange(p) = min/max по сетке: children 1…5 (у family), взнос {minDownPct, 50 %}, срок 3…30 лет, страховка да/нет, после 180 мес. min(y + 4; КС + 3)
```
`two-contracts` — у каждой части своя ПСК и диапазон; `single` — P1.

### 10.18.4 Бюджет от платежа («Покажу квартиры до X млн»)

```
market: L = pv(P, marketRate, n)
family: A = annuity(limit, y, n); L = P ≤ A ? pv(P, y, n) : limit + pv(P − A, marketRate, n); L = min(L, maxLoan)
maxPrice = L/(1 − downPct/100); метка «до X млн» = floor(maxPrice/1e5)/10; фильтр — price=-X через lib/query.ts
```
Шаг квиза «Платёж» и «Мой бюджет» — P1 (D51, D52).

### 10.18.5 Эталоны (допуск 0 ₽ и 0,001 п. п.; рынок 18,74, КС 14; «→» — платёж с 181-го месяца)

| # | Вход | Ожидание |
|---|---|---|
| 1 | 10 000 000, 18,74 %, 20 лет | 160 049; переплата 28 411 760 |
| 2 | 12 000 000, 12 %, 30 лет | 123 434 |
| 3 | семейная 1 реб.: 12 млн × 12 % + 12 млн × 18,74 %, 30 лет | 123 434 + 188 111 = **311 545** |
| 4 | семейная 12 млн, 12 %, 30 лет | 123 434 → 151 051 (16 %, остаток 10 284 686) |
| 5 | то же, 6 % (взнос ≥ 50 %) | 71 946 → 91 619 (10 %, остаток 8 525 861) |
| 6 | P1 · IT: 9 млн × 6 % + 6 млн × 18,74 % | 53 960 + 94 055 = 148 015 |
| 7 · 8 | `y = 0`: 1 200 000, 12 мес. · `n = 1`: 1 000 000, 18,74 % | 100 000 · 1 015 617 |
| 9 | фикстура 3 (17 766 810), семейная 1 реб., взнос 20 % | 123 434 + 34 698 = 158 132 → 185 749; доход 316 264 |
| 10 | фикстура 4 (24 860 080), рынок, взнос 30 % | 272 793; доход 545 586 |
| 11 | рассрочка 25 000 000, взнос 30 %, 18 мес. · поквартально | 17 × 972 222 + 972 226 · 5 × 2 916 667 + 2 916 665 |
| 12 | фикстура 3, семейная 1 реб., взнос 50 % (кредит 8 883 405) | 53 261 → 67 824 |
| 13 | 44 000 000, взнос 50 %, семейная 1 реб. | 71 946 + 156 759 = 228 705 → 248 378 |
| 14 | фикстура 7 (28 646 400), семейная 1 реб., взнос 50 % | 71 946 + 36 418 = 108 364 → 128 037 |
| 15 | `pskRange(family)` | **4,500–13,366 %** (min: 5 детей, страховка, 3 года; max: 1 реб., без страховки, 30 лет) |
| 16 | `pskRange(market)` · P1 `pskRange(it)` | 19,240–19,740 % · 6,500–7,000 % |
| 17 | № 4 при КС 8 % | `y' = min(16; 11)` → **116 895** |
| 18 | № 1 + страхование | 4 167 в первый месяц; всего 164 216 |
| 19 | 11 670 000, семейная 1 реб., 30 лет, страховка (08 §2.3) · цена 19 450 000, взнос 20 % (08 §2.3.1) | 120 039 → 146 897, ПСК 12,881 % · 123 434 + 55 806 = 179 240 → 206 857, ПСК частей 12,881 / 19,240 % |
| 20 | бюджет от 200 000 ₽/мес, 30 лет: семейная 2 детей, 25 % · рынок, 30 % · семейная 1 реб., 30 % · 3 детей, 30 % | до 25,8 · 18,2 · 24,1 · 31,9 млн (25 814 811 · 18 226 351 · 24 120 495 · 31 904 171) |

Валидация: кредит 299 999 → ошибка; семейная 30 000 001 → недоступна; взнос 19 % → ошибка; срок 2 года → 3. P1: IT 18 000 001 → предупреждение.

### 10.18.6 Рассрочка — `lib/installment.ts`

Только `sale` (D50): `start = max(asOf, salesStart)`; `deadline` — первый день сдвинутого `readyQuarter`; `maxMonths: 'auto'` = max m при `addMonths(start, m) < deadline` (D104), < 3 — рассрочки нет. `schedule({price, downPct ≥ downMinPct, months ≤ maxMonths, step 1|3})`: взнос в `start`, затем ⌊months/step⌋ платежей в `addMonths(start, k·step)` по `round((price − down)/count)`, последний — остаток, Σ = `price`. Цена = цене при 100 % оплате (D11). Эталоны при epoch 2026-11-01: tz-1 **4**, tz-2 10, oy-1 10, oy-2 19. Предоставляет СЗ очереди, текст — 70. **Вне MVP:** «Как выгоднее», NPV (02 §6.1 № 15–16) — P1; «Продам позже», стоимость владения, маткапитал полем — P2; субсидия застройщика выключена.

## 10.19 `offers.yaml` (`Promo`, схема — §7.3 А1)

`appliesTo: {projectIds, kinds: ('apartment'|'townhouse'|'parking')[], features?, formats?: 'flat'[]}`, `discount: {type: 'percent', value}`; `title` — H1 T20, `seoTitle` ≤ 40, оба без цифр и %; `chip` — с числом; `conditions` — текст 70 §70.6.2.

| id | start → end (anchor) | organizer | Применение | `title` · `seoTitle` · `chip` |
|---|---|---|---|---|
| `vl-pervye-20` | 2026-11-14 → 2026-12-15 (+13…+44) | `sz-vl` | 20 квартир vl-1 `flat`, первые по (`price` ↑, `id` ↑), `limit 20`; −3 % | «Скидка на старте продаж «Высокого луга»» · «Скидка на старте продаж» · «−3 % · до {end:date}» |
| `tz-terrasy-5` | 2026-11-01 → 2027-03-01 (+0…+120) | `sz-tz` | квартиры ТЗ с `terrace`; −5 % | «Скидка на квартиры с террасой в «Тихом затоне»» · «Скидка на квартиры с террасой» · «−5 % · до {end:date}» |
| `oy-parking-30` | 2026-11-01 → 2027-03-31 (+0…+150) | `sz-oy` | машино-места ОЯ при покупке квартиры ОЯ; −30 % | «Скидка на машино-место в «Ольховом яре»» · «Скидка на машино-место» · «−30 % на машино-место · до {end:date}» |

Одна акция на лот, нейтральна к оплате; активна при `start ≤ asOf ≤ end`; T20 — при `end ≥ asOf − 30` (D54); из карточек, чипов, фидов, фильтра `promo` истёкшие исключаются сразу; до `end` < 7 дней — ошибка PR; `priceValidUntil = min(end, asOf + 30)`; размер скидки — первая строка `<dl>` T20; `start`, `end` — в `Base` `dates` (D83). `fixPrice` нет; «Осталось N» — P1.

## 10.20 `documents.json` и PDF

```ts
interface DocumentItem { id; projectId: ProjectId|null; phaseIds: ID[]; type: 'rns'|'declaration'|'zos'|'land'|'expertise'|'ddu-sample'
  |'dkp-sample'|'rve'|'report'|'uk-contract'|'acceptance'|'booking-sample'|'transfer-act'; title; number; date: ISODate; issuer; pages: number;
  file: string /* /files/dokumenty/{zk|company}/{id}.pdf */; eisgsUrl: 'https://xn--80az8a.xn--d1aqf.xn--p1ai/'; version: 1; demo: true }
```

29 документов (номер и дата — из `projects.yaml`, иначе `00-0000-{Y}`): ТЗ и ОЯ — по 7 (rns, declaration, zos, land, expertise ТЗ 2024-02-26 / ОЯ 2025-05-28, ddu-sample 2024-04-15 / 2025-07-07, report «за {{q 2026-Q3}}» 2026-10-30); vl-1 — 6 (без report; expertise 2026-09-15, ddu-sample 2026-10-28); СГ — rve sg-1, rve sg-2, dkp-sample; СЛ — rve sl-1, dkp-sample; компания — uk-contract, acceptance, booking-sample, transfer-act; у vl-2 нет. **`make-pdf.mjs`** (prebuild, D63): **один шаблон «Образец документа»** — шапка (`title`, `issuer`), № и дата, таблица полей по `type`, колонтитул каждой страницы — текст 70 §70.15.4 обычным регистром («Образец · демо…»); без гербов, печатей, подписей; Playwright `page.pdf()`, A4, ≤ 150 КБ; кеш по sha256, `public/files/dokumenty/**` в `.gitignore`. Тест: 29 PDF ≤ 150 КБ, «Образец · демо» в `pdftotext` каждой страницы.

## 10.21 Ход строительства (в `projects.yaml`)

```ts
interface ConstructionUpdate { id /* `${zk}-${yyyy-mm}` после сдвига */; date: ISODate; text: string /* 40–80 слов */;
  progress: { buildingId; stage: 'pit'|'frame'|'roof'|'facade'|'engineering'|'finishing'|'landscaping'; pct: number; floorsDone?: number }[];
  media: ID[] /* кадр media-shotlist, 1 на месяц */ }
```

ТЗ и ОЯ, 2026-07-25, 08-25, 09-25, 10-25; `pct`: ТЗ `k1–k3` 62 → 66 → 70 → 74 (фасад, инженерия); `k4–k6` 38 → 43 → 48 → 53 (каркас закрыт: 9, 8, 7 эт.); ОЯ `k1–k3` 41 → 46 → 51 → 56 (кровля); `k4–k6` 12 → 16 → 21 → 26 (каркас: 3, 3, 2 эт.). **Единственный источник** процентов и стадий для T11 и промптов `BUILD-*` (`media-shotlist.gen.py` читает `progress`, D47, D95). Инварианты: даты ≤ `asOf`; `pct` по (корпус, этап) не убывает; только `unfinished`, не `concept`.

## 10.22 Новости и гайды

Схемы `NewsItem`, `GuideItem` — §7.3 А1 (в `src/types/catalog.ts`; `content.config.ts` импортирует): `h1` обязателен и ≠ `title`, `description` без «Демо-проект» (D33), `cover` — кадр с `~1x1` и `~4x3` (D95), поле обновления — `updatedDate`; `kind: 'news'|'construction'|'sales'|'company'`; `date` — `legendDate`, ≤ `asOf`; у гайда с `market: true` даты рынка — литералами (D7). **Контент-план** (6 новостей, 3 гайда) — канон **50 §50.13** (D67). Требования данных: у `concept` новостей `sales` нет; числа — токены; новость с `promoId` или ценой заканчивается `<Disclaimer kind="offer">` и Dz (D105 п. 3); Н5 `start-prodazh-vysokiy-lug` — анонс «Старт продаж «Высокого луга» — {{d 2026-11-14}}» с `data-before`/`data-after` (D83).

## 10.23 `company.ts` (D96; схема и неупомянутые значения — §7.3 А3)

`legal`: `{name: 'ООО «ГК „Окоём“»', inn: '0000000000', ogrn: '0000000000000', address: '123000, Москва, Ольшаный бульвар, 12'}` (нули — только `#rekvizity` и юр. документы, D32); `founded: 2011` (`legendYear`), `city: 'Красногорск'`; `phone: '+7 (495) 000-00-00'`; `email: {sales: 'sales@okoem.example', privacy: 'privacy@okoem.example'}`; `channels`: `max`, `vk` — `enabled: true`, `telegram.chat: false`, `whatsapp.enabled: false`, все `url` — `/o-proekte/#messendzhery` (D34, D84; `bot` — P1); `bank: {name: 'АО «Банк-партнёр» (демо)', license: '№ 0000'}`; `partner.commissionPct`: `{oy: [3, 4], tz: [3, 4], vl: [2.5, 3], sl: [2.5, 3], sg: [4, 5]}` (D57); `processors` (демо — категории, `name: '(демо: категория)'`, `address: 'Россия'`): «Хостинг и приём заявок», «CRM», «Почтовый сервис», «Мессенджеры MAX и ВКонтакте» — без телефонии и записи звонков; `team: 400`, `landHa: 46`. `salesOffices` (часы и телефон общие): `office-main` «Офис продаж», Москва, Ольшаный бульвар, 12 (все ЖК; у sg и sl — основной); `office-tz` «Павильон продаж «Тихий затон»», Дмитровское шоссе, 26 км; `office-oy` «Павильон продаж «Ольховый яр»», Апрелевка, Киевское шоссе, 24 км; `office-vl` «Демонстрационный зал «Высокий луг»», Звенигород, `showroom: true`.

**`companyFacts()`** (D100; литералов в шаблонах нет): сдано = Σ `early.queues.m2` + Σ `area` лотов `built` (с ТХ), вниз до 5 000: 102 894 → «более 100 000 м²»; `keys: {onTime: 9, total: 9}` — очереди с `keysFact ≤ keysByDdu` («Ключи по 9 из 9 очередей переданы не позже срока по договору»); передано = Σ `early.units` + проданные в `built` = 610 + 447 + 64 = **1 121** (брони не считаются); строится — Σ `area` и число лотов `unfinished` не `concept`: 98 313 → «≈ 95 000 м²», 1 354; `floorsMax: 9`; 46 га, ≈ 400. `[legend-sync]`: 9 из 9, 1 121, 1 354 — точно, м² — ± 10 % к §2.1.

## 10.24 POI, генплан, локация

```ts
interface Poi { id; kind: 'school'|'kindergarten'|'clinic'|'shop'|'park'|'water'|'sport'|'transport'; name; walkMin?; driveMin?;
  xy: XY /* в координатах location/{zk}.json */; source: { title: 'Легенда демо-проекта'; method: 'оценка, не замер'; asOf } }
interface GenplanFile { zk: ProjectId; viewBox: [0, 0, 1000, number]; northDeg: number; scaleM: number /* м на 100 ед. */;
  buildings: { buildingId; poly: XY[]; label: XY; sections: { sectionId; poly: XY[] /* первое ребро — фасад T */ }[] }[];
  plots?: { lotId; poly: XY[] }[] /* участки ТХ */; roads: XY[][]; water?: XY[][]; green?: XY[][]; entrances?: XY[]; labels?: { text; xy: XY }[] }
interface LocationFile { id: ProjectId | 'portfolio'; viewBox: [0, 0, 1000, 750]; mkad: XY[]; highways: { name; path: XY[] }[];
  rail?: XY[][]; water?: XY[][]; forest?: XY[][]; pins: { id /* projectId · salesOfficeId */; xy: XY }[] }
```

Файлы `src/data/genplan/{zk}.json`, `src/data/location/{zk|portfolio}.json` — рисует plans, схема — здесь. Генплан ВЛ — только vl-1 (D82); `/kontakty/` — `portfolio` с пинами `salesOffices` (D64); `office` — P1. **`genplan.test.ts`** (plans): полигон у каждого `Building` и `Section` очередей не `concept`, секция внутри корпуса; нормаль первого ребра секции = `azimuthDeg` ± 5°; `plots` — у каждого ТХ; `Poi.xy` и `pins` — в `viewBox`; у каждого ЖК пин в `portfolio`.

POI — по 6 на ЖК (мин. пешком, «а» — на авто): **СГ** бор 38 га с терренкуром 4 км (0), школа (12), детский сад в квартале (3), поликлиника (10 а), супермаркет (6), ж/д станция (12 а). **СЛ** липовый парк 6 га (0), флигель с бассейном (2), школа (15 а), детский сад (8), медцентр (10 а), магазин (5). **ТЗ** набережная 900 м у Пестовского водохранилища (2), пирс на 24 лодки (5), школа (15), детский сад в квартале (4), поликлиника (12 а), ж/д станция (15 а). **ОЯ** лесной овраг 14 га (1), школа в 900 м (12), детский сад на 150 мест (5), поликлиника (8 а), супермаркет (7), станция «Апрелевка» (10 а). **ВЛ** берег Москвы-реки (3), луг 9 га (0), демонстрационный зал (2), школа (12 а), детский сад (10 а), центр Звенигорода (10 а). Без номеров и брендов; в `prod` — реальные POI с замером.

## 10.25 Фиды — источники данных (D92, D93)

XML, профили, `feeds-assert` — 50; маппинг — 02 §11. **YRL `realty`:** офферы — `inSale` (627: 625 квартир + 2 ТХ); `internal-id` = `lot.id`; `url.lot()`; первым — `<image tag="plan">` `/plans/{zhk}-{plan}{-m}.png` (≥ 1 200 px; копий под `lotId` и `/feeds/img/` нет); `living-space`/`kitchen-space` = `areaLiving`/`areaKitchen`; `rooms` = `roomsLegal`, у студии `studio` (D21); `built-year`, `ready-quarter` — сдвинутый `readyQuarter`; `building-state` — `feedBuildingState`; `sales-agent` — телефон компании и `developerName`; координат нет вне `prod`; `yandex-building-id` = `Project.feed.yandexBuildingId`, `yandex-house-id` = `Building.feed.yandexHouseId` (демо `'0'`, в `prod` ненулевой обязателен); `creation-date` = max(`phase.salesStart`, первая дата URL в `published-urls.lock`) `T10:00:00+03:00`, без `asOf`; `last-update-date` = `lot.updatedAt`. **YML** «Квартиры в ЖК»: строки-группы — комнатные `tip` опубликованных T05 (`categoryId` 10–14), `price from` = `lotStats().min`; у ЖК < 20 свободных (СГ, СЛ) или у типа < 3 — строки-планировки `id="{zhk}-{plan}"`, `url` T07, `price from` — минимум свободных лотов планировки, `picture` `/plans/{zhk}-{plan}.png`. **`feedDescription(lot | zhk)`** (офферы, группы, строка ЖК в `llms.txt`): строящиеся — «Застройщик — {developerName}. Проектная декларация — на наш.дом.рф. Изображения — визуализация. Цена на {asOf}, не оферта.»; `built` — «Продавец — {developerName}. Дом введён в эксплуатацию {rve.date}.»; при `site.demo` + «Демо-проект: компания вымышленная.».

## 10.26 API `lib/catalog` и проекции (§7.3 А2)

`load.ts`: `getCatalog()` (мемо, всё §10.4–10.24 после сдвига, лоты с производными). `status.ts`: `saleState`, `projectSaleState`, `salesOpen`, `hasPage`, `inSale`, `feedBuildingState`, `viewLine`. `indexes.ts`: `byId.*`; `lotsOf({projectId?, phaseId?, buildingId?, floorPlanId?, tip?, facet?})`; `lotStats(set)` → `{count, min, max, minPpm, maxPpm, Smin, Smax, plans, asOf}`; `fromLabel(min)` → «от 19,5 млн ₽» = `ceil(min/1e5)/10`; `zhkFacts(zhk)` — 10 чисел «Факты о ЖК» (50 §50.13; ВЛ — vl-1, D82); `companyFacts()`; `similar(lot, 8)` — тот же ЖК, ± 15 % площади, ± 20 % цены; `sameLayoutOtherFloors(lot)` ≤ 8; `quizBuckets()` — квантили P20…P80 свободных (округление 1 / 5 млн), VIP — от `vipThreshold`; `parking()`, `storage()`, `activeOffers()`, `explication()`, `familyLimitPrice()`, `getQueueLegal(id)`, `feedDescription()`, `legalTokens()`. `pricing.ts`: `ppmFrom`, `priceOld`. Счётчики и «от» — только отсюда; компоненты читают только проекции.

**Проекции** `LotView`, `ZhkView`, `PlanView` — 20 §20.4 плюс поля данных: `LotView` — `roomsLegal`, `euro`, `title` по D21 («1-комнатная (евро-2) · 43,8 м²»), `finishOptions`, `plan.mirrored`, `promo {slug, chip, end}`, `view` — §10.12; `ZhkView` — счётчики и диапазоны ВЛ только по vl-1 (D82); `PlanView` — `roomsLegal`, `euro`, `explication`. `QueueLegal` (поля — §7.3 А2): у `ddu` поля ч. 7 ст. 28 обязательны; у `dkp` (`built`) `rns`, `declaration`, `zos`, `land`, `escrowBank` — `null`, `rve` обязателен; `escrowBank` = `declaration.escrowBank ?? company.bank`. ИНН и ОГРН проекции не отдают (D32).

**Токены 70 → данные** (`legalTokens()`; `legal-tokens.test.ts`: каждый `{token}` из `src/content/legal/*.md`, `src/content/pages/**`, `disclaimer.ts` разрешается):

| Было в 70 | Имя в данных |
|---|---|
| `permit.*` · `commissioning` · `commissioningFact.*` | `queue.rns.{number,date}` · `queue.readyQuarter` · `queue.rve.{number,date}` |
| `developer` · `declaration.commercialName` · `escrowBank.*` | `queue.developerName` · `queue.commercialName` · `queue.escrowBank.{name,license}` |
| `company.{legalName,inn,ogrn,address}` · `company.hours` | `company.legal.{name,inn,ogrn,address}` · `company.hours.{from,to}` |
| `warranty.{object,equipment,finishing}` | `company.warranty.{structureYears,equipmentYears,finishYears}` |
| `subsidyYears` · `minDown` · `ageMin`, `ageMax` · `creditor.site` · `programs.asOf` | `program.subsidyMonths / 12` · `program.minDownPct` · `program.eligibility.{ageMin,ageMax}` · `creditor.conditionsUrl` · `mortgagePrograms.asOf` |
| `stats.queuesOnTime`, `stats.queues` · `portfolio.floorsMax` | `companyFacts().keys.{onTime,total}` · `companyFacts().floorsMax` |

## 10.27 P1 и P2

**P1:** `status.json` и «Осталось N»; `priceHistory` (26 точек `asOf − 7k`) и «₽/м² по корпусам»; IT-ипотека (программа, комбо, `pskRange`, эталоны № 6, 16, `purchase: 'it'`); «Как выгоднее», «Мой бюджет», шаг квиза «Платёж»; `firstObstacleM`, `aboveCanopy`; страницы коммерции, паркинга, кладовых; месяцы стройки; комбо `single`; военная ипотека; `LocationFile` `office`. **P2:** поштучные паркинг и кладовые; стоимость владения, «Продам позже», маткапитал полем; `CatalogSource = profitbase`, кадастр, площадь БТИ.

---

## 10.28 Тесты модуля

`npm run test:data` (в `verify`): `legend`, `schema`, `generate` (sha256, снимки штук и статусов), `pricing`, `status`, `view` (+ `viewLine`), `client`, `mortgage`, `psk`, `installment`, `programs`, `offers`, `documents`, `facts`, `legal-tokens`, `landings` (снимок §10.8, с core). `plan`, `plan-target`, `genplan` — plans на схемах модуля. qa-gates: `[legend-sync]` — данные = SPEC §2 (количества, коридоры и вложенность, статусы, факты D100, паркинг 24/8/290/200, кладовые 12/6/170/140, коммерция 26/19); `[concept-totals]` — ВЛ = vl-1.

## 10.29 Критерии готовности (зона data)

**Фаза 0, до `contracts-v1`:** 1) `src/types/catalog.ts` со схемами §7.3 А1–А2, `astro check` 0; 2) файлы §10.1 зоны data по модулю (43 планировки, 21 шаблон, 44 корпуса и блока ТХ, ранние очереди, `seo`, `feed`), `[legend-sync]` зелёный; 3) генератор: 1 900 квартир, 58 ТХ, 26 помещений, повтор — тот же sha256, инварианты и снимки §10.10; 4) генератор читает `plans/derived.json`, L03 проходит `plan.test.ts`; 5) сборка при `LEGEND_EPOCH=2027-02-01` без ошибок, клиентский JSON — 670 строк ≤ 16 КБ br; 6) `pricing` 10/10, эталоны калькуляторов MVP — на эталонной реализации (боевую делает buy); 7) `landings.json` = §10.8 (с core), `seo.test.ts` — title, H1, description 670 лотов уникальны (D90).
**Фаза 1:** проекции, `legalTokens()`; 29 PDF; фиды проходят `feeds-assert`; каталог пересобран на `derived.json` всех 43 планировок; первая неделя — спайк d (1 958 лотов, с qa) в бюджете SPEC §5.
**Сдача:** `test:data` зелёный, `zone-guard data` чист, повторная генерация не меняет `src/data/catalog`, литералов легенды в шаблонах нет.

---

## 10.30 Вопросы к ядру

Вопросы 1.0 закрыты (§1.1): 1 — D2; 2 — D3; 3, 4, 9 — D104; 5 — D100; 6 — D62; 7 — D7, D105; 8 — D78; 10 — D21. Новые:

11. **`s-otdelkoy` и Г5 (D67, D94).** На каталоге T16 `/kvartiry/s-otdelkoy/` не проходит `maxZhkShare` (oy — 372 из 383, 0,97), T05 `oy` — долю от T04 (1,00); Г5 ведёт на неопубликованный URL (`link-graph`). Предложение: `money[]` Г5 — T04 `olhovyy-yar` и T03 `sosnovaya-gryada` (отделка в цене), `s-otdelkoy` — только фильтр. → **Закрыт уточнением D67** (spec-consistency): `s-otdelkoy` — только при строке в `landings.json`, запасные `money[]` — по 50 §50.13 (T04 `oy`, T03 `tz`).
12. **D75 и §7.2.** «`derive.mjs` пишет в блок `catalog.config.ts`» — запись plans в файл data. В модуле — `src/data/plans/derived.json` (глоб plans), `catalog.config.ts` импортирует. Подтвердить.

---

## 10.31 Журнал ревью

Ревью 1.0: `docs/reviews/spec-review-{business,seo,tech-perf,legal}.md`. ✅ принято · ◐ частично · ❌ отклонено.

| Находка | P | | Что сделано · почему |
|---|---|---|---|
| Бизнес 3 · тех 3: 42 геометрии вручную, Σ ± 0,01 | P0 | ◐ | По D75: черновик `scaffold.mjs` по 12 мастерам, геометрия — источник правды (`derived.json`), цели ± 3 %, точная Σ — 9 фикстурных, оверрайды, фаза 0 — L03 + 5 архетипов (§10.6–10.7). Не `compose.ts` на сборке: черновик в git агент видит и правит |
| Тех 14: нет раскладки «шаблон → pos» | P1 | ◐ | 21 шаблон и корпуса — вывод прототипа (§10.5); штуки — вывод, корректора нет, гейт — доли и размещение. `views` и поворот не храним — их дают `at`, азимуты 90 §90.3 и `placement()`. ТЗ К6 — 4/6/5 (итог 78); сити-вилла не занимает позицию этажа 2 (иначе vl-1 — 89) |
| Тех 15 · 7 · 17 · 30 | P1–P2 | ✅ | `GenplanFile`, `LocationFile`, `genplan.test.ts` (§10.24); JSON `fl`, `vs`, `sec`, `sun`, `roomsLegal` (§10.14); `explication()` (§10.7); PNG фидов — `/plans/…` (§10.25) |
| SEO 3 · 9 · 12 · 11 | P1–P2 | ✅ | План — 50 §50.13, схемы §7.3 А1 (§10.22); `Project.seo` с топонимами округов (§10.4); `statusDate`, `updatedAt`, `creation-date`, `yandexBuildingId` по D93 |
| Право 11: токены 70 ≠ схемам | P1 | ✅ | `QueueLegal`, `company.ts` по §7.3 А3, `ageMin`, таблица соответствия, `legal-tokens.test.ts`; `creditorSite` = `conditionsUrl` (§10.26) |
| Право 20: «%» в заголовках акций | P1 | ✅ | D54: `title`, `seoTitle` без цифр (и без «20»), `chip` с числом, −3 %, `fixPrice` нет (§10.19) |
| Право 6 · 9 · 16 · 17 | P2 | ✅ | `early.queues[]` (§10.4.2); `installment: null` у `built` (и у vl-1, D50); Н5 — анонс с токеном (§10.22); в `processors` телефонии нет, текст согласия — 70 |
| Бизнес 18 · 19 · 25 | P2 | ✅ | `priceHistory` и «Осталось N» — P1; `finishOptions` (§10.9) |

Сверх ревью: `epoch()` без env — anchor, `{{m}}` (D7); `familyFit`/`itFit` удалены (D85); IT — `draft` (D50); один шаблон PDF (D63); `viewLine()` (D66); ВЛ — vl-1 (D82); ГК — агент (D81); посадочные по `roomsLegal` — 17 + 10 (§10.8); факты 102 894 и 98 313 дают те же формулировки D100. Отклонённых находок нет.
