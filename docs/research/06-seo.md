# 06 — SEO под Яндекс и Google: девелопер премиальных новостроек в Подмосковье

Дата: 01.11.2026, ред. 3 (после ревью r2). Основа — бриф, портфель 01 («Окоём», 5 ЖК), отчёты 02/03/07/08/09 ред. 2, опыт «Сажени».

Обозначения: `{zhk}` — слаг ЖК, СЗ — спецзастройщик, лот — квартира или таунхаус в продаже, `closed | open | prod` — режимы индексации (§3.7).

**Проверка.** Веб-поиск исчерпан, факты сверены WebFetch по первоисточникам, Lighthouse — по исходнику 13.6.0, длины и маршруты — скриптом. Частоты — оценки.

## 0. TL;DR

1. **Яндекс — приоритет.** Алиса AI отвечает на 42% запросов, 90% её источников — из ТОП-10.
2. **Контракт URL — код в §3.0:** `ROUTES` и 27 ключей query из словаря 03. Расхождений с соседями 20: 7 закрыл 06, 13 правят соседи (§3.1).
3. **Индексируется планировка** `planirovki/3k-112m/`. Лот — 200 навсегда, canonical на итоговую цель, поштучных 301 нет.
4. **Демо — `INDEXING_MODE=closed`** (рекомендую): bot-meta и группа ИИ-ботов в robots.txt, без `llms.txt`, ИНН, координат, `sameAs`. LH SEO = 100.
5. **Title ≤ 60,** ключ интента первым и не удаляется.
6. **₽/мес, ставки, взнос, срок кредита — только в `[data-ad=mortgage]`** (08 §2.4), не в мета, H1, `llms.txt` и фидах.
7. **Семейная ипотека с 01.10.2026:** срок кредита не ограничен, **льготная ставка — 15 лет** (ДОМ.РФ). «Срок ≤ 15 лет» ред. 2 — ошибка.
8. **YML «Квартиры в ЖК»** — главный рычаг Яндекса. **YRL — два профиля:** `realty` и `direct`.
9. **Schema:** `RealEstateListing` + `AggregateOffer` → `ApartmentComplex` / `FloorPlan`, каталог — `ItemList` без `Offer`.
10. **Новые гейты:** `[canonical-target]`, `[redirect-chain]`, `[intent-kw]`, `[mode]`, `[ad-meta]`, `[jsonld-id]`, `[404]`, `[calc-subsidy]`, `feeds-assert --profile`.

## 1. Контекст 2026

| Факт | Вывод |
|---|---|
| **Алиса AI** — 42% запросов ([Sostav][sostav]). Ашманов: сайтов вне ТОП-10 в ответах — 10% против 40% (e-commerce), шанс падает «примерно от пятой позиции» ([Retail.ru][retail]) | Цифры — в первом абзаце |
| **`YandexAdditional(Bot)`** — запрет «ограничивает отображение контента… в ответах Алисы AI», 2–14 дней ([Яндекс][yadd]) | В `prod` открыты |
| **ИИ-боты:** GPTBot, OAI-SearchBot, ChatGPT-User ([OpenAI][oai]); ClaudeBot, Claude-SearchBot, Claude-User ([Anthropic][anth]); PerplexityBot, Perplexity-User ([Perplexity][pplx]); CCBot ([CC][ccbot]). Google-Extended, Applebot-Extended — токены без краулера ([Google][gext], [Apple][apple]). ChatGPT-User и Perplexity-User могут игнорировать robots.txt | В `closed` — `Disallow: /`, остальное страхует плашка «Демо» |
| **YML «Недвижимость»:** «Квартиры в ЖК» и «Галерея объявлений»; ≤ 10 фото на оффер, в сете без одинаковых; 30 000 офферов, 200 МБ ([справка][yml]) | P0 в проде |
| **YRL.** Недвижимость: `category` `таунхаус`, `<image tag="plan">`, обязательны `creation-date`, `new-flat`, `sales-agent/phone`, `location` — адрес или координаты ([ТТ][yrt]). Директ: `дом с участком` + `house-type`, без `tag` ([ТТ][yrl]) | Два профиля (§6) |
| **Google:** FAQ-сниппеты сняты 07.05.2026 ([Google][faq]), крошек на мобиле нет ([Google][crumbs]), Event — без РФ ([Google][event]). У `Article` лимита headline нет, фото 16x9, 4x3, 1x1, индексируемые ([Google][art]). Спам-апдейты 2026 бьют по doorway ([GSQI][spam]), Турбо закрыты ([Хабр][turbo]) | FAQ — для Яндекса и LLM; пороги |
| **168-ФЗ** (с 01.03.2026): название ЖК в рекламе ДДУ — кириллицей, кроме введённых ранее. Ст. 10.1 ЗоЗПП — информация «в общедоступных местах»; сайт не назван, но норма, вероятно, распространяется ([101-app][168]) | «Предчистовая», не white box |
| **Ст. 7 214-ФЗ:** гарантия — от 3 / 3 / 1 года на дом, оборудование, отделку ([КонсультантПлюс][214]) | «5 лет» — «по договору» |
| **Семейная ипотека**, кредиты с 01.10.2026, Москва и МО: 12/10/8/6/4% при 1/2/3/4/5+ детях, лимит 12/15/18 млн ₽, ребёнок младше 7 лет. «Максимальный срок… не ограничен», субсидирование — «не более 15 лет», потом ставка растёт до меньшего из «базовая + 4%» и «ключевая + 3–3,5%». 6% — при своих ≥ 50% ([ДОМ.РФ][domrf], 25.09.2026) или при погашении половины за год ([РБК][rbc]) | `mortgage.json`: `subsidyYears: 15`, `maxTermYears: null`, `postSubsidy` |
| **Ключевая — 14%,** сохранена 23.10.2026 ([ЦБ][cbr], [Bankiros][cb]), заседание — 18.12.2026 | Обновить гайды |

⚠️ «Одна семейная ипотека на семью» нет ни у РБК, ни у ДОМ.РФ — без ссылки на Минфин не вносим.

## 2. Семантика

**Методика:** Wordstat → keys.so → кластеры по ТОП-10 (hard ≥ 4), кластер = страница. Интент: Н — навигационный, К — коммерческий, И — информационный. ТОП-10 — оценка до съёма выдачи.

| Кластер | Запросы → /мес | Инт. | ТОП-10 | Страница |
|---|---|---|---|---|
| Бренд | окоём, официальный сайт, отзывы → 0, потом 1–5 тыс. | Н | сайт, карты | `/`, `/o-kompanii/` |
| ЖК | жк {имя} 2–10 тыс.; цены, планировки — 5–15% от него; ход строительства 5–10%; шахматка 1–3% | Н | сайт, агрегаторы, видео | `/zhk/{zhk}/…` |
| Гео | новостройки подмосковья 30–60 тыс.; на западе 1–3; рублёвка 0,5–2; истра, звенигород 0,5–3 | К | агрегаторы | `/zhk/`, `zapad/`, title ЖК |
| Класс | премиум, бизнес-класс 0,3–3 тыс.; клубный дом на рублёвке 0,3–0,8; элитные 1–3 | К/И | агрегаторы, статьи | `/zhk/`, «Старые липы», гайд |
| Малоэтажные | малоэтажные новостройки, малоэтажный жк 0,5–2 тыс. | К | агрегаторы, ЖК | `/novostroyki/maloetazhnye/` |
| Тип | 2-, 3-, 4-комнатная 2–5 / 1–3 / 0,3–0,8 тыс.; евродвушка 0,3–1 | К | агрегаторы | `/kvartiry/{tip}/` |
| Таунхаусы | от застройщика 3–8 тыс.; с участком 0,3–1,5 | К | агрегаторы, посёлки | `/taunhausy/` |
| Характеристика | с отделкой 2–5 тыс.; терраса 1–3; пентхаус 1–2; потолки 0,3–1; вид на воду, лес 0,3–1; у воды, у леса 0,5–1,5 | К | агрегаторы, ЖК | `/kvartiry/{facet}/`, `/novostroyki/{facet}/` |
| Срок | сдача 2027 0,5–1,5 тыс.; готовые 2–5 | К | агрегаторы | `sdacha-2027/`, `gotovye/` |
| Покупка | семейная ипотека 2–5 тыс.; под семейную 0,5–2; от застройщика 5–10; рассрочка, trade-in 1–3 | К/И | банки, СМИ | `/kak-kupit/…` |
| Инфо | эскроу 10–30 тыс.; приёмка 5–10; ДДУ, проверка застройщика 2–8 | И | СМИ, юристы | `/zhurnal/…` |

- **Городов нет:** в ТОП «новостройки истры» — агрегаторы, а у нас по одному ЖК в городе.
- **Вид на воду и лес** — H2 на `/novostroyki/u-vody/` и `u-lesa/`. **Потолки ≥ 3,3 м** — `s-vysokimi-potolkami/` при спросе ≥ 200. **«Клубный дом на Рублёвке»** — H2 «Старых лип».
- **Малоэтажные** — все дома ЖК ≤ 5 этажей: «Сосновая гряда» (4–5) и «Высокий луг» (4). Этажность — цифрами. ⚠️ Термин — к 08.
- **«Элитные»** — гайд о классах жилья: описывает термин, а не присваивает его ЖК. Исключение из запрет-листа 08 — `article[data-kind=guide]`, на согласование.
- **Минус-слова:** вторичка, аренда, посуточно, доля, эконом, торги, «новая москва», химки.

## 3. Структура под SEO

### 3.0 Нормативный листинг

**Владелец — SEO.** 03 §2 и 07 §4.2 ссылаются на листинг. Транслит «Сажени» (`х→h й→y щ→shch`, без `ь`). Слаги ЖК — `sosnovaya-gryada`, `starye-lipy`, `tihiy-zaton`, `olhovyy-yar`, `vysokiy-lug`.

```ts
// src/lib/routes.ts · ix: index (по умолч.) | canon | noindex | asset (X-Robots-Tag) | open
export const TIP = ['studii','1-komnatnye','2-komnatnye','3-komnatnye','4-komnatnye','penthausy',
  's-terrasoy','s-otdelkoy','s-patio','dvuhurovnevye'];
export const KV_FACET = [...TIP,'gotovye','sdacha-:yyyy','pod-semeynuyu-ipoteku','s-vysokimi-potolkami'];
export const NOV_FACET = ['zapad','u-vody','u-lesa','maloetazhnye'];
export const WAYS = ['ipoteka','semeynaya-ipoteka','rassrochka','trade-in','eskrou','materinskiy-kapital',
  'bronirovanie','distancionno','it-ipoteka','voennaya-ipoteka'];  // it-, voennaya- — при ≥ 10 лотах в лимите
export const PLAN = /^(studiya|[1-5]k|[2-5]e|penthaus|taunhaus|dom-na-kryshe)-\d{2,3}m(-\d)?$/;
export const ROUTES = [
 {p:'/', sm:'pages'}, {p:'/zhk/', sm:'pages'}, {p:'/zhk/:zhk/', sm:'zhk'},
 {p:'/zhk/:zhk/:s(lokaciya|galereya|dokumenty|genplan|hod-stroitelstva)/', sm:'zhk'},
 {p:'/zhk/:zhk/hod-stroitelstva/:yyyy-:mm/', sm:'zhk', gate:'hod-min'},
 {p:'/zhk/:zhk/kvartiry/', sm:'podborki'}, {p:'/zhk/:zhk/kvartiry/:tip/', sm:'podborki', gate:'facet-min'},
 {p:'/zhk/:zhk/taunhausy/', sm:'podborki', gate:'facet-min'},
 {p:'/zhk/:zhk/planirovki/', sm:'planirovki'}, {p:'/zhk/:zhk/planirovki/:plan/', sm:'planirovki'},
 {p:'/zhk/:zhk/kvartira/k:korpus-:nomer/', ix:'canon'}, {p:'/zhk/:zhk/taunhaus/t:blok-:nomer/', ix:'canon'},
 {p:'/zhk/:zhk/shahmatka/', sm:'zhk', gate:'!lowrise'}, {p:'/zhk/:zhk/shahmatka/k:korpus/', sm:'zhk'},
 {p:'/zhk/:zhk/:s(parking|kladovye|kommercheskie-pomeshcheniya)/', sm:'pages', gate:'≥ 1 лот'},
 {p:'/zhk/:zhk/kommercheskie-pomeshcheniya/k:korpus-p:nomer/', sm:'pages'},
 {p:'/kvartiry/', sm:'podborki'}, {p:'/kvartiry/:facet/', sm:'podborki', gate:'facet-min'},
 {p:'/taunhausy/', sm:'podborki', gate:'facet-min'}, {p:'/novostroyki/:facet/', sm:'podborki', gate:'≥ 2 ЖК'},
 {p:'/kak-kupit/', sm:'pages'}, {p:'/kak-kupit/:way/', sm:'pages'},
 {p:'/:h(akcii|novosti|zhurnal|hod-stroitelstva|kommercheskaya-nedvizhimost|parking-i-kladovye)/', sm:'pages'},
 {p:'/:h(akcii|novosti|zhurnal)/:slug/', sm:'pages'}, {p:'/novosti/stranica-:n/', sm:null},
 {p:'/:s(o-kompanii|dokumenty|kontakty|zapis-na-prosmotr|faq|partneram|vakansii|karta-sayta|pravovaya-informaciya)/', sm:'pages'},
 {p:'/pravovaya-informaciya/:doc/', ix:'noindex'},       // политика, согласия, условия брони, cookie
 {p:'/:s(izbrannoe|sravnenie|spasibo)/', ix:'noindex'},  // без canonical (09)
 {p:'/files/**', ix:'asset'}, {p:'/feeds/**', ix:'asset'}, {p:'/og/**', ix:'asset'}, {p:'**/*.json', ix:'asset'},
 {p:'/plans/**', ix:'open'}, {p:'/_astro/**/*.@(jpg|jpeg|png|webp|avif|svg)', ix:'open'},  // в closed — asset
];  // 404.html без canonical и og:url; /dev/** не в dist
// src/lib/query.ts — словарь 03 §2.2, порядок = нормализация
export const QUERY_KEYS = ['zhk','korpus','bedrooms','rooms','euro','price','area','plot','pay','down','term',
  'prog','children','etazh','ready','finish','view','feat','kind','levels','status','promo','sort','mode','cell','ids','note'];
export const AD_KEYS = ['utm_source','utm_medium','utm_campaign','utm_content','utm_term','utm_referrer','yclid',
  'ysclid','gclid','_gl','cm_id','yadclid','yadordid','_openstat','from','roistat','etext','erid','rb_clickid','_ym_debug'];
```

- **Слаг планировки:** `3k-112m`, `2e-46m` (евро), `studiya-28m`, `penthaus-246m`, `taunhaus-214m`, `dom-na-kryshe-260m`; площадь — `Layout.areaNominal`. Совпал слаг — `-2`, зеркальная — та же страница. Стиль 03 и 02 вместо `3-112`: меньше правок.
- **Состояние без URL:** генплан — `?korpus=k2&etazh=7` через `replaceState`, `<a>` корпуса ведёт на `shahmatka/k2/`. «Показано N» — в `history.state`. Калькулятор — hash (`#prog=family&children=2&term=15`), на сервер не уходит.
- **Прогон `[route-contract]`** на 45 URL соседей: 09 — 7/7, 07 — 6/7, 02 — 2/3, 08 — 2/4, 03 — 13/22, 01 — 0/2. Провал `/dev/facade/` — только dev, остальные 14 — строки 1, 3, 9, 15, 16 §3.1. Ключ `floor` у 07 роняет `[clean-param-sync]` — строка 5.

### 3.1 Что меняют соседи

| # | Тема | Было | Норма | Правит |
|---|---|---|---|---|
| 1 | Хаб покупки | 03: `/sposoby-pokupki/`, `ipoteka/semeynaya/` | `/kak-kupit/{way}/`, `semeynaya-ipoteka/` (06, 09) | 03 |
| 2 | Слаг планировки | 06: `3-112`, `ph-246` | `3k-112m`, `penthaus-246m`, `-2` | 06 ✅ |
| 3 | Таунхаусы | 03: `kvartiry/taunhausy/`, `villy`, `dom-3-12`; 02: `{k}-{n}` | `/zhk/{zhk}/taunhausy/`, лот `taunhaus/t3-12/`; вилл в портфеле нет | 02, 03 |
| 4 | Ключи query | 06: 16, `floor`, `n` | 27 ключей 03, `etazh`; `n` — в `history.state` | 06 ✅ |
| 5 | Словарь 07 | `url-keys.ts`, `terrace`, `kv`, `floor` | `lib/query.ts`, `feat=terrace`, без `kv`, `etazh` | 07 |
| 6 | Генплан | 06: `#k2-e7` | `?korpus=k2&etazh=7` (03) | 06 ✅ |
| 7 | Чип пресета | 06: `sessionStorage` | `<a>` на чистый путь, JS дописывает query (03) | 06 ✅ |
| 8 | Коммерция | 06: `/kommerciya/`, `/parking/`, `/kladovye/` | Как у 03: `/kommercheskaya-nedvizhimost/`, `/parking-i-kladovye/`; у ЖК — `parking/`, `kladovye/`, `kommercheskie-pomeshcheniya/` | 06 ✅ |
| 9 | Фасеты | 03: `/kvartiry/u-lesa/`, `/novostroyki/{gorod}/`, `infrastruktura/` | `/novostroyki/u-lesa/`, без городов, `infrastruktura` → `lokaciya/` | 03 |
| 10 | Sitemap | 07: `-kvartiry` | `-podborki`: «kvartiry» путают с лотами | 07 |
| 11 | Цикл | 03, 07: «ЖК сдан → маска»; 02: лот → 301 через 60 дней | Триггер — «распродан + 60 дней»; лот — 200 навсегда | 02, 03, 07 |
| 12 | Служебные | 03: «вне LH-SEO» | bot-meta `noindex, follow`, LH = 100 | 03, 07 |
| 13 | Файлы | 06: `/pdf/**`, «~930 PDF» | `/files/**` (07) | 06 ✅ |
| 14 | Title, каталог | 06: 35–65, `AggregateOffer` | ≤ 60 (08), `ItemList` без `Offer` (07) | 06 ✅ |
| 15 | Слаги ЖК | 01: `tikhiy-zaton`, `olkhovyy-yar` | `tihiy-zaton`, `olhovyy-yar` (`х→h`) | 01 |
| 16 | Юр. документы | 08: `/usloviya-bronirovaniya/` и др. | `/pravovaya-informaciya/{doc}/` | 08 |
| 17 | Демо | 08: «индексируем»; §7 — `X-Robots-Tag` без агента | Режимы §3.7; вариант 2 вычеркнуть (роняет LH) | 08 |
| 18 | Демо-данные | 08 §2.9: `Disclaimer zhk` с ИНН | В демо — без ИНН (08 §7) | 08 |
| 19 | Флаг | 07: `PUBLIC_INDEXING` | `INDEXING_MODE` | 07 |
| 20 | Калькулятор | 03: семейная, `term=30` | Допустимо, но два платежа: до и после 15 лет | 03 |

### 3.2 Clean-param и robots.txt

Строки собираются из `AD_KEYS` и `QUERY_KEYS`: 182 и 165 знаков при лимите 500. Директива межсекционная, регистр учитывается, маски — только в префиксе пути ([справка][cp]). Префикса нет: статика игнорирует query, любой параметр — дубль. Тот же список — в «GET-параметрах» Вебмастера ([справка][getp]).

```
User-agent: GPTBot            # группа — только в closed
User-agent: OAI-SearchBot
User-agent: ChatGPT-User
User-agent: ClaudeBot
User-agent: Claude-SearchBot
User-agent: Claude-User
User-agent: PerplexityBot
User-agent: Perplexity-User
User-agent: CCBot
User-agent: Google-Extended
User-agent: Applebot-Extended
User-agent: YandexAdditional
User-agent: YandexAdditionalBot
Disallow: /

User-agent: *
Disallow:
Clean-param: utm_source&utm_medium&utm_campaign&utm_content&utm_term&utm_referrer&yclid&ysclid&gclid&_gl&cm_id&yadclid&yadordid&_openstat&from&roistat&etext&erid&rb_clickid&_ym_debug
Clean-param: zhk&korpus&bedrooms&rooms&euro&price&area&plot&pay&down&term&prog&children&etazh&ready&finish&view&feat&kind&levels&status&promo&sort&mode&cell&ids&note
Sitemap: https://{host}/sitemap-index.xml      # open и prod
```

`[clean-param-sync]`: ключи robots = `QUERY_KEYS ∪ AD_KEYS`, строка ≤ 500. `[param-href]`: в HTML нет `<a href>` с `?`, ссылки квиза (09) и чипы дописывает JS.

### 3.3 Какие комбинации становятся страницей

| Комбинация | Страница, если в продаже | Иначе |
|---|---|---|
| ЖК × тип, ЖК × таунхаусы | ≥ 3 лотов; терраса, пентхаус, отделка, патио — плюс рукописный абзац | Фильтр, в YML — лотами |
| Глобальный тип, характеристика, `/taunhausy/` | ≥ 5 лотов в ≥ 2 ЖК и спрос ≥ 200/мес | Фильтр |
| `sdacha-{год}`, `gotovye` | ≥ 2 корпусов и ≥ 10 лотов | Фильтр |
| `/novostroyki/{facet}/` | ≥ 2 ЖК | — |
| `it-ipoteka/`, `voennaya-ipoteka/` | ≥ 10 лотов в лимите программы | Раздел `/kak-kupit/ipoteka/` |
| Тройки, площадь, этаж, цена | Никогда | Фильтр |

По портфелю 01 проходят `/taunhausy/` (2 + 12 в 2 ЖК с 14.11), `gotovye` (11 + 6), `sdacha-2027`, `zapad` (4 ЖК), `u-vody`, `u-lesa`, `maloetazhnye` (по 2 ЖК). «Старые липы» (6 лотов) закрывает YML лотами.

**`/kvartiry/pod-semeynuyu-ipoteku/`:**
- **отбор** — цена ≤ лимит / 0,8: 15 / 18,75 / 22,5 млн ₽ при 1 / 2 / 3+ детях, в HTML — для 2 детей;
- **H1 и абзац** — без условий кредита;
- **`section[data-ad=mortgage]` + `Disclaimer mortgage`:** условия, пояснение «Полностью укладываются в лимит при взносе 20%», поле «Мой взнос, ₽» (лимит ограничивает кредит, а не цену), калькулятор по детям на 15 лет, длиннее — два платежа;
- **карточки** — цена, ₽/м², «Рассчитать платёж».

### 3.4 Карточки, комнатность, объём текста

**Комнатность** — поля 02 `bedrooms`, `euro`, `roomsLegal`. URL — по `bedrooms + euro` (евро-2 — в `/2-komnatnye/`), в H1 и description евро названо прямо. В фидах `rooms` — по ТТ.

**Планировка** индексируется: SVG, экспликация, 3–6 особенностей, свободные лоты со ссылками, 4 похожие. **Лот** — вне sitemap. **Шахматка** — HTML, ячейки — ссылки.

| Шаблон | Слов в `<main>` | Уник. | Обязательно |
|---|---|---|---|
| ЖК | 900–1500 блоками, не `<details>` | ≥ 0,8 | «Факты о ЖК», «Квартиры в ЖК», 6–8 FAQ, документы |
| ЖК × тип | 250–500, рукописных ≥ 80 | ≥ 0,6 | Сводка, планировки, 3–4 FAQ |
| Глобальная | 400–700 | ≥ 0,6 | Критерии, сравнение ЖК |
| Планировка | 120–250 | ≥ 0,4 | ≥ 3 особенности |
| Ход за месяц | ≥ 150 рукописных | ≥ 0,5 | «% по корпусам», ≥ 6 фото с датой |
| Статья | 1200–2500 | ≥ 0,8 | Источник у каждого числа, ≥ 2 коммерческие ссылки |

**«Факты о ЖК»** — `<dl>` из 10 чисел под H1 (класс, этажность, квартир, в продаже, цена от, ₽/м², потолки, ввод, до МКАД, отделка). Питает YML, `ApartmentComplex`, `llms.txt`.

### 3.5 Перелинковка

- **Глубина ≤ 3:** главная → ЖК → ЖК × тип → планировка, лот — 4-й уровень.
- **Ссылки:** ЖК → каталог, шахматка, ход, документы, 2–3 других ЖК; ЖК × тип → планировки, соседние типы, тот же тип в других ЖК; планировка → родитель, похожие, лоты; статья → ≥ 2 коммерческие. Крошки везде.
- **Запрещённые анкоры:** «Подробнее», «Здесь», «Тут», «Далее», «Читать (далее)», «Узнать больше», «Смотреть», «Перейти», «Ещё» — `[link-text]`.

### 3.6 Жизненный цикл URL

| Событие | На странице | Потом |
|---|---|---|
| Лот продан | 200, «Продана», похожие; из фидов уходит, в шахматке — `<span>` | 200 навсегда, canonical — на планировку или её 301-цель |
| Планировка распродана | 200, «Нет в продаже», похожие, форма | +60 дней — 301 на ЖК × тип, иначе на каталог ЖК |
| ЖК × тип ниже порога | Плашка | +60 дней — 301 на каталог ЖК |
| ЖК распродан, 60 дней без лотов | — | Маски `/zhk/:zhk/{kvartiry,kvartira,taunhaus,taunhausy,planirovki}/**` → `/zhk/:zhk/` |
| Акция завершена | «Завершена» | +30 дней — 301 на `/akcii/` |

- **Сдача ничего не редиректит:** «Сосновая гряда» и «Старые липы» сданы, но лоты есть. ЖК, ход и документы живут всегда.
- **Почему лот не 301:** canonical уже склеивает сигналы, по старой ссылке человек видит «Продана» и похожие. `firebase.json` растёт только на планировки, посадочные и акции — ~300 правил за жизнь портфеля.
- **Без цепочек:** правило пишется на итоговую цель (`[redirect-chain]`). **Память** — `data/lifecycle.json` и `published-urls.lock`, `[url-lock]`.

### 3.7 Режимы индексации

`INDEXING_MODE` — одна переменная вместо девяти флагов, по умолчанию `closed`. **Решает Антон.** Рекомендую `closed`: в отличие от мебели «Сажени», в выдачу и ответы ИИ попадут цены, СЗ и «сайт застройщика» вымышленной компании. 08 (TL;DR 14) советует индексировать — расхождение за Антоном.

| Что | `closed` (A) | `open` (B) | `prod` |
|---|---|---|---|
| bot-meta `yandex`, `googlebot`, `bingbot` | `noindex, nofollow` везде | Служебные — `noindex, follow` | Как `open` |
| Общий `meta robots`, `X-Robots-Tag` HTML | Нет: роняют LH | Нет | Нет |
| Группа ИИ-ботов | `Disallow: /` | Нет | Нет |
| `Sitemap`, IndexNow | Нет | Да | Да |
| `llms.txt` | Нет | Строка 1: «Демо-проект: компания, ЖК и цены вымышлены» | Полный |
| title | Как в `prod` | + « · демо», основа ≤ 53 | §4 |
| `taxID`, ИНН, ОГРН, `geo`, `sameAs`, координаты YRL | Нет (08 §7) | Нет | Да |
| Карта | Сдвинутая метка (01 §8), без `GeoCoordinates` | То же | Точная |
| `X-Robots-Tag` на файлы | `asset` и `open` (картинки) | `asset` | `asset` |
| Фиды · OG | Не шлём · метка «Демо» | То же | Шлём · фото |

- **LH:** в `closed` `is-crawlable` = 1 с предупреждением — открыты общий агент, DuckDuckBot и archive.org_bot. Группа ИИ-ботов не мешает: аудит проверяет только пять агентов. Проверить на 3 шаблонах.
- **Картинки:** noindex страницы не закрывает её картинки — в `closed` заголовок ставим на файлы. `[mode]` сверяет всю таблицу.

## 4. Шаблоны title, description, H1

**Длины:** title ≤ 60 (08 §9.1; Google режет около 580 px), description 120–160 на каждой 200 (`[desc-all]`).

**Правила:**
- порядок: ключ интента → объект → цена или место → «от застройщика», бренд;
- сокращение: убрать «| Окоём» → «официальный сайт застройщика» → «сайт застройщика» → убрать «от застройщика» → убрать цену;
- ключ интента («ЖК «Имя»», «планировка», «цены», «шахматка», «ход строительства», «таунхаусы») не удаляется — `[intent-kw]`;
- H1 ≠ title: объект без хвоста («Квартиры в ЖК «{Имя}»», «Планировка {gen} {S} м²»). Цена — до 0,1 млн ₽ вверх, даты — `asOf`.

**`lib/morph.ts`:** тип `{nom, gen, acc, plNom, plGen, short}`; место `{title ≤ 20, prep}` — «на Рублёвке», «на Новорижском шоссе», «в Апрелевке». «Городской округ» — только в тексте.

Знаков — максимум по 5 ЖК:

| Страница | Title |
|---|---|
| ЖК | ЖК «Старые липы» на Рублёвке — официальный сайт застройщика (59); у трёх ЖК — «сайт застройщика» (≤ 59) |
| Каталог ЖК | Квартиры в ЖК «{Имя}»: цены и планировки от застройщика (≤ 60) |
| ЖК × тип | 4-комнатные квартиры в ЖК «{Имя}» — от 124,5 млн ₽ (59) |
| Таунхаусы ЖК | Таунхаусы в ЖК «{Имя}» — участок 1,5–3 сот. (52) |
| Планировка | 4-комнатная 148 м² в ЖК «{Имя}»: планировка и цена (59) |
| Лот | 2-комнатная № 148, 64,2 м², 12-й этаж — ЖК «{Имя}» (59) |
| Шахматка · генплан | Шахматка ЖК «{Имя}»: свободные квартиры по корпусам (60) · Генплан ЖК «{Имя}»: корпуса и свободные квартиры (57) |
| Ход строительства | Ход строительства ЖК «{Имя}»: фото и сроки по корпусам (60); месяц — «…: сентябрь 2026» (52) |
| Глобальные | 3-комнатные квартиры в новостройках Подмосковья \| Окоём (55); Таунхаусы в Подмосковье от застройщика — от 57,7 млн ₽ (54) |
| Ипотека | Квартиры под семейную ипотеку в Подмосковье \| Окоём (51); Семейная ипотека с 1 октября 2026: новые условия (48), H1 — «…года: что изменилось» |

**Description:**
- **лот:** «{short} № {n}, {S} м², {этаж}-й этаж из {N}, корпус {k}, ЖК «{Имя}». {P} млн ₽ на {asOf}, сдача {кв} кв. {год}. План, ипотека, бронь» — 124–157 знаков; «дом сдан», у таунхауса — «участок {a} сот.»;
- **под семейную ипотеку:** «{N} квартир в ЖК «Окоём», которые полностью укладываются в лимит программы. Условия и расчёт — на странице, цены на {asOf}»;
- **ипотечные страницы** — без «%», «₽/мес», взноса и срока (`[ad-meta]`).

## 5. Schema.org

**Сниппет дают** `Organization`, `BreadcrumbList` (Google, десктоп) и крошки (Яндекс). Остальное — для сущностей и LLM. **Не ставим:** `Product`, `AggregateRating`, `Review`, `SearchAction`, `Person` в демо, `Event` (кроме дня открытых дверей).

| Страница | Узлы `@graph` (+ `WebSite`, `Organization#org`) |
|---|---|
| ЖК | `RealEstateListing` (`datePosted` = `salesStart`, `AggregateOffer` + Sell, seller → `#sz-{zhk}`) → `ApartmentComplex#zhk` (address, numberOf(Available)AccommodationUnits, amenityFeature; в `prod` — geo); `Organization#sz-{zhk}` → parentOrganization; крошки; FAQ |
| Каталог, подборки | `CollectionPage` + `ItemList` URL планировок без `Offer`, ≤ 3 КБ (07) |
| Планировка | `RealEstateListing` + `AggregateOffer` → `FloorPlan#plan` (floorSize, numberOfRooms, numberOfBedrooms, layoutImage) |
| Лот | Крошки + `Apartment` / `SingleFamilyResidence` (floorLevel, floorSize, accommodationFloorPlan → заглушка `{plan}#plan`), без offers |
| Ход · новость | `Article` + `VideoObject` (uploadDate, thumbnailUrl, duration, transcript) · `NewsArticle`; image — 16x9, 4x3, 1x1 от фото, не OG |
| Контакты · ДОД | `RealEstateAgent#office` (в `prod` — geo) · `Event` |

Пример для `closed` и `open` (цены — 01):

```json
{"@context":"https://schema.org","@graph":[
 {"@type":"RealEstateListing","@id":"{u}#webpage","datePosted":"2024-04-15","about":{"@id":"{u}#zhk"},
  "offers":{"@type":"AggregateOffer","priceCurrency":"RUB","lowPrice":11500000,"highPrice":70000000,"offerCount":236,
   "businessFunction":"http://purl.org/goodrelations/v1#Sell","seller":{"@id":"{s}/#sz-tihiy-zaton"}}},
 {"@type":"ApartmentComplex","@id":"{u}#zhk","name":"ЖК «Тихий затон»","numberOfAccommodationUnits":612,
  "numberOfAvailableAccommodationUnits":236,"address":{"@type":"PostalAddress","addressRegion":"Московская область",
  "addressLocality":"Мытищинский городской округ","streetAddress":"Дмитровское шоссе, 26 км, квартал «Тихий затон»"}},
 {"@type":"Organization","@id":"{s}/#sz-tihiy-zaton","name":"ООО «СЗ «Окоём Затон»","parentOrganization":{"@id":"{s}/#org"}},
 {"@type":"Organization","@id":"{s}/#org","name":"Окоём","alternateName":["Окоем","Okoem"],"url":"{s}/","logo":"{s}/logo.png"}]}
```

- **`prod` добавляет** `taxID`, `geo`, `sameAs` (без Meta), `contactPoint` RU-MOW и RU-MOS.
- **Правила:** один `@graph` из данных; `lowPrice` = «от», `offerCount` = «N в продаже».
- **`[jsonld-id]`:** у каждой ссылки `{"@id"}` есть узел в том же `@graph`; для чужой страницы — заглушка `{@type, @id, url}`.

## 6. Фиды

| Фид | Файл | `closed`/`open` · `prod` |
|---|---|---|
| Вебмастер «Квартиры в ЖК» | `/feeds/yml-realty.xml` | Строим · **P0** |
| Яндекс Недвижимость | `/feeds/yrl-realty.xml`, ID — [newbuildings.tsv][tsv] | Строим · P1 |
| Директ (09) | `/feeds/yrl-direct.xml`, `direct-realty-campaigns.xml` | Строим · P1 |
| ЦИАН · Авито · Домклик ([ЦИАН][cian]) | По их ТТ | — · P1 · P1 · P2 |

**Товарный фид не нужен:** для Вебмастера — YML «Недвижимость», для Директа — YRL `direct`.

**YML** ([справка][yml]):
- **сет** — ЖК, `/zhk/{zhk}/`; **оффер ЖК** — тот же url без сета: ≥ 4 `picture`, адрес, класс; координаты — только в `prod`;
- **`groups`** — строка = ЖК × тип (`price from="true"`, «Число объявлений»); **`lots`** — строка = лот, если в ЖК < 20 свободных или у типа < 3 («Старые липы», «Сосновая гряда»);
- **«Галерея объявлений»** — для `/taunhausy/`: сет = посадочная, ≥ 3 планировки;
- ≤ 10 фото без повторов в сете, поэтому у лота свой PNG — план с отметкой на этаже.

**YRL — два профиля** в `feeds/profiles.ts`:

| Тег | `realty` ([ТТ][yrt]) | `direct` ([ТТ][yrl]) |
|---|---|---|
| Таунхаус | `таунхаус`, `lot-area` в сотках | `дом с участком` + `house-type` |
| План | `<image tag="plan">` первым | Первым `<image>` |
| `creation-date` | Обязателен: первая публикация лота (lock) | `creation-time`, необязателен |
| `new-flat`, `sales-agent/phone` | Обязательны | Необязательны |
| `location` | Демо — `address`, `prod` — + координаты | То же |
| `building-state` · `deal-status` | `unfinished` строится, `built` не сдан, `hand-over` сдан · `214ФЗ` или `продажа от застройщика` (ДКП) | То же |

Образец `realty` в `closed` (380 тыс. ₽/м², у ЖК — 300–390):

```xml
<offer internal-id="tihiy-zaton-k2-145">
 <type>продажа</type><category>квартира</category><creation-date>2026-09-01T10:00:00+03:00</creation-date>
 <url>{s}/zhk/tihiy-zaton/kvartira/k2-145/</url>
 <location><country>Россия</country><region>Московская область</region>
  <locality-name>Мытищинский городской округ</locality-name><address>Дмитровское шоссе, 26 км, квартал «Тихий затон»</address></location>
 <sales-agent><phone>+74950000000</phone><category>застройщик</category><organization>ООО «СЗ «Окоём Затон»</organization></sales-agent>
 <deal-status>214ФЗ</deal-status><price><value>29790000</value><currency>RUB</currency></price>
 <area><value>78.4</value><unit>кв. м</unit></area><rooms>2</rooms><floor>7</floor><new-flat>да</new-flat>
 <yandex-building-id>{id}</yandex-building-id><yandex-house-id>{id}</yandex-house-id>
 <built-year>2027</built-year><ready-quarter>4</ready-quarter><building-state>unfinished</building-state>
 <image tag="plan">{s}/feeds/img/tihiy-zaton-k2-145-plan.png</image><image>{s}/feeds/img/tihiy-zaton-dvor-1.jpg</image>
</offer>
```

**Генерация:** из `catalog/*.json` в `pages/feeds/*.xml.ts`. План — PNG ≥ 1200 px, рендеры — JPEG 1600 px без надписей. Пересборка — 00:05 МСК (09). Без планировки модерацию не пройти ([Sostav][sostavmod]).

## 7. Яндекс

| Коммерческий фактор | Где |
|---|---|
| Телефон 495, Telegram и MAX подписаны текстом | Шапка, sticky-бар |
| «От», «N в продаже», «Цены на {asOf}», ₽/м² | Карточки, посадочные |
| Калькуляторы ипотеки и рассрочки — в `[data-ad]` | `/kak-kupit/`, ЖК, планировка |
| СЗ и декларация (ч. 7 ст. 28 38-ФЗ), разрешения, эскроу; ИНН и ОГРН — в `prod` | Документы, футер |
| Ход строительства с датами, сданные проекты; гарантии по ст. 7 214-ФЗ («больше — по договору») | ЖК, FAQ, `/o-kompanii/` |
| Офис, часы, запись; акции со сроком; «Не является офертой» | `/kontakty/`, футер |

- **Регион** — «Москва и МО». Карточку в Бизнесе для вымышленной компании не заводим.
- **Вебмастер:** зеркало → sitemap → «GET-параметры» → «Фиды → Недвижимость» → «обход по счётчикам». Мониторинг: «Неканонические» (норма для лотов), «Малоценные», отчёт об Алисе AI (⚠️ название сверить).
- **Алиса:** первый абзац под H2 — цифрами, без ипотеки: «2-комнатные и евро-3 — 74–92 м², от 24,5 млн ₽, ввод — IV кв. 2027 по декларации».
- **IndexNow** (`open`, `prod`): POST на `yandex.com/indexnow` ([справка][indexnow]), ≤ 10 000 URL, ключ в `public/{key}.txt` ([indexnow.org][inow]). В diff — цена ± ≥ 1%, статус, «N в продаже», текст, новые и удалённые URL; не чаще раза в сутки на URL.

## 8. Google

| Тема | Решение |
|---|---|
| CWV | p75: LCP ≤ 2,5 с, INP ≤ 200 мс, CLS ≤ 0,1; цели 1,8 с, 100 мс, 0,02. Lab mobile: LCP ≤ 1,2 с, TBT ≤ 50 мс |
| E-E-A-T | Демо: автор — роль, `author` → `Organization`. Прод: эксперты с датой проверки |
| Search Console | Норма для лотов — «Вариант страницы с тегом canonical» (EN: Alternate page with proper canonical tag). Тревога — «Страница является копией. Канонические версии страницы, выбранные Google и пользователем, не совпадают» ([справка][gsc]) |
| Лоты и canonical | Шахматка и планировки ссылаются на лоты — сигнал против canonical. Тревожный статус у > 10% лотов или > 10% лотов в поиске Яндекса → bot-meta `noindex, follow` без canonical (как у 09). LH — 100 |
| Discover | `max-image-preview:large`; `og:image` новостей в `prod` — фото, не `/og/**` под noindex |

## 9. Техническое SEO

| Тема | Решение |
|---|---|
| Sitemap | Index → `-pages`, `-zhk`, `-planirovki`, `-podborki`, `-media`; только canonical 200, без лотов. `lastmod` — хеш цен, статусов, текстов, медиа, без `asOf`. `<image:image>` — JPEG (AVIF Яндекс не индексирует) |
| Canonical | Self, абсолютный, https, слэш; у лота — итоговая цель. `[canonical-target]`: цель — 200, self-canonical, не источник redirect |
| 404 и 301 | Настоящий 404 без canonical и `og:url` (урок «Сажени»). 301 одним шагом; `curl -I` по 6 вариантам. Firebase: `trailingSlash: true`, `cleanUrls: false` |
| Заголовки | `X-Robots-Tag: noindex` — по `ROUTES` (`asset`, в `closed` — и `open`). LH смотрит только документ |
| Фавикон | `/favicon.svg` (Яндекс рекомендует SVG), PNG 120×120 (Яндекс) и 96×96 (Google, кратно 48), ICO 32. Не под noindex, смоук — 200 ([Яндекс][fav], [Google][gfav]) |

## 10. Контент-план: ноябрь 2026 — апрель 2027

**Каждый месяц:**
- **ход строительства** — один URL `hod-stroitelstva/{yyyy-mm}/` с порогом §3.4 и облётом 30–60 с (демо — Higgsfield с плашкой ИИ, прод — дрон). `VideoObject` с транскриптом, постер — LCP, видео по клику. Ниже порога — блок на `hod-stroitelstva/`. Новость — анонс со ссылкой;
- 1–2 новости, 2–3 гайда по 1200–2500 слов.

**Даты:** 14.11 — «Старт продаж» «Высокого луга» и акция до 15.12.2026 (15.01.2027 — 301); 18.12 — ЦБ: `mortgage.json`, гайды № 1 и 6.

| Месяц | Гайды → посадочная |
|---|---|
| Ноябрь | 1. Семейная ипотека с 1 октября 2026 года: что изменилось → `semeynaya-ipoteka/`, `pod-semeynuyu-ipoteku/`. 2. Эскроу. 3. Терраса зимой → `s-terrasoy/` |
| Декабрь | 4. **Классы жилья: комфорт, бизнес, премиум, элитный** — первым → `/zhk/`. 5. Предчистовая, чистовая, дизайнерская → `s-otdelkoy/`. 6. Ставка ЦБ и ипотека |
| Январь | 7. Вычет 2027. 8. Рассрочка или ипотека за 30 млн. 9. Новорижское, Рублёво-Успенское, Киевское, Дмитровское → `zapad/` |
| Февраль | 10. Trade-in. 11. Пентхаус → `penthausy/`. 12. Приёмка и проверка застройщика |
| Март–апрель | 13. Евро-2 → `2-komnatnye/`. 14. ДДУ. 15. Таунхаус или квартира с садом → `/taunhausy/`. 16. Малоэтажные, у воды, у леса → `/novostroyki/*` |

**История цен:** «₽/м² по корпусам за 6 месяцев» из `priceHistory` (01, 02), SVG + таблица, без прогнозов — под «цены жк X динамика».

**В демо:** гайды № 1–4, 11, 13 и 6–8 новостей; `[facts]` — у числа есть источник; `mortgage.json` старше 30 дней — предупреждение.

## 11. Гейты

**Основа** — `seo-assert`, `uniqueness`, `link-graph`, `lint-content` «Сажени» по dist, exit 1. Правила `[canonical] [sitemap] [robots] [h1] [query] [h1-title] [h2] [faq] [price] [alt] [lastmod] [nbsp] [og] [repeat] [src] [media-dup] [imgloc] [org]` остаются. Новые:

| Код | Проверка |
|---|---|
| `[desc-all]` `[len]` `[intent-kw]` | Description 120–160, title ≤ 60 с ключом интента |
| `[route-contract]` | URL dist матчится на `ROUTES`, meta, sitemap, canonical — по строке; URL соседей — в тесте |
| `[clean-param-sync]` `[param-href]` | §3.2 |
| `[url-lock]` `[redirect-chain]` `[canonical-target]` | §3.6, §9 |
| `[facet-min]` `[hod-min]` | Пороги §3.3 и §3.4 |
| `[price-sync]` `[count-sync]` | «От X» = min свободных = `lowPrice` = YML = YRL, дата = `asOf`; «N в продаже» = `offerCount` |
| `[year]` `[morph]` | Год сборки — только «в {год} году»; нет `{`, `undefined`, `NaN`, латиницы в H1, «г. о.» |
| `[legal-zhk]` `[nap]` | ДДУ: СЗ + декларация, ДКП: СЗ + ввод; ИНН и ОГРН — в `prod`. Набор полей NAP — по режиму |
| `[mode]` | Матрица §3.7 (вместо `[bot-meta]`) |
| `[ad-meta]` | Регулярка 08 §2.4 и `\d\s?%` в title, description, `og:*`, JSON-LD, `llms.txt`, фидах; в HTML вне `[data-ad]` — `lint-ads` 08 |
| `[calc-subsidy]` | `prog=family` и `term > subsidyYears` → два платежа и формула после льготы |
| `[jsonld-id]` `[schema-req]` | §5; поля `ApartmentComplex`, `FloorPlan`, `NewsArticle`, `VideoObject` |
| `[404]` `[favicon]` `[asset-noindex]` `[link-text]` | §9, §3.5 |

- **uniqueness** — по §3.4, без лотов; **link-graph** — `[orphan]`, `[depth ≤ 3]`, `[money-links]` ≥ 2.
- **`feeds-assert --profile=realty|direct|cian|avito|domclick`:** валидный XML и лимиты; теги и словари профиля; план первым; `hand-over` при прошедшем сроке; офферов = свободных лотов; url и картинки есть в dist; в демо — без координат.
- **«Одна правда»:** страница = JSON-LD = YML = YRL = `llms.txt` по цене, количеству, `asOf`, `rooms`, `building-state`.

## 12. Решения для SPEC

1. **Приоритет — Яндекс.** Один домен, ЖК — в `/zhk/{zhk}/`.
2. **Контракт URL — §3.0, владелец — SEO.** Соседи вносят правки §3.1.
3. **Лот — 200 навсегда,** canonical на итоговую цель (§3.6).
4. **Планировки — в MVP,** слаг `3k-112m` / `2e-46m` / `studiya-28m`, коллизия `-2`.
5. **Комбинации §3.3:** единые пороги, гистерезис 60 дней, без троек и городов.
6. **Query — 27 ключей 03, Clean-param §3.2,** ссылок с `?` нет.
7. **`INDEXING_MODE`, по умолчанию `closed`** — решает Антон. LH 100 во всех режимах.
8. **Title ≤ 60** по §4.
9. **Ипотечные условия — только в `[data-ad=mortgage]`.** `mortgage.json`: `subsidyYears: 15`, `maxTermYears: null`, `postSubsidy`, `childAgeMax: 7`, `rate6Condition`, `limits`, `rates`, `source`, `asOf`.
10. **Schema §5,** каталог — `ItemList` без `Offer`. **Фиды §6:** YML первым, YRL `realty` и `direct`; в демо не шлём.
11. **Единый источник** — `src/data/catalog/*.json`, цены на `asOf`, вне хеша `lastmod`.
12. **До фриза SPEC — Wordstat и съём ТОП-10:** спрос < 200/мес — посадочной нет.

## 13. Риски и вопросы

1. **Режим демо** — за Антоном; в `closed` проверить `is-crawlable` = 1.
2. **Частоты и ТОП-10 — оценки** (ошибка до 2–3×); ТТ ЦИАН, Авито, Домклика не сверены.
3. **Canonical — подсказка;** порог перехода лотов на noindex — §8.
4. **Ипотека:** у РБК «срок до 15 лет», у ДОМ.РФ — «срок не ограничен, льгота 15 лет». Берём ДОМ.РФ (оператор), сверить с банком. «Одна на семью» не подтверждена.
5. **К 08:** «элитный» в гайде, «малоэтажный», вариант 2 §7.

## Источники

Ссылки — в тексте; «Сажень» — `reviews/round-{1,2}-seo.md`.

[sostav]: https://www.sostav.ru/blogs/290985/98552
[retail]: https://www.retail.ru/news/ashmanov-i-partnery-za-polgoda-dolya-saytov-ne-iz-topa-10-v-otvetakh-alisy-upala-10-iyunya-2026-278744/
[yadd]: https://yandex.ru/support/webmaster/adding-site/indexing-prohibition.html
[oai]: https://developers.openai.com/api/docs/bots
[anth]: https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler
[pplx]: https://docs.perplexity.ai/guides/bots
[ccbot]: https://commoncrawl.org/ccbot
[gext]: https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers
[apple]: https://support.apple.com/en-us/119829
[yml]: https://yandex.ru/support/webmaster/search-appearance/realty.html
[yrt]: https://yandex.ru/support/realty/requirements/requirements-sale-new.html
[yrl]: https://yandex.com/support/direct/ru/realty-ads/feeds-requirements
[faq]: https://developers.google.com/search/docs/appearance/structured-data/faqpage
[crumbs]: https://developers.google.com/search/blog/2025/01/simplifying-breadcrumbs
[event]: https://developers.google.com/search/docs/appearance/structured-data/event
[art]: https://developers.google.com/search/docs/appearance/structured-data/article
[spam]: https://gsqi.com/marketing-blog/august-2026-google-spam-update-case-studies/
[turbo]: https://habr.com/ru/articles/880612
[168]: https://101-app.com/blog/zakon-168-fz-zapret-inostrannyh-slov
[214]: https://www.consultant.ru/document/cons_doc_LAW_51038/aeb9f2327f835ecc02fb71b9a0312ead0b844204/
[domrf]: https://xn--h1alcedd.xn--d1aqf.xn--p1ai/news/chto-izmenitsya-v-semeynoy-ipoteke-s-1-oktyabrya-2026-goda/
[rbc]: https://realty.rbc.ru/amp/news/6abe432fcc1bda1e6671c305
[cbr]: https://www.cbr.ru/hd_base/KeyRate/
[cb]: https://bankiros.ru/news/klyuchevuyu-stavku-sohranili-na-urovne-14-23-oktyabrya-chego-dalshe-zhdat-ot-cb-22788
[cp]: https://yandex.ru/support/webmaster/robot-workings/clean-param.html
[getp]: https://yandex.ru/support/webmaster/ru/indexing-options/get-parameters
[gsc]: https://support.google.com/webmasters/answer/7440203?hl=ru
[fav]: https://yandex.ru/support/webmaster/search-results/favicon.html
[gfav]: https://developers.google.com/search/docs/appearance/favicon-in-search
[tsv]: https://yandex.ru/realty/newbuilding_docs/newbuildings.tsv
[cian]: https://www.cian.ru/xml_import/doc/
[sostavmod]: https://www.sostav.ru/blogs/262075/52294
[indexnow]: https://yandex.ru/support/webmaster/indexing-options/index-now.html
[inow]: https://www.indexnow.org/documentation

## Журнал ревью (раунд 1)

`research-06-seo-r1.md`, 7/10: принято 28 замечаний, частично — 2. В r2 пересмотрены две позиции r1: таунхаус в YRL (профиль `realty`) и поштучные 301 лотов.

## Журнал ревью (раунд 2)

`research-06-seo-r2.md`, 7,5/10. Полностью принято 14 пунктов, с изменениями — 4 (◐). Одна часть P2-16 отклонена с аргументом.

| # | Пр. | Итог | Что сделано |
|---|---|---|---|
| 1 | P0 | ◐ | §3.0 — код `ROUTES`, `QUERY_KEYS`, `AD_KEYS`; §3.1 — 20 расхождений (14 из ревью + 6 новых); Clean-param 182 и 165 знаков; `[route-contract]` на 45 URL. **Изменение:** слаг `3k-112m` (как у 03 и 02) |
| 2 | P1 | ✅ | Профили `realty` и `direct` по ТТ, образец, `profiles.ts`, `--profile` |
| 3 | P1 | ✅ | Группа 13 агентов, без `llms.txt`, `[mode]` |
| 4 | P1 | ✅ | «08 согласен» и «решение 35» убраны; режимы A/B, рекомендую A; вариант 2 у 08 — на вычёркивание |
| 5 | P1 | ✅ | Матрица §3.7, YRL — `address`, `[nap]` и `[legal-zhk]` по режиму |
| 6 | P1 | ◐ | Платежи и ставки — в `[data-ad]`, `[ad-meta]` с exit 1. **Изменение:** H1 гайда без «срок 15 лет» — 08 TL;DR 6 относит срок кредита к тем же условиям |
| 7 | P1 | ✅ | Лот — 200 навсегда, canonical на итоговую цель, маски; `[canonical-target]`, `[redirect-chain]` |
| 8 | P1 | ✅ | ≤ 60, порядок, `place.title`, цепочка, `[intent-kw]`; длины — скриптом по 5 ЖК |
| 9 | P1 | ✅ | `/files/**`, пути из `ROUTES`, в `closed` — картинки; «930 PDF» убрано |
| 10–11 | P2 | ✅ | Один URL месяца, `[hod-min]`; лимита 110 нет, image в 3 пропорциях, `og:image` — фото |
| 12 | P2 | ◐ | Факты исправлены. Статус GSC — по русской справке: «Вариант страницы с тегом canonical» |
| 13–15 | P2 | ✅ | `[jsonld-id]`, `[404]`, фавикон; порог 10% (noindex без canonical, как у 09); интент, 4 кластера |
| 16 | P2 | ◐ | Порог 10 лотов и «Мой взнос» приняты. **Отклонён** гейт «`term > 15` → ошибка»: по ДОМ.РФ срок не ограничен, льгота — 15 лет. Вместо него — `[calc-subsidy]` |
| 17–18 | P2 | ✅ | Слаг `-2`, IndexNow, «товарный фид не нужен», +5 меток, `datePosted`; 5 смелых идей |

**Сверх ревью:** по ДОМ.РФ (25.09.2026) «максимальный срок… не ограничен», субсидирование — ≤ 15 лет. «Срок ≤ 15 лет» ред. 2 (по РБК) исправлен: `maxTermYears` заменён на `subsidyYears` + `postSubsidy`. 08 и 02 были правы, вопрос 03 закрыт. Платёж на 30 лет (123/132 тыс.) убран как неверный.
