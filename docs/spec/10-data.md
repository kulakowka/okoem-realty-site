# 10-data — данные, генератор каталога, калькуляторы, планировки

> **Модуль SPEC v1.0, 01.11.2026.** Детализирует ядро (D2–D3, D6–D25, D47, D50–D54, D63, D65–D67; §2; §3 п. 3–4, 8, 10–11; §6.6), ядро главнее. Числа пересчитаны скриптом — это эталоны тестов. Всё без пометки P1/P2 — **MVP**. **Вопросы к ядру — §10.30.** «Почему» — отчёты 01, 02, 06–09 по ссылкам на месте.

---

## 10.1 Файлы и конвейер

| Файл | Зона | § |
|---|---|---|
| `src/data/projects.yaml` — история, 5 ЖК, 9 очередей, СЗ, декларации, паркинг, кладовые, стройка, POI | data | 10.4, 10.21, 10.24 |
| `src/data/catalog.config.ts` — `SEED`, 43 планировки, корпуса, секции, шаблоны этажей, коммерция | data | 10.5–10.8 |
| `src/data/catalog/{sg,sl,tz,oy,vl}.json`, `manifest.json` — все лоты (генератор, в git) | data | 10.13 |
| `src/data/{offers.yaml,documents.json,market.json,company.ts}` | data | 10.19, 10.20, 10.16, 10.23 |
| `src/data/mortgage-programs.json` (схема — здесь) · `src/lib/{mortgage,psk,installment}.ts` | buy | 10.17, 10.18 |
| `src/data/plans/*.json` (`PlanGeometry`; эталон L03 — data) | plans | 10.7 |
| `src/types/catalog.ts` (все zod-схемы, `contracts-v1`) · `src/lib/catalog/{load,schema,indexes,status}.ts` · `src/lib/pricing.ts` | data | 10.26 |
| `scripts/catalog/{generate,client,rng}.mjs` · `scripts/docs/make-pdf.mjs` | data | 10.10, 10.14, 10.20 |
| `src/lib/legend.ts` | core | 10.3 |

**Конвейер:** YAML + config → `generate.mjs` (anchor-время) → `catalog/*.json` (CI `git diff --exit-code`) → `load.ts` (zod `.strict()`, сдвиг, производные, инварианты — иначе сборка падает) → страницы, фиды, `client.mjs` → `/_astro/catalog.<hash>.json`. TS-данные — стираемый синтаксис (Node 24 без сборки), YAML — `yaml` 2.x. Литералов чисел легенды в шаблонах нет.

## 10.2 Общие типы и id

```ts
type ID = string; type ISODate = string /* YYYY-MM-DD, МСК */; type Quarter = `${number}-Q${1|2|3|4}`; type Rub = number; type M2 = number;
type XY = [number, number]; type ProjectId = 'sg'|'sl'|'tz'|'oy'|'vl'; type Band = 'low'|'mid'|'high'|'roof';
type SaleState = 'concept'|'presale'|'sale'|'built'; type BuildState = 'unfinished'|'constructed'|'commissioned';
type LotStatus = 'free'|'reserved'|'sold'|'closed'; type FinishId = 'none'|'prefinish'|'final'|'design';
type ViewId = 'water'|'valley'|'forest'|'ravine'|'park'|'meadow'|'yard'|'street';  // порядок = биты JSON
type Feature = 'terrace'|'garden'|'twoLevel'|'penthouse'|'fireplace'|'masterBedroom'|'walkInCloset'|'laundry'|'twoBaths'
  |'guestWc'|'study'|'cornerGlazing'|'windowsTwoSides'|'highCeiling'|'kitchenSeparate'|'privateEntrance'|'storageIncluded';
type Source = { title: string; url?: string; asOf: ISODate; method?: string };
// src/types/catalog.ts: каждый интерфейс модуля = z.object({...}).strict(), тип = z.infer; zod — версия по 60-tech
export const legendDate = () => z.string().regex(/^\d{4}-\d{2}-\d{2}$/).brand<'LegendDate'>();  // load.ts сдвигает (§10.3)
export const legendQuarter = () => z.string().regex(/^\d{4}-Q[1-4]$/).brand<'LegendQuarter'>();
export const ApartmentStored = LotBase.extend({ kind: z.literal('apartment'), sectionId: z.string(), pos: z.number().int().positive(),
  layoutId: z.string().regex(/^L\d{2}$/), area: z.number().multipleOf(0.1), /* … поля §10.13 */ }).strict();
export type ApartmentStored = z.infer<typeof ApartmentStored>;
```

`id`: ЖК `oy`; очередь `oy-2`; корпус `oy-k5`; блок ТХ `sg-t3`; секция `oy-k5-s1`; квартира `oy-k5-145`; ТХ `sg-t3-2`; коммерция `tz-k4-p2`; планировка `L03`, `T01`; `FloorPlan` `oy-2e-44m`. Номер квартиры — сквозной в корпусе: секции ↑, этажи снизу вверх, `pos` ↑; двухуровневая — по нижнему этажу; ТХ — номер в блоке. URL — только `lib/routes.ts`; числа — `Intl.NumberFormat('ru-RU')`, площадь 0,1 м², ppm кратен 100.

## 10.3 Время легенды — `lib/legend.ts` (core)

```ts
export const ANCHOR = '2026-11-01';
export function epoch(): ISODate;  // env LEGEND_EPOCH, иначе дата сборки в Europe/Moscow; в тестах '2026-11-01'
export const deltaDays: number;  // epoch − ANCHOR
export const d = (iso) => …;  // + deltaDays дней
export const q = (qq) => …;  // + round(deltaDays / 91) кварталов
export const y = (year) => …;  // + floor(deltaDays / 365)
export const asOf = () => epoch();
```
`epoch()` читает `process.env.LEGEND_EPOCH` (не `astro:env`): модуль импортируют и Astro, и prebuild-скрипты. Сдвигает только `load.ts` (zod-`transform` полей `legendDate()`, `legendQuarter()`, `legendYear()` всех файлов данных и фронтматтера); `market.json` и `mortgage-programs.json` не сдвигаются (D7). Год в номере документа — токен `{Y}` (год сдвинутой `date`). В Markdown даты легенды — токены `{{d 2026-11-14}}`, `{{q 2027-Q2}}`, `{{y 2011}}` (гейт `[legend-dates]`). Тесты: Δ 92 (`2027-02-01`) → `d('2026-11-14') = '2027-02-14'`, `q('2027-Q2') = '2027-Q3'`, `y(2011) = 2011`; Δ 400 → `y(2011) = 2012`; Δ 0 — тождество.

## 10.4 `projects.yaml`

### 10.4.1 Схема (zod 1:1, `.strict()`)

```ts
interface Root { legend: { anchor: '2026-11-01'; seed: 20261101; priceScenario: 'a'|'b' /* b выключен, D71 */ };
  early: { units: 610; m2: 48000; queues: [id: string, keysByDdu: Quarter, keysFact: Quarter][] };
  developers: { id: ID; legalName: string }[] /* ИНН, ОГРН — нули, «(демо)» */; declarations: Declaration[]; projects: Project[] }
interface Declaration { id; projectId; developerId; phaseIds: ID[]; commercialName; rns: { number; date };
  declaration: { date; url }; zos: { date }; land: { kind: 'own'|'lease'; date }; escrowBank: 'demo-bank' }
interface Project { id: ProjectId; slug; name; class: 'business'|'business_plus'|'premium'; formats: ('club'|'midrise'|'townhouse'|'roofHouse')[];
  locality; address; highway; kmFromMkad: number; minsToMkad: { am; pm; method }; usp: string[]; ukTariff: [Rub, Rub];
  classSpec: Record<string, string|number>;  /* 01 §5.4 построчно */  finish: { base: FinishId; upgrades: { id: FinishId; ppmAdd: Rub }[] };
  pricing: { base; lambda; areaAnchor?; areaSlope?; corridor: [Rub, Rub]; budget: [Rub, Rub]; townhouse?: Sub; roof?: Sub };  // Sub = {base, lambda, corridor, budget}
  views: { sides: ViewId[]; sectorDeg: [number, number]; horizonKm: Partial<Record<ViewId, number[]>> /* по полосам */; near: Partial<Record<ViewId, string>> };
  developerId; salesOfficeId; phases: Phase[]; poi: Poi[]; construction: ConstructionUpdate[] }
interface Phase { id; n; state: BuildState; contract: 'ddu'|'dkp'|null; readyQuarter: Quarter; keysByDdu?; keysFact?; salesStart?: ISODate;
  declarationId?; commissioning?: { number; date } /* РВЭ */; sales: { free; reserved; closed } /* sold = остаток */; salesTh?: Phase['sales'];
  priceSteps: { date; pct }[]; installment?: { downMinPct: number; maxMonths: number|'auto' };
  parking: { count; free; priceFrom?; priceTo? }; storage: { count; free; areaFrom?; areaTo?; priceFrom?; priceTo? } }  // агрегаты, D25
```

### 10.4.2 Данные (даты — anchor)

```yaml
legend: {anchor: 2026-11-01, seed: 20261101, priceScenario: a}
early: {units: 610, m2: 48000, queues: [[e1,2014-Q4,2014-Q4],[e2,2015-Q4,2015-Q3],[e3,2016-Q4,2016-Q4],
        [e4,2017-Q4,2017-Q4],[e5,2018-Q4,2018-Q3],[e6,2019-Q4,2019-Q4]]}  # [id, keysByDdu, keysFact]
developers:  # gk ООО «ГК «Окоём»» (оператор ПДн, продавец), sz-sg «СЗ «Окоём Гряда»», sz-sl «…Липы», sz-tz «…Затон», sz-oy «…Яр», sz-vl «…Луг», uk ООО «Окоём Сервис»
```

| Декларация | Очереди · СЗ | РНС (номер, дата) | Декларация · ЗОС · земля |
|---|---|---|---|
| `tz-decl` | tz-1, tz-2 · sz-tz | `50-00-000001-{Y}`, 2024-03-18 | 2024-03-22 · 2024-04-12 · own 2023-11-20 |
| `oy-decl` | oy-1, oy-2 · sz-oy | `50-00-000002-{Y}`, 2025-06-10 | 2025-06-16 · 2025-07-04 · lease 2024-12-10 |
| `vl1-decl` | vl-1 · sz-vl | `50-00-000003-{Y}`, 2026-10-02 | 2026-10-06 · 2026-10-27 · own 2026-03-02 |

`commercialName` = имя ЖК, `declaration.url` = `https://xn--80az8a.xn--d1aqf.xn--p1ai/`, `escrowBank: demo-bank`.

**ЖК** (`classSpec` — 01 §5.4 как есть; `salesOfficeId` — `office-{zk}`, у sg и sl `office-main`; `corridor` и `budget` — SPEC §2.2 Б, в т. ч. ТХ и ДнК):

| Ключ | `sg` | `sl` | `tz` | `oy` | `vl` |
|---|---|---|---|---|---|
| slug · class · formats | `sosnovaya-gryada` · business_plus · club, townhouse | `starye-lipy` · premium · club | `tihiy-zaton` · business_plus · midrise | `olhovyy-yar` · business · midrise | `vysokiy-lug` · premium · club, roofHouse, townhouse |
| locality · км · мин утро/вечер | г. о. Истра · 27 · 30/40 | Одинцовский г. о. · 14 · 30/45 | Мытищинский г. о. · 26 · 35/50 | Наро-Фоминский г. о., Апрелевка · 24 · 35/50 | Одинцовский г. о., Звенигород · 46 · 45/60 |
| highway · ukTariff | Новорижское · 85–110 | Рублёво-Успенское · 160–220 | Дмитровское · 85–110 | Киевское · 65–75 | Звенигородское · 160–220 |
| finish | final | none; design +95 000 | prefinish; final +30 000 | final | prefinish; final +28 000, design +85 000 |
| pricing | 349 000 · 0,55; ТХ 338 000 · 0,50 | **653 000 · 0,58** | 328 000 · 0,50 · A0 60 · 0,002 | **290 000** · 0,64 · A0 70 · 0,001 | **465 000 · 0,84**; ТХ 367 000 · 0,60; ДнК 595 000 · 1,00 |
| sides · сектор, ° | forest, yard · 60–90 | park, yard · 90–140 | water, forest, yard, street · 120–180 | ravine, park, yard, street · 90–150 | valley, meadow, yard · 150–220 |
| horizonKm | forest [0.04, 0.6]; yard [0.05, 0.05] | park [0.03, 1.8]; yard [0.04, 0.04] | water [1.4, 4, 7]; forest [0.06, 0.8, 2.5]; yard [0.05, 0.05, 0.06]; street [0.1, 0.3, 0.8] | ravine [0.06, 1.5, 3]; park [0.05, 0.6, 1.2]; yard [0.05, 0.05, 0.06]; street [0.1, 0.3, 0.6] | valley [8, 12, 14]; meadow [0.4, 1.2, 14]; yard [0.05, 0.06] |
| near | forest: «Сосны в {m} метрах» | park: «Липы в {m} метрах» | water: «Вода в {m} метрах»; forest: «Лес в {m} метрах» | ravine: «Овраг в {m} метрах»; park: «Парк в {m} метрах» | meadow: «Луг в {m} метрах» |

`address` — «{шоссе}, {км} км, квартал «{ЖК}»»; `usp` — фишки §2.2 А; `minsToMkad.method` — «Яндекс Карты, вт–чт, медиана 4 недель, 7:30 и 19:00 (оценка)».

**Очереди** (`priceSteps` tz-1/tz-2: 2026-06-07 +1,5; 2026-10-04 +1,0; oy-1/oy-2: 2026-06-07 +2,0; 2026-09-13 +1,5; у остальных пусто):

| Очередь | state · contract | ready · keysByDdu · keysFact | salesStart · документ | sales free/res/closed | installment | parking count/free · ₽ | storage count/free · м² · ₽ |
|---|---|---|---|---|---|---|---|
| sg-1 | commissioned · dkp | 2022-Q4 · 2023-Q1 · 2022-Q4 | 2019-06-01 · РВЭ `50-00-000101-{Y}` 2022-12-20 | 3/1/0 | 50 % · 6 | 200/6 · 1,6–2,2 млн | 30/5 · 3,5–7,0 · 525 000–1 260 000 |
| sg-2 | то же | 2024-Q3 · 2024-Q4 · 2024-Q3 | 2021-09-01 · РВЭ `…102-{Y}` 2024-09-10 | 8/2/0; ТХ 2/1/0 | 50 % · 6 | 230/18 · то же | 30/7 · то же |
| sl-1 | то же | 2025-Q4 · 2026-Q1 · 2025-Q4 | 2023-03-01 · РВЭ `…103-{Y}` 2025-11-20 | 6/2/0 | 50 % · 6 | 144/8 · 4,2–5,6 млн | 40/6 · 4,0–9,0 · 1 000 000–2 700 000 |
| tz-1 | unfinished · ddu | 2027-Q2 · 2027-Q3 | 2024-04-20 · `tz-decl` | 82/9/15 | 30 % · auto | 240/130 · 1,7–2,4 млн | 120/70 · 3,2–7,8 · 512 000–1 482 000 |
| tz-2 | то же | 2027-Q4 · 2028-Q1 | 2024-04-20 · `tz-decl` | 154/9/31 | 30 % · auto | 250/160 · то же | 140/100 · то же |
| oy-1 | то же | 2027-Q4 · 2028-Q1 | 2025-07-10 · `oy-decl` | 140/9/10 | 30 % · auto | 220/80 · 1,3–1,8 млн | 110/50 · 3,0–7,0 · 360 000–1 050 000 |
| oy-2 | то же | 2028-Q3 · 2028-Q4 | 2025-07-10 · `oy-decl` | 232/10/48 | 30 % · auto | 230/120 · то же | 130/90 · то же |
| vl-1 | то же | 2028-Q4 · 2029-Q1 | **2026-11-14** · `vl1-decl` | 90/0/0; ТХ 12/0/0 | 30 % · auto | 128/128 · 2,6–3,4 млн | 72/72 · 4,0–9,0 · 800 000–2 160 000 |
| vl-2 | unfinished · null | 2029-Q3 | — | 0/0/58; ТХ 0/0/10 | — | 94/0 | 0/0 |

---

## 10.5 `catalog.config.ts` — корпуса, секции, шаблоны

```ts
export const SEED = 20261101, HIGH_CEILING_M = 3.15;
interface BuildingCfg { id; projectId; phaseId; n; name /* «Корпус 4», «Дом 3», «Блок Т2» */; kind: 'house'|'townhouseBlock';
  floors; ceiling; facade; undergroundParking: boolean; feed: { yandexHouseId: string /* демо '0' */ } }
interface SectionCfg { id; buildingId; n; azimuthDeg; lifts; kSection /* 0,98…1,02 */; templates: { floors: [from, to]; templateId }[] }
interface FloorTemplate { id; w; h /* усл. ед. = 100 мм */; core: [x, y, w, h]; positions: Position[] }
interface Position { pos; rect: [x, y, w, h]; layoutId; mirrored: boolean; rotationDeg: 0|90|180|270; views: ViewId[];
  viewsFrom?: { floor; views: ViewId[] }[]; span?: { floors: 2 }; setback?: true; roof?: true }
```

1. **Стояк = `pos`:** на типовых этажах секции `pos` несёт одну планировку. Шаблоны: `first`, `typ`, `top`, у ТЗ `sb` (предпоследний этаж, 2 позиции уступа), у ВЛ `roof`; всего ≤ 24; их же рисует `<FloorScheme>` (plans).
2. `views` — стороны окон по генплану; `viewsFrom` добавляет вид с этажа N.
3. Верх плана (`y` min) смотрит на азимут `azimuthDeg + rotationDeg`, правая сторона +90°, низ +180°, левая +270°; `mirrored` меняет левую и правую.

**Корпуса** (на секцию: этаж 1 / типовой / верхний):

| Очередь | Корпуса | Этажей × секций | 1 / тип / верх | Квартир | Потолок |
|---|---|---|---|---|---|
| sg-1 | `sg-k1…k8` «Дом 1–8» | 4 × 1 | 6/7/7 | 27 × 8 | 3,0 |
| sg-2 | `sg-k9…k12` · `k13, k14` | 5 × 1 | 6/8/6 · 6/7/7 | 36 × 4 · 34 × 2 | 3,15 |
| sg-2 | `sg-t1…t6` | блоки по 6 ТХ: T02 на торцах, T01 × 4 | — | 36 ТХ | 3,0 |
| sl-1 | `sl-k1` · `sl-k2` | 6 × 3 · 5 × 2 | 2/3/1 ПХ · 3/3/1 и 2 ПХ | 45 · 27 | 3,4 |
| tz-1 | `tz-k1`, `k2`, `k3` | 9 × 2, 8 × 2, 9 × 2 | 3/6/4, 3/6/4, 4/7/4 | 98, 86, 114 | 3,0 |
| tz-2 | `tz-k4`, `k5`, `k6` | 9 × 3, 8 × 2, 7 × 2 | 3/6/4 (С3 3/6/3), 4/6/5, 3/6/6 | 146, 90, 78 | 3,15 |
| oy-1 | `oy-k1`, `k2`, `k3` | 9 × 2, 7 × 2, 6 × 2 | 3/7/6, 3/8/3, 6/8/8 | 116, 92, 92 | 2,9 |
| oy-2 | `oy-k4`, `k5`, `k6` | 9 × 2, 8 × 2, 6 × 2 | 3/8/6, 4/8/6, 7/8/8 | 130, 116, 94 | 3,0 |
| vl-1 | `vl-k1…k3` «Дом 1–3» | 4 × 2 | по 15: 3/4/4/3 + ДнК или 3/4/4/4; ДнК — `k1` × 2, `k2`, `k3`; сити-виллы — `k3` × 2 | 30 × 3 | 3,3 |
| vl-1 | `vl-t1…t3` | по 4 ТХ: T04 × 2, T03 × 2 | — | 12 ТХ | 3,3 |
| vl-2 | `vl-k4` · `vl-k5` | 4 × 2 | 15 + 15 (1 ДнК) · 14 + 14 (1 ДнК, 2 сити-виллы) | 30 · 28 | 3,3 |
| vl-2 | `vl-t4`, `t5` | по 5 ТХ: T04 × 1, T03 × 4 | — | 10 ТХ | 3,3 |

ТЗ: на предпоследнем этаже секции 2 позиции `setback`. ДнК — `roof: true`, `floor = floors + 1`, этажность корпуса не меняет. L30 — второй уровень в надстройке, `floor = 6`. Сити-вилла L37 — `floor 1`, `floorTo 2`, `span` поглощает позицию этажа 2. **Коммерция** (`COMMERCIAL`): ТЗ `k1` 3, `k2` 2, `k3` 3, `k4` 3, `k5` 2, `k6` 1; ОЯ по 2 в корпусе.

---

## 10.6 43 планировки

`LAYOUTS` в `catalog.config.ts`; геометрия plans обязана совпасть (§10.7). Площадь приведённая: лоджия × 0,5, терраса × 0,3, сад и участок — 0.

**Комнатность (D20–D21):** `rooms` = `bedrooms + 1` при `euro` (кухня-гостиная), иначе — жилые комнаты (спальни + гостиная); студия — `studio`, `rooms 0`, `roomsLegal null`; `roomsLegal` = спальни при `euro`, иначе жилые комнаты. Слаг = префикс + `-{round(area)}m`, префикс: студия `studiya`; `penthouse` — `penthaus`; `roofHouse` — `dom-na-kryshe`; `cityVilla` — `siti-villa`; ТХ — `taunhaus`; иначе `{rooms}e` при `euro`, `{rooms}k` без него. Примеры: L03 `2e-44m`, L21 `4k-112m`, L39 `dom-na-kryshe-316m`. Зеркальная — та же страница; коллизия в ЖК — `-2` (сейчас нет; тест сверяет снимок 50 слагов).

Признаки: `ter` terrace, `gar` garden, `2lv` twoLevel, `ph` penthouse, `fp` fireplace, `mb` masterBedroom, `wic` walkInCloset, `lau` laundry, `stu` study, `cg` cornerGlazing, `w2` windowsTwoSides, `ks` kitchenSeparate, `pe` privateEntrance; `twoBaths` — с/у ≥ 2, `guestWc` — «г», `highCeiling` — по потолку.

| Код | м² | bed·rooms·legal | kLayout | Наружное, м² | Жилая · кухня | С/у | `win` | Признаки | ЖК: шт. |
|---|---|---|---|---|---|---|---|---|---|
| L01 | 34 | 0·0·— | std | лоджия 3,0 | 23,4 · — | 1 | T | — | oy 64 |
| L02 | 36 | 0·0·— | std | лоджия 3,2 | 24,6 · — | 1 | T | — | tz 37 |
| **L03** | 43,8 | 1·2·1 | std | лоджия 4,03 | 11,55 · 16,80 | 1 | T | wic | oy 140, tz 90 |
| L04 | 48 | 1·2·1 | corner | лоджия 4,4 | 13,2 · 18,6 | 1 | T R | cg w2 | oy 64, tz 44 |
| L05 | 62 | 2·3·2 | std | лоджия 4,0 | 24,8 · 18,2 | 2 | T | — | oy 128, tz 70 |
| L06 | 68 | 2·3·2 | corner | лоджия 4,8 | 26,4 · 20,4 | 2 | T R | cg w2 | oy 64, tz 50 |
| L07 | 78 | 3·4·3 | std | лоджия 4,0 | 33,6 · 22,0 | 1 | T | — | oy 58 |
| L08 | 86 | 3·4·3 | std | лоджия 5,0 | 38,2 · 21,6 | 2 | T | mb wic | oy 57, tz 72 |
| L09 | 104 | 4·5·4 | std | лоджия 5,6 | 50,4 · 22,8 | 2 | T | stu mb | oy 26, tz 18 |
| L10 | 64 | 2·3·2 | garden | патио 30 | 25,2 · 19,4 | 1 | T | gar | oy 13, tz 31 |
| L11 | 92 | 3·4·3 | terrace | терраса 24 | 36,0 · 24,2 | 2 | T | ter | oy 16 |
| L12 | 118 | 4·5·4 | terrace | терраса 30 | 48,6 · 26,0 | 2 | T R | ter mb | oy 10 |
| L13 | 72 | 2·3·2 | std | лоджия 5,2 | 27,2 · 21,8 | 1 | T | — | tz 70 |
| L14 | 98 | 3·4·3 | through | лоджия 5,6 | 41,6 · 24,4 | 2 | T B | w2 | tz 50 |
| L15 | 76 | 2·3·2 | terrace | терраса 22 | 27,8 · 21,6 | 1 | T | ter | tz 40 |
| L16 | 110 | 3·4·3 | terrace | терраса 40 | 42,4 · 26,2 | 2 | T | ter mb | tz 28 |
| L17 | 186 | 3·4·3 | ph | терраса 60 | 76,8 · 34,6 | 2 | T R B | ph ter mb wic | tz 12 |
| L18 | 46 | 1·2·1 | std | лоджия 4,0 | 14,6 · 17,4 | 1 | T | — | sg 60 |
| L19 | 64 | 2·3·2 | std | лоджия 4,4 | 25,6 · 19,0 | 1 | T | — | sg 129 |
| L20 | 96 | 3·4·3 | std | лоджия 5,2 | 40,8 · 23,4 | 2 | T | lau | sg 50 |
| L21 | 112 | 3·4·4 | through | лоджия 5,6 | 61,6 · 12,8 | 2 | T B | w2 ks | sg 44 |
| L22 | 80 | 2·3·2 | garden | сад 50 | 27,6 · 24,8 | 1 | T | gar | sg 51 |
| L23 | 104 | 3·4·3 | terrace | терраса 30 | 40,6 · 25,4 | 2 | T R | ter | sg 56 |
| L24 | 148 | 4·5·4 | terrace | терраса 40 | 60,2 · 30,6 | 2 | T R | ter mb lau | sg 38 |
| L25 | 92 | 2·3·2 | std | лоджия 6,0 | 34,8 · 28,6 | 1г | T R | — | sl 10 |
| L26 | 146 | 3·4·4 | std | лоджия 7,2 | 76,4 · 16,8 | 2 | T R | mb wic ks lau | sl 25 |
| L27 | 182 | 4·5·5 | std | лоджия 8,0 | 98,6 · 19,4 | 2г | T R B | mb wic ks lau | sl 20 |
| L28 | 156 | 3·4·4 | garden | сад 120 | 80,2 · 18,2 | 2 | T R | gar ks mb | sl 11 |
| L29 | 248 | 3·4·4 | ph | терраса 96 | 112,4 · 24,6 | 2г | T R B | ph ter fp mb wic ks lau | sl 3 (`k2`) |
| L30 | 318 | 4·5·5 | ph2 | терраса 140 | 132,0 · 28,8 | 3г | T R B | как L29 + 2lv | sl 3 (`k1`) |
| L31 | 64 | 2·3·2 | std | терраса 12 | 24,4 · 18,6 | 1 | T | ter | vl 23 + 15 |
| L32 | 82 | 2·3·2 | garden | сад 60 | 29,4 · 24,6 | 1 | T | gar | vl 8 + 6 |
| L33 | 108 | 3·4·3 | std | терраса 18 | 44,2 · 26,4 | 2 | T R | ter | vl 25 + 16 |
| L34 | 126 | 3·4·3 | garden | сад 90 | 48,8 · 30,2 | 2 | T R | gar mb | vl 8 + 4 |
| L35 | 168 | 4·5·4 | terrace | терраса 40 | 70,4 · 32,0 | 2 | T R | ter mb lau | vl 13 + 8 |
| L36 | 246 | 4·5·4 | terrace | терраса 90 | 98,0 · 38,4 | 2г | T R B | ter cg w2 mb wic lau | vl 7 + 5 |
| L37 | 240 | 4·5·5 | villa | сад 100 | 104,6 · 26,2 | 2г | T B | gar 2lv pe ks mb lau | vl 2 + 2 |
| L38 | 204 | 3·4·4 | roof | терраса 80 | 86,4 · 30,8 | 2 | T R B L | ph ter fp mb lau | vl 3 + 1 |
| L39 | 316 | 4·5·5 | roofCorner | терраса 150 | 124,6 · 34,2 | 3г | T R B L | как L38 + 2lv cg w2 | vl 1 + 1 |
| T01 | 172 | 3·4·4 | th | участок 150 | 78,4 · 22,6 | 2 | T B | 2lv fp pe gar lau | sg 24 |
| T02 | 236 | 4·5·5 | thEnd | участок 300 | 104,2 · 26,8 | 2г | T R B | как T01 | sg 12 |
| T03 | 196 | 3·4·4 | th | участок 300 | 88,6 · 24,4 | 2 | T B | как T01 | vl 6 + 8 |
| T04 | 284 | 4·5·5 | thEnd | участок 500 | 126,4 · 30,2 | 2г | T R B | как T01 | vl 6 + 2 |

«vl 23 + 15» — vl-1 + vl-2. Два уровня — L30, L37, L39, T01, T03; три — T02, T04; остальные — один. `format`: `penthouse` — L17, L29, L30; `roofHouse` — L38, L39; `cityVilla` — L37; прочие квартиры — `flat`. Потолок лота = потолку корпуса, кроме L17 3,2; L29, L30 4,2; L37–L39 3,6.

**Размещение:** `garden`, `villa` — этаж 1; `terrace`, `ph`, `ph2` — верхний этаж (у ТЗ и `setback`); `roof*` — кровля; `std`, `corner`, `through` — любой этаж, у ВЛ — 2–4.

**`FloorPlan`** (планировка × ЖК) — **50**: ОЯ 11, ТЗ 13, СГ 9, СЛ 6, ВЛ 11 (L03–L06, L08–L10 общие для ОЯ и ТЗ); `status: 'active'|'archived'`, `archivedAt?` (301 через 60 дней — 50-seo).

---

## 10.7 `PlanGeometry` и эталон L03

```ts
type RoomType = 'kitchenLiving'|'kitchen'|'living'|'bedroom'|'master'|'study'|'studio'
  |'bath'|'wc'|'hall'|'corridor'|'storage'|'wardrobe'|'laundry'|'stair'|'technical';
interface PlanFile { layoutId: ID; levels: PlanGeometry[] }  // src/data/plans/{id}.json
interface PlanGeometry { level: 1|2|3; outline: XY[];  // мм, ось Y вниз, прямые углы
  rooms: { id: string; type: RoomType; name: string; poly: XY[]; area: M2 /* 0,01 */ }[];
  openings: { type: 'door'|'doorway'|'slide'|'entry'|'window'|'panoramic'|'balconyDoor'; at: XY; axis: 'h'|'v'; w: number;
              hinge?: 'start'|'end'; into?: string }[];
  outdoor?: { type: 'loggia'|'balcony'|'terrace'|'garden'; poly: XY[]; area: M2; k: 0|0.3|0.5 }[];
  bearing?: [x1, y1, x2, y2][]; stairs?: { poly: XY[]; dir: 'up'|'down' }[]; columns?: [x, y, w, h][];
  furniture: { sym: string; x: number; y: number; r?: 0|90|180|270 }[]; dims?: { a: XY; b: XY; off: number }[] }
```

Жилые типы (`living, bedroom, master, study, studio`) → `living`; `kitchenLiving, kitchen` → `kitchen`. Стены 250, перегородки 100, координаты кратны 50. Север не хранится: роза = −(`azimuthDeg + rotationDeg`), у `mirrored` знак меняется. `sym` — id спрайта (минимум `bed2 bed1 sofa table kitchen fridge bath shower wc sink washer wardrobe desk fireplace stair`), вид — 30-design.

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

**`plan.test.ts`** (каждый файл; L03 — фаза 0): 1) `area` комнаты = shoelace ± 0,01; 2) Σ комнат + Σ outdoor·k = `LAYOUTS.area` ± 0,01, Σ жилых = `living`, Σ кухонных = `kitchen` (± 0,01); 3) комнаты не пересекаются, внутри `outline`, зазор 100 или ≥ 250; 4) проём — на стене между помещениями (`entry` и окна — на наружной), у жилых комнат и кухни есть окно, окна только на сторонах `win`; 5) мебель внутри комнаты; подписи не пересекаются при 320 и 1440 px.

---

## 10.8 Квартирография и `assertCapacity`

Доли от квартир ЖК (ТХ отдельно), гейт **±2 п. п.**; штуки — §10.6.

| Группа | СГ 428 | СЛ 72 | ТЗ 612 | ОЯ 640 | ВЛ 148 |
|---|---|---|---|---|---|
| Студия | — | — | 37 (6 %) | 64 (10 %) | — |
| 1 спальня | 60 (14 %) | — | 134 (22 %) | 204 (32 %) | — |
| 2 спальни | 129 (30 %) | 10 (14 %) | 190 (31 %) | 192 (30 %) | 38 (26 %) |
| 3 спальни | 94 (22 %) | 25 (35 %) | 122 (20 %) | 115 (18 %) | 41 (28 %) |
| 4 спальни | — | 20 (28 %) | 18 (3 %) | 26 (4 %) | — |
| Сад, патио, сити-вилла | 51 (12 %) | 11 (15 %) | 31 (5 %) | 13 (2 %) | 30 (20 %) |
| Терраса | 94 (22 %) | — | 68 (11 %) | 26 (4 %) | 33 (22 %) |
| ПХ, ДнК | — | 6 (8 %) | 12 (2 %) | — | 6 (4 %) |

Группа: `garden`/`villa` → сад; `terrace` → терраса; `ph`/`ph2`/`roof*` → ПХ; иначе по `bedrooms` (L31, L33 — в спальнях).

**`assertCapacity`** до генерации, ошибка вида `tz: terrace+ph 84 > 83`. Цель / ёмкость — сад к позициям этажа 1: СГ 51/84, СЛ 11/12, ТЗ 31/43, ОЯ 13/52, ВЛ 30/30; терраса + ПХ + ДнК к верху, уступам и кровле: СГ 94/94, СЛ 6/6, ТЗ 80/83, ОЯ 26/74, ВЛ 39/40.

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

**Калибровка** (перебор: планировки × этажи × стороны × K_section {0,98; 1,02} × noise {0,989; 1,0105} × площадь ± 0,2):

| ЖК | base · λ · A0 · slope | ppm min–max | Цена, млн | К бюджету §2.2 |
|---|---|---|---|---|
| ОЯ | **290 000** · 0,64 · 70 · 0,001 | 265 800–329 600 | 9,39–38,31 | −0,1 / −1,5 % |
| ТЗ | 328 000 · 0,50 · 60 · 0,002 | 300 800–379 800 | 11,43–70,72 | −3,2 / −2,5 % |
| СГ | 349 000 · 0,55 | 337 400–389 500 | 15,45–57,72 | −3,4 / 0 % |
| СГ ТХ | 338 000 · 0,50 | 336 100–369 200 | 57,74–87,21 | −2,1 / −0,9 % |
| СЛ | **653 000 · 0,58** | 630 100–788 100 | 57,84–250,77 | −0,3 / −0,1 % |
| ВЛ | **465 000 · 0,84** | 441 500–559 700 | 28,17–137,80 | −0,1 / −0,1 % |
| ВЛ ТХ | 367 000 · 0,60 | 364 600–414 900 | 71,39–117,91 | −3,5 / −0,9 % |
| ВЛ ДнК | 595 000 · 1,00 | 622 800–688 800 | 126,93–217,80 | +1,5 / −1,4 % |

Жирное — изменено против 02 §4.1 (§10.30 в. 1).

**Фикстуры `pricing.test.ts`** (точное равенство; `ppmFrom(base, λ, ks[])` — чистая функция):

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

**Одна цена** (D11): константа `allowPaymentMethodDiscount = false`, `paymentDeltas` нет. Акция-процент: `ppm = round100(ppmBase·(1 − d))`, `price = round(area·ppm)`, `priceOld = round(area·ppmBase)`.

**История** (только страница лота): `ppmAt(date) = round100(ppmBase / Π_{steps.date > date}(1 + pct/100) · (1 − d_promo(date)))`; `priceHistory` — 26 точек `asOf − 7k`, k = 25…0; `priceOld` = max `priceAt(asOf − 7·{1,2,3,4})`, если > `price`. Повышения только растут, поэтому `priceOld` даёт только акция.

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

1. **Вход:** zod; `assertCapacity`; шаблоны покрывают этажи; квартир в корпусе = §10.5; Σ планировок = квотам §10.6 точно (корректора нет).
2. **Обход** ЖК → корпус → секция ↑ → этаж ↑ (затем кровля) → `pos` ↑, без поглощённых `span`. `r = rng(`lot:${sectionId}:${floor}:${pos}`)`, вызовы по порядку `δ, u₂, uStatus`; `u₁ = rng(`riser:${sectionId}:${pos}`)()`. `area = round1(areaNominal + (⌊5δ⌋ − 2)·0,1)`; `k = (area − Σout·k)/(areaNominal − Σout·k)`; `areaLiving`, `areaKitchen` = `round2(метаданные·k)`; `views = position.views ∪ viewsFrom(floor)`; паспорт §10.12; `orientation` — румбы `win` по §10.5 п. 3; цена §10.9; номер и `id` §10.2.
3. **ТХ** — по блокам, `floor 1`, `plotArea = участок + ⌊5u⌋·4` м². **Коммерция** — §10.15.
4. **Статусы** — в очереди, отдельно квартиры и ТХ, квоты `sales`: `score = 0,35·floorNorm + 0,25·viewNorm + 0,20·popularity + 0,20·uStatus` (`floorNorm = (floor − 1)/(floors − 1)`, `viewNorm = (K_view − 0,96)/0,12`; popularity: студия 0,9 · 1С 1,0 · 2С 0,9 · 3С 0,6 · 4С 0,4 · сад 0,4 · терраса 0,3 · ПХ, ДнК 0,2 · ТХ 0,5). Квоты делятся между группами §10.8 по размеру (наибольший остаток); в группе по `score` ↓, `id` ↑ — `sold`, `closed`, `reserved`, остальные `free`. vl-1 — все `free`, vl-2 — все `closed`.
5. **Акции**, активные на anchor, → `ppm`, `price`, `priceOld`, `promoIds` (§10.19).
6. **Запись:** `catalog/{zk}.json` = `{"v":1,"projectId":"tz","lots":[…]}`, лот на строку, ключи в порядке схемы; `manifest.json` = `{seed, configSha256, files: {имя: sha256}, counts: {phaseId: {total, free, reserved, closed, sold}}}`.

**Инварианты** (`generate.test.ts`, `load.ts`): 1) два прогона — один sha256; 2) количества = §10.4–10.5 и SPEC §2.2: в `sale`/`built` 627 `free` + 43 `reserved` = 670, коммерции 26; 3) доли ±2 п. п., квоты точно; 4) каждый `ppm` в коридоре, min и max цены ЖК — в бюджете ±5 %; 5) в стояке на типовых этажах `ppmBase` не убывает с этажом; 6) Σ комнат + Σ outdoor·k = `area`; 7) `id`, (`buildingId`, `number`), URL уникальны, удаление корпуса не меняет чужие лоты; 8) «от X» = минимум свободных, `priceOld` в истории и > `price`; 9) гейты §10.11.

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
| `built` (sg, sl) | лоты, JSON, фиды, «от», РВЭ, ДКП, рассрочка 50 % на 6 мес. | эскроу, 30/70, декларация, сроки сдачи |
| `presale` (vl-1) | планировки с «от», калькулятор, лист ожидания, `salesStart`, акция | лоты, `kvartiry/`, JSON, фиды, шахматка, бронь |
| `concept` (vl-2) | очередь без чисел | цены, площади, число квартир, даты (D10) |

`status.test.ts`: `readyQuarter < asOf ⇒ commissioned`; РВЭ только у `commissioned`; у `concept` нет декларации, новостей `sales`, стройки; у ДДУ есть `declarationId`; «9 из 9» = 6 ранних + sg-1, sg-2, sl-1. Гейты по `dist` — qa.

## 10.12 Паспорт вида

`view = {side, band, horizonKm, openSectorDeg, sunHoursMarch, note, asOf}` (D66); `firstObstacleM`, `aboveCanopy` — P1.

| Поле | Правило |
|---|---|
| `side` | лучшая из `lot.views` по `K_view`, при равенстве — первая в `position.views`; ДнК — `valley` |
| `band` | n ≤ 6: `low` 1…⌊n/2⌋, `high` — остальные; n ≥ 7: `low` 1…⌊n/3⌋, `high` — верхние ⌊n/3⌋, `mid` — между; ДнК, ПХ — `roof` (D48) |
| `horizonKm` | `views.horizonKm[side]` — значения полос ЖК по порядку `low, [mid,] high, [roof]` (mid — если в ЖК есть корпуса n ≥ 7, roof — если есть ДнК); берётся по имени полосы, нет `roof` → `high` |
| `openSectorDeg` | природная сторона: `sectorDeg[0] + Δ·i/(полос корпуса − 1)`, i — индекс полосы (`roof` = max), шаг 5°; `yard` 45; `street` 70 |
| `sunHoursMarch` | окно азимута A видит [A − 90°, A + 90°]; объединение окон ∩ [97°, 263°] (21 марта, солнце выше 5°), длина / 15,4 °/ч; тень `low` −1,5 ч, `mid` −0,5; шаг 0,1, не ниже 0 |
| `note` | 01 §4: `horizonKm ≥ 2` → «Вид на {horizonKm} км»; природная сторона и `horizonKm ≤ 0,1` → `near[side]`, `m = horizonKm·1000`; иначе «{sunHoursMarch} ч солнца 21 марта» |

`view.test.ts` (полоса `high`): Ю → 10,8 ч; ЮВ → 8,3; В → 5,4; Ю + З → 10,8; ВЛ эт. 4, долина → `high`, «Вид на 12 км»; СГ эт. 1, лес → `low`, «Сосны в 40 метрах». «Вид дальше 5 км» = `horizonKm > 5` (`view=far`).

## 10.13 Лот

```ts
interface LotBase { id; kind: 'apartment'|'townhouse'|'commercial'; phaseId; buildingId; number: number; floor: number;
  status: LotStatus; ppm: Rub; price: Rub; priceOld?: Rub; promoIds: ID[]; area: M2 }
interface ApartmentStored extends LotBase { kind: 'apartment'; sectionId; pos: number; floorTo?: number; layoutId; mirrored: boolean;
  areaLiving: M2; areaKitchen: M2; views: ViewId[]; orientation: ('С'|'СВ'|'В'|'ЮВ'|'Ю'|'ЮЗ'|'З'|'СЗ')[];
  view: { side: ViewId; band: Band; horizonKm: number; openSectorDeg: number; sunHoursMarch: number; note: string } }
interface TownhouseStored extends Omit<ApartmentStored, 'kind'|'sectionId'|'pos'|'floorTo'> { kind: 'townhouse'; plotArea: M2 }
interface CommercialStored extends LotBase { kind: 'commercial'; ceiling: number; entrance: 'street'|'street+yard';
  wetPoint: boolean; hood: boolean; powerKw: number; glazingM: number; purposes: string[] }
```

**Производные** (`load.ts`, не хранятся): `projectId`, `floorPlanId`, `bedrooms`, `rooms`, `euro`, `studio`, `roomsLegal`, `levels`, `format`, `outdoor`, `bathrooms`, `ceiling`, `features` (планировка + `twoBaths`, `guestWc`, `highCeiling`); `areaBasis` — `project` (ДДУ) | `actual` (ДКП); `vatRate` 0 у жилья и 0,22 у коммерции, паркинга, кладовых, `priceExVat = round(price/(1 + vatRate))`; `saleState`, `hasPage`, `inSale`; `familyFit = price ≤ limit(2 детей)/(1 − 0,2)` = 18 750 000, `itFit = price ≤ maxLoan(it)/(1 − 0,2)` = 22 500 000; `view.asOf`, `updatedAt` = `asOf`.

## 10.14 Клиентский `catalog.<hash>.json` v3

`scripts/catalog/client.mjs` (prebuild, после сдвига) → `site/.generated/catalog.json` (gitignore) → `import src from '~/.generated/catalog.json?url'` → `/_astro/catalog.<hash>.json`. Строки — все `hasPage` (670) в порядке ЖК sg, sl, tz, oy, vl → корпус → номер; индекс строки = `seq`.

```json
{"v":3,"asOf":"2026-11-01","fam":18750000,"it":22500000,
 "dict":{"zk":[["sg","sosnovaya-gryada"],["sl","starye-lipy"],["tz","tihiy-zaton"],["oy","olhovyy-yar"]],
  "b":[["tz-k1",2,1,"2027-Q2","sale","k"],["sg-t3",0,3,"2024-Q3","built","t"]], "fp":[["oy-2e-44m","L03",2,1,1,1]],
  "fin":["none","prefinish","final","design"], "vw":[ViewId — порядок §10.2], "ft":[Feature — порядок §10.2], "pm":["tz-terrasy-5"]},
 "cols":["b","n","f","fp","m","a10","price","po","st","fin","vw","hz","ft","pm","pl"],
 "rows":[[4,145,7,0,0,438,13656840,0,0,2,8,30,64,0,0]]}
```

`b` = `[buildingId, индекс zk, n корпуса/блока, readyQuarter, saleState, k|t]`; `fp` = `[floorPlanId, layoutId, rooms, euro, bedrooms, levels]`; `m` — зеркало; `a10` — площадь × 10; `po` — `priceOld` или 0; `st` — 0 free, 1 reserved; `vw`, `ft`, `pm` — битовые маски; `hz` — `horizonKm × 10`; `pl` — участок ТХ, м². URL — `url.lot()`. ≤ 16 КБ br (≈ 7), парсинг ≤ 2 мс. Тест: 670 строк, 627 с `st = 0`, цены = SSR.

**P1 `status.json`** (D19): `{v: hash каталога, asOf, bits: base64}`, 2 бита на `seq` (0 free, 1 reserved, 2 sold, 3 closed); чужой `v` — игнор.

## 10.15 Коммерция, паркинг, кладовые

**Коммерция** — лоты `commercial` в файлах ЖК: 26, в продаже 19 (ТЗ 9 из 14: 45–180 м², 330 000–420 000 ₽/м², потолок 4,2, 15–60 кВт; ОЯ 10 из 12: 40–260 м², 280 000–360 000, 4,0, 15–80 кВт), цены с НДС 22 %. `r = rng(`com:${buildingId}:${n}`)`: `area = round1(lerp(u₁))`, `ppm = round100(lerp(u₂))`, `powerKw = round(lerp(u₃))`, `entrance` street+yard при u₄ ≥ 0,5, `wetPoint` u₅ ≥ 0,3, `hood` u₆ ≥ 0,6, `glazingM = round1(area/12)`, назначение по кругу (кафе, магазин, услуги, офис / медицина), `sold` — первые по u₇ ↓. Без арендатора и окупаемости (08 §2.8).

**Паркинг и кладовые** — агрегаты очередей §10.4.2 (поштучно — P2, D25): `{count, free, priceFrom, priceTo}` по ЖК и очереди; в брони — чекбокс «+ машино-место / кладовая»; `oy-parking-30` — `priceFrom × 0,7` только в блоке акции.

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
  rate?: number|'market'; rates?: { children: 1|2|3|4|5 /* 5 = «5 и более» */; rate: number; limit: Rub }[];
  rateDown50?: number; prefLimit?: Rub; subsidyMonths?: 180; rateAfter?: { plusPp: 4; keyPlusPp: 3 };
  minDownPct: number; minTermYears: 3; maxTermYears: 30; minLoan: 300000; maxLoan?: Rub; feesRub: 0;
  eligibility: { childUnder7OrDisabled?: true; onePerFamily?: true; ageMax?: 50; incomeMinRub?: 150000; region: 'Москва и МО' }; source: Source }
```

| Программа | Значения на 01.11.2026 |
|---|---|
| `market` | `rate: "market"` (18,74) · взнос от 20 % |
| `family` | 1 реб. → 12 % / 12 млн; 2 → 10 / 15; 3 → 8 / 18; 4 → 6 / 18; 5+ → 4 / 18 · `rateDown50` 6 · 180 мес., затем +4, не выше КС + 3 · взнос от 20 % · `maxLoan` 30 млн |
| `it` | 6 % на `prefLimit` 9 млн · `maxLoan` 18 млн · взнос от 20 % · 18–50 лет, доход от 150 000 ₽ |
| `military` · combos | draft (P1) · `family+market`, `it+market` — `two-contracts` |

`programs.test.ts`: `conditionsUrl` — `null` или https чужого домена; ставки и лимиты = таблице; «6 %» в `dist` — только рядом с «при взносе от 50 %»; строка ПСК в `dist` = `pskRange()` (D14).

## 10.18 Калькуляторы — `lib/{mortgage,psk,installment}.ts`

### 10.18.1 Формулы

```
annuity(S, y, n) = y = 0 ? S/n : S·r/(1 − (1 + r)^−n),  r = y/1200  // y — % годовых, n — месяцы
balance(S, y, P, k) = y = 0 ? S − P·k : S·(1 + r)^k − P·((1 + r)^k − 1)/r
pv(P, y, n) = y = 0 ? P·n : P·(1 − (1 + r)^−n)/r
down = round(price·downPct/100);  loan = price − down;  n = termYears·12
```
Округление: каждая часть — `Math.round`, **итог = сумма округлённых частей**; переплата = Σ показанных платежей − кредит; «Нужный доход» = платёж × 2; «Страхование» = `round(loan·0,5 %/12)` за первый месяц; «Всего в месяц» = платёж + страхование.

### 10.18.2 Программы

- **Рыночная:** `marketRate` (+1 п. п. без страховки), одна часть.
- **Семейная:** `y = rates[min(children, 5)].rate`; взнос ≥ 50 % → `min(y, rateDown50)`; без страховки +1. Часть 1 = `min(loan, limit)`, остаток — рынок (`family+market`). После 180 мес.: `B = balance(L1, y, P1, 180)`, `y' = min(y + 4, keyRate + 3)`, `P1' = annuity(B, y', n − 180)` — **два платежа** (D15), при `n ≤ 180` один. `loan > maxLoan` → «Семейная — при кредите до 30 млн ₽. Увеличьте взнос до {price − 30 000 000} ₽»; «Уже есть семейная» → программа скрыта.
- **IT:** часть 1 = `min(loan, prefLimit)` под 6 %, остаток — рынок; `loan > maxLoan` → предупреждение, расчёта нет.
- **Проверки:** `loan ≥ 300 000`; взнос ≥ `minDownPct`; срок 3–30 лет (D17); цена 1–500 млн; пустое поле — последнее верное значение.

### 10.18.3 ПСК — `lib/psk.ts`

```
поток: t = 0 → −L;  t = 1…n → P_t + B_{t−1}·ins/1200,  ins = 0,5 со страховкой, иначе 0 (и ставка +1 п. п.)
ПСК = i·12·100, где Σ CF_t/(1 + i)^t = 0 (бисекция по i ∈ [0; 0,1], 200 итераций), три знака
pskRange(p) = min/max по сетке: children 1…5 (у family), взнос {minDownPct, 50 %}, срок 3…30 лет, страховка да/нет, после 180 мес. min(y + 4; КС + 3)
```
`two-contracts` — у каждой части своя ПСК и диапазон; `single` — P1.

### 10.18.4 Бюджет от платежа (квиз, «Покажу квартиры до X млн»)

```
market: L = pv(P, marketRate, n)
family: A = annuity(limit, y, n); L = P ≤ A ? pv(P, y, n) : limit + pv(P − A, marketRate, n); L = min(L, maxLoan)
it:     A = annuity(prefLimit, 6, n); дальше как family; L ≤ maxLoan
maxPrice = L/(1 − downPct/100); метка «до X млн» = floor(maxPrice/1e5)/10; фильтр — price=-X через lib/query.ts
```

### 10.18.5 Эталоны (допуск 0 ₽ и 0,001 п. п.; рынок 18,74, КС 14; «→» — платёж с 181-го месяца)

| # | Вход | Ожидание |
|---|---|---|
| 1 | 10 000 000, 18,74 %, 20 лет | 160 049; переплата 28 411 760 |
| 2 | 12 000 000, 12 %, 30 лет | 123 434 |
| 3 | семейная 1 реб.: 12 млн × 12 % + 12 млн × 18,74 %, 30 лет | 123 434 + 188 111 = **311 545** |
| 4 | семейная 12 млн, 12 %, 30 лет | 123 434 → 151 051 (16 %, остаток 10 284 686) |
| 5 | то же, 6 % (взнос ≥ 50 %) | 71 946 → 91 619 (10 %, остаток 8 525 861) |
| 6 | IT: 9 млн × 6 % + 6 млн × 18,74 % | 53 960 + 94 055 = 148 015 |
| 7 · 8 | `y = 0`: 1 200 000, 12 мес. · `n = 1`: 1 000 000, 18,74 % | 100 000 · 1 015 617 |
| 9 | фикстура 3 (17 766 810), семейная 1 реб., взнос 20 % | 123 434 + 34 698 = 158 132 → 185 749; доход 316 264 |
| 10 | фикстура 4 (24 860 080), рынок, взнос 30 % | 272 793; доход 545 586 |
| 11 | рассрочка 25 000 000, взнос 30 %, 18 мес. · поквартально | 17 × 972 222 + 972 226 · 5 × 2 916 667 + 2 916 665 |
| 12 | фикстура 3, семейная 1 реб., взнос 50 % (кредит 8 883 405) | 53 261 → 67 824 |
| 13 | 44 000 000, взнос 50 %, семейная 1 реб. | 71 946 + 156 759 = 228 705 → 248 378 |
| 14 | фикстура 7 (28 646 400), семейная 1 реб., взнос 50 % | 71 946 + 36 418 = 108 364 → 128 037 |
| 15 | `pskRange(family)` | **4,500–13,366 %** (min: 5 детей, страховка, 3 года; max: 1 реб., без страховки, 30 лет) |
| 16 | `pskRange(market)` · `pskRange(it)` | 19,240–19,740 % · 6,500–7,000 % |
| 17 | № 4 при КС 8 % | `y' = min(16; 11)` → **116 895** |
| 18 | № 1 + страхование | 4 167 в первый месяц; всего 164 216 |
| 19 | 11 670 000, семейная 1 реб., 30 лет, страховка (08 §2.3) · цена 19 450 000, взнос 20 % (08 §2.3.1) | 120 039 → 146 897, ПСК 12,881 % · 123 434 + 55 806 = 179 240 → 206 857, ПСК частей 12,881 / 19,240 % |
| 20 | бюджет от 200 000 ₽/мес, 30 лет: семейная 2 детей, 25 % · рынок, 30 % · семейная 1 реб., 30 % · 3 детей, 30 % | до 25,8 · 18,2 · 24,1 · 31,9 млн (25 814 811 · 18 226 351 · 24 120 495 · 31 904 171) |

Валидация: кредит 299 999 → ошибка; семейная 30 000 001 → недоступна; IT 18 000 001 → предупреждение; взнос 19 % → ошибка; срок 2 года → 3.

### 10.18.6 Рассрочка — `lib/installment.ts`

`start = max(asOf, salesStart)`; `deadline` — первый день сдвинутого `readyQuarter`; `maxMonths: 'auto'` = max m при `addMonths(start, m) < deadline`, число — как есть (ДКП 6), < 3 — рассрочки нет. `schedule({price, downPct ≥ downMinPct, months ≤ maxMonths, step 1|3})`: взнос в `start`, затем ⌊months/step⌋ платежей в `addMonths(start, k·step)` по `round((price − down)/count)`, последний — остаток, Σ = `price`. Цена = цене при 100 % оплате (D11). Эталоны при epoch 2026-11-01: tz-1 **4**, tz-2 10, oy-1 10, oy-2 19, vl-1 22; sg, sl — 6. Предоставляет СЗ очереди, текст — 70-legal.

**Вне MVP:** «Как выгоднее», NPV (02 §6.1 № 15–16) — P1; «Продам позже», стоимость владения, маткапитал полем — P2; субсидия застройщика выключена.

## 10.19 `offers.yaml` (`Promo`)

```ts
interface Promo { id: ID /* = slug */; title; start: ISODate; end: ISODate; organizer: ID /* developerId */; conditions; limit?: number;
  appliesTo: { projectIds: ProjectId[]; kinds: ('apartment'|'townhouse'|'parking')[]; features?: Feature[]; lotIds?: ID[] };
  discount: { type: 'percent'|'fixPrice'; value: number } }
```

| id | start → end (anchor) | organizer | Применение | Скидка |
|---|---|---|---|---|
| `vl-pervye-20` | 2026-11-14 → 2026-12-15 (+13…+44) | `sz-vl` | 20 квартир vl-1 `flat`, первые по (`price` ↑, `id` ↑); `limit 20` | `fixPrice`: цена не меняется до `end` при брони до `end` |
| `tz-terrasy-5` | 2026-11-01 → 2027-03-01 (+0…+120) | `sz-tz` | квартиры ТЗ с `terrace` | 5 % |
| `oy-parking-30` | 2026-11-01 → 2027-03-31 (+0…+150) | `sz-oy` | машино-места ОЯ при покупке квартиры ОЯ | 30 % |

Поля `start`, `end`, `organizer`, `conditions` обязательны; одна акция на лот, нейтральна к оплате; активна при `start ≤ asOf ≤ end`; до `end` < 7 дней — ошибка PR; «Осталось N из 20» = 20 − забронированных из `lotIds`; `priceValidUntil = min(end, asOf + 30)`. Тексты условий — 70-legal.

## 10.20 `documents.json` и PDF

```ts
interface DocumentItem { id; projectId: ProjectId|null; phaseIds: ID[]; type: 'rns'|'declaration'|'zos'|'land'|'expertise'|'ddu-sample'
  |'dkp-sample'|'rve'|'report'|'uk-contract'|'acceptance'|'booking-sample'|'transfer-act'; title; number; date: ISODate; issuer; pages: number;
  file: string /* /files/dokumenty/{zk|company}/{id}.pdf */; eisgsUrl: 'https://xn--80az8a.xn--d1aqf.xn--p1ai/'; version: 1; demo: true }
```

29 документов (номер и дата — из `projects.yaml`, иначе `00-0000-{Y}`): ТЗ и ОЯ — по 7 (rns, declaration, zos, land, expertise ТЗ 2024-02-26 / ОЯ 2025-05-28, ddu-sample 2024-04-15 / 2025-07-07, report «за {{q 2026-Q3}}» 2026-10-30); vl-1 — 6 (без report; expertise 2026-09-15, ddu-sample 2026-10-28); СГ — rve sg-1, rve sg-2, dkp-sample; СЛ — rve sl-1, dkp-sample; компания — uk-contract, acceptance, booking-sample, transfer-act. У vl-2 нет. `make-pdf.mjs` (prebuild): HTML-шаблон по `type` → Playwright `page.pdf()`, A4, `pages` страниц, ≤ 150 КБ, плашка «ОБРАЗЕЦ · ДЕМО · документ не существует» на каждой странице, без гербов, печатей, подписей; кеш по sha256, `public/files/dokumenty/**` в `.gitignore`. Тест: 29 PDF ≤ 150 КБ, «ОБРАЗЕЦ» в `pdftotext`.

## 10.21 Ход строительства (в `projects.yaml`)

```ts
interface ConstructionUpdate { id /* `${zk}-${yyyy-mm}` после сдвига */; date: ISODate; text: string /* 40–80 слов */;
  progress: { buildingId; stage: 'pit'|'frame'|'roof'|'facade'|'engineering'|'finishing'|'landscaping'; pct: number; floorsDone?: number }[];
  media: ID[] /* кадр media-shotlist (90-media), 1 на месяц */ }
```

ТЗ и ОЯ, 2026-07-25, 08-25, 09-25, 10-25; `pct`: ТЗ `k1–k3` 62 → 66 → 70 → 74 (фасад, инженерия); `k4–k6` 38 → 43 → 48 → 53 (каркас закрыт: 9, 8, 7 эт.); ОЯ `k1–k3` 41 → 46 → 51 → 56 (кровля); `k4–k6` 12 → 16 → 21 → 26 (каркас: 3, 3, 2 эт.). Инварианты: даты ≤ `asOf`; `pct` по (корпус, этап) не убывает; только `unfinished`, не `concept`.

## 10.22 Новости и гайды (фронтматтер)

Схемы — в `src/types/catalog.ts`, `content.config.ts` (content) их импортирует; даты — anchor.

```ts
interface NewsItem { slug; title; date: ISODate; updatedAt?: ISODate; lead /* ≤ 200 знаков */;
  kind: 'news'|'construction'|'sales'|'company'; projectIds: ProjectId[]; promoId?: ID; cover?: ID }
interface GuideItem { slug; title; date; updatedAt; lead; sources: Source[] /* у каждого числа */; links: string[] /* ≥ 2 коммерческих ROUTES */; cover? }
```

Новости (slug без дат; дата от anchor): `start-prodazh-vysokiy-lug` (−2 дн., sales, vl) · `terrasy-tihiy-zaton` (0, sales, tz, `tz-terrasy-5`) · `hod-stroitelstva-oktyabr` (−7, construction, tz + oy) · `naberezhnaya-tihiy-zaton` (−45, construction, tz) · `blagoustroystvo-ovraga` (−20, construction, oy) · `god-starye-lipy` (−60, company, sl). Гайды (D67): `semeynaya-ipoteka`, `eskrou`, `klassy-zhilya`. У `concept` новостей `sales` нет.

## 10.23 `company.ts`

```ts
export const company = { brand: 'Окоём', alternateName: ['Окоем', 'Okoem'], idea: 'Дом с горизонтом', founded: 2011 /* legendYear */,
  city: 'Красногорск', operatorId: 'gk', ukId: 'uk', bank: { name: 'АО «Банк-партнёр» (демо)', license: '№ 0000' },
  phone: '+7 (495) 000-00-00', email: 'sales@okoem.example', hours: { open: '10:00', close: '21:00', days: 'ежедневно' },
  channels: { max: { enabled: true, url: '#demo-max' }, vk: { enabled: true, url: '#demo-vk' },
    telegram: { enabled: true, url: '#demo-tg-news', chat: false }, whatsapp: { enabled: false } },  // D34
  warranty: { structureYears: 5, equipmentYears: 3, finishYears: 2, lawMin: [3, 3, 1] },  // D55
  agents: { commissionPct: { oy: [3, 4], tz: [3, 4], vl: [2.5, 3], sl: [2.5, 3], sg: [4, 5] }, fixDays: 30, afterShowDays: 90 },
  sales: { vipThreshold: 80_000_000, bookingHours: 72, bookingExtendHours: 72 }, team: 400, landHa: 46,
  salesOffices: [ /* §ниже */ ] } as const;
```

`salesOffices` (`{id, name, address, projectIds, showroom?}`, часы и телефон общие): `office-main` «Офис продаж», Москва, Ольшаный бульвар, 12 (все ЖК; у sg и sl — основной); `office-tz` «Павильон продаж «Тихий затон»», Дмитровское шоссе, 26 км; `office-oy` «Павильон продаж «Ольховый яр»», Апрелевка, Киевское шоссе, 24 км; `office-vl` «Демонстрационный зал «Высокий луг»», Звенигород, `showroom: true`.

**`companyFacts()`** (в тексте — только они): сдано = `early.m2` + Σ `area` лотов `built`, вниз до 5 000 — 102 856 → «более 100 000 м²»; в срок — очереди с `keysFact ≤ keysByDdu` — «9 из 9»; передано = `early.units` + Σ (всего − `free`) по `built` — 1 127; строится — Σ `area` и число лотов `unfinished` не `concept` — ≈ 95 000 м², 1 354; земля 46 га, команда ≈ 400. `[legend-sync]`: 9 из 9, 1 127, 1 354 — точно, м² — ±10 % к SPEC §2.1.

## 10.24 POI (в `projects.yaml`)

```ts
interface Poi { id; kind: 'school'|'kindergarten'|'clinic'|'shop'|'park'|'water'|'sport'|'transport'; name; walkMin?: number; driveMin?: number;
  xy: [number, number] /* схема 1000 × 1000, ЖК в (500, 500), север вверх */; source: { title: 'Легенда демо-проекта'; method: 'оценка, не замер'; asOf } }
```

По 6 на ЖК (мин. пешком, «а» — на авто): **СГ** бор 38 га с терренкуром 4 км (0), школа (12), детский сад в квартале (3), поликлиника (10 а), супермаркет (6), ж/д станция (12 а). **СЛ** липовый парк 6 га (0), флигель с бассейном (2), школа (15 а), детский сад (8), медцентр (10 а), магазин (5). **ТЗ** набережная 900 м у Пестовского водохранилища (2), пирс на 24 лодки (5), школа (15), детский сад в квартале (4), поликлиника (12 а), ж/д станция (15 а). **ОЯ** лесной овраг 14 га (1), школа в 900 м (12), детский сад на 150 мест (5), поликлиника (8 а), супермаркет (7), станция «Апрелевка» (10 а). **ВЛ** берег Москвы-реки (3), луг 9 га (0), демонстрационный зал (2), школа (12 а), детский сад (10 а), центр Звенигорода (10 а). Без номеров и брендов; фон схемы — `src/data/location/{zk}.json` (plans); в `prod` — реальные POI с замером.

## 10.25 Фиды — источники данных

XML, профили, `feeds-assert` — 50-seo; маппинг полей — 02 §11. Офферы — `inSale` (627: 625 квартир + 2 ТХ). Данные дают: `internal-id` `{slug ЖК}-k{n}-{nomer}` (ТХ `-t{n}-`); `url.lot()`; первым — план `/feeds/img/{lotId}-plan.png` (PNG ≥ 1 200 px, `lib/plan`); `living-space`/`kitchen-space` = `areaLiving`/`areaKitchen`; `rooms` = `roomsLegal`, у студии `studio` без `rooms` (D21); `built-year`, `ready-quarter` — из сдвинутого `readyQuarter`; `building-state` — `feedBuildingState`; `sales-agent` — телефон компании и СЗ очереди; координат нет вне `prod`; `yandex-*-id` — из `feed`, в демо `'0'`, в `prod` ненулевой обязателен; `creation-date` — первая дата в `published-urls.lock`, иначе `asOf`. YML: группы ЖК × тип с `price from` = `stats().minPrice`; лоты строками, где свободных < 20 или у типа < 3 (СГ, СЛ).

## 10.26 API `lib/catalog`

`load.ts`: `getCatalog()` (мемо, всё §10.4–10.24 после сдвига, лоты с производными). `status.ts`: `saleState`, `projectSaleState`, `salesOpen`, `hasPage`, `inSale`, `feedBuildingState`. `indexes.ts`: `byId.*`; `lotsOf({projectId?, phaseId?, buildingId?, floorPlanId?, tip?, facet?})`; `stats(scope, {includePresale?})` → `{count, minPrice, maxPrice, minPpm, maxPpm, minArea, maxArea, asOf}`; `fromLabel(min)` → «от 19,5 млн ₽» = `ceil(min/1e5)/10` (08 §2.8); `facts(project)` — «Факты о ЖК» (06 §3.4); `companyFacts()`; `similar(lot, 8)` — тот же ЖК, ±15 % площади, ±20 % цены; `sameLayoutOtherFloors(lot)`; `quizBuckets()` — квантили P20…P80 свободных (округление 1 / 5 млн), VIP — от `vipThreshold`; `parking()`, `storage()`, `activeOffers()`. `pricing.ts`: `ppmFrom`, `priceHistory`, `priceOld`. Счётчики и «от» на сайте — только отсюда.

## 10.27 P1 и P2

**P1:** `status.json`; `firstObstacleM`, `aboveCanopy`; «Как выгоднее», «Мой бюджет» (`budgetFromPayment` готов); страницы коммерции, паркинга, кладовых; месяцы стройки, история ₽/м² по корпусам; комбо `single`, IT- и военная страницы. **P2:** поштучные паркинг и кладовые (вместо агрегатов §10.15); стоимость владения, «Продам позже», маткапитал полем; `CatalogSource = profitbase`, кадастр, площадь БТИ.

---

## 10.28 Тесты модуля

`npm run test:data` (в `verify`) — тесты из § модуля: `legend`, `schema`, `generate`, `pricing`, `status`, `view`, `plan`, `client`, `mortgage`, `psk`, `installment`, `programs`, `offers`, `documents`, `facts`. Гейт qa `[legend-sync]` сверяет данные с SPEC §2 (количества, коридоры, статусы, паркинг 24/8/290/200, кладовые 12/6/170/140, коммерция 26/19).

---

## 10.29 Критерии готовности (зона data)

**Фаза 0, до `contracts-v1`:** 1) `src/types/catalog.ts` со всеми схемами, `astro check` 0; 2) все файлы §10.1 зоны data заполнены по модулю (43 планировки, 44 корпуса и блока ТХ, ≤ 24 шаблона), `[legend-sync]` зелёный; 3) генератор: 1 900 квартир, 58 ТХ, 26 помещений, повтор — тот же sha256, инварианты §10.10; 4) `plans/L03.json` проходит `plan.test.ts`; 5) сборка при `LEGEND_EPOCH=2027-02-01` без ошибок, клиентский JSON — 670 строк ≤ 16 КБ br; 6) `pricing` 10/10, тесты калькуляторов проходят на эталонной реализации (боевую делает buy).
**Фаза 1:** 29 PDF; фиды проходят `feeds-assert`; 42 геометрии plans — `plan.test.ts`; спайк d (1 958 лотов) — в бюджете SPEC §5.
**Сдача:** `test:data` зелёный, `zone-guard data` чист, повторная генерация не меняет `src/data/catalog`, литералов легенды в шаблонах нет.

---

## 10.30 Вопросы к ядру

1. **D2/D3 — СЛ и ВЛ.** С параметрами 02 §4.1 бюджеты ±5 % не сходятся: СЛ «от» 52,6 млн при 58 (−9,3 %); ВЛ «от» 25,0 при 28,2 (−11,5 %), «до» 124,8 при 138 (−9,6 %). Пересчитано: СЛ 653 000 / 0,58, ВЛ 465 000 / 0,84; фикстуры № 6, 7, 10 и тест № 14 изменились. Дописать в D2 «и СЛ, ВЛ».
2. **Коридоры ₽/м²** §2.2 — границы: минимум ppm в данных — ОЯ 265,8, СЛ 630,1, ВЛ 441,5 тыс.; «₽/м² от» на сайте вычисляемое, `[legend-sync]` проверяет вложенность. Подтвердить.
3. **D15 против 02 № 17:** при КС 8 % платёж после 15 лет — 116 895 (11 %), не 151 051. Принято по D15.
4. **Округление:** итог = сумма округлённых частей (№ 3, 9 на 1 ₽ больше, чем в 02).
5. **Факты компании:** сдано 102 856 м² («более 100 000»), строится ≈ 96 800 («≈ 95 000», в §2.1 — 94 000); «передано 1 127» по формуле §2.1 включает 4 брони — нужна формулировка («проданы») или допуск.
6. **OG (D62):** «47 планировок» ≠ 43 и ≠ 50 `FloorPlan`.
7. **`[legend-dates]` и гайды:** реальные даты рынка в `src/content/guides/**` гейт поймает — исключение или токены `{{market.*}}`.
8. **Владение:** `site/.generated/**` → data, `src/content.config.ts` → content (в §7.2 их нет).
9. **Рассрочка:** строгое «последний платёж до начала квартала ввода» — tz-1 4 мес. (в 02 — 5).
10. **D21:** все «1 спальня» — евродвушки, `…/1-komnatnye/` порога не наберут (учесть в 50-seo).
