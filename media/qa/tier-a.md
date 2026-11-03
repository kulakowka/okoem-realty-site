# QA tier A — приёмка арт-директора

> 03.11.2026 · зона media · 90 §90.14 + впечатление. Источник — `manifest-*.json` и `media/raw/*.png`. Каждый кадр просмотрен в превью 1200 px, спорные места — кроп 100 %.
> Контактные листы (вне git): `media/raw/qa/contact-{vl,tz,oy,sl,sg}.jpg`, сводные — `contact-EXT-all.jpg`, `contact-INT-all.jpg`, `contact-AER-YARD-all.jpg`. Инструмент — `media/tools/contact.cjs` (sharp, 0 кр.).
> Факт по манифестам: 441,11 − 304,36 = **136,75 кр.** Переделка ниже стоит **10 кр. в лимите ретраев + 4 кр. сверх него** (+ 2 кр., если для `sl-YARD` взять inpaint). После неё факт ≈ 147–153: это у порога «факт ≥ 150 до конца A → B не начинаем, доклад» (§90.12).

## Итог

| | Кадров |
|---|---|
| ok | 39 (среди них 5 бордов, 2 рамы) |
| regenerate | 7 (2 из них — кадров нет совсем: tier A не закрыт) |
| retouch | 2 |
| grade | 1 (`vl-AER`; если делаем regenerate, грейд не нужен) |
| blocked | `V1` — тариф, решает Антон |
| n/a | `vl-SCENE` — не публикуется |

**Сводное впечатление.** Грейд единый: утро, контровая дымка, тёплый нейтральный тон. Дома у ЖК разные, и внутри каждого ЖК это один и тот же дом. Сильнее всего смотрятся `vl-EXT`, `tz-EXT`, `tz-AER`, `vl-YARD`, `vl-LOBBY`, `vl-INT1`, `sl-YARD`, `sl-POOL`, `sg-YARD`, `vl-VIEW-valley-*`. Выпадают три вещи.
1. **Аэро флагмана.** `vl-AER` — единственный аэро из пяти без горизонта, без реки и без неба. 40 % кадра — пустой откос, сад нарезан как питомник. Свой бриф кадр тоже не выполнил: в промпте был спуск к Москве-реке и излучина справа внизу.
2. **Hero «Старых лип».** `sl-EXT` — два дома на голом газоне, «как на поле для гольфа». Липового парка (главное УТП) нет, хотя на `sl-AER` и `sl-YARD` он есть. QA 6 (зоны) не пройден.
3. **Серии видов.** `tz-VIEW-water-mid` — другое место: нет островов и пирса, хотя они есть и у high, и у low. `oy-VIEW-ravine-mid` почти повторяет high. `oy-VIEW-ravine-low` и `sg-VIEW-forest-low` нет вовсе, а без них `--check` красный.

Есть сквозное замечание по интерьерам: во всех пяти INT1 стоит один и тот же льняной диван. Чинить стоит только `tz-INT1`: это почти копия `vl-INT1` (та же ёлка, стулья, стол, ваза), и паркет-ёлка не совпадает с продаваемой отделкой «light oak engineered floor» (§90.2 п. 8).

## Таблица

| id | Вердикт | Причина | Исправление |
|---|---|---|---|
| vl-BOARD | ok | 4 патча, без текста | — |
| vl-EXT | ok | Якорь. 4 эт. + ДнК, швы вставки этажа на 100 % не видны. Зоны, вертикали и свет в норме | Мелочь: диагональная промоина на откосе (≈ x 1100–1240, y 960–1030). Оставить, это природная деталь |
| vl-AER | **regenerate** (иначе grade) | Нет горизонта, реки и неба: ≈ 40 % низа — однотонный откос. Сад — регулярная сетка «питомника». Трава лаймовая, насыщеннее луга `vl-EXT`. ТХ режутся верхним краем. В брифе были река и излучина, но с `CAM_AER` (над водой, −45°, 320°) реки в кадре быть не может геометрически. Ретраи 2/2 — нужен выход за лимит | NB Pro, refs [`vl-EXT`, текущий `vl-AER` как схема генплана]: дрон 130 м над **дальним** берегом, ≈ 350 м от домов, наклон −25…−30°, азимут 330°. Нижняя треть — река в утреннем тумане; дальше зелёный склон, 5 домов на бровке (4 эт. + ДнК; у Д1 два), за ними старый яблоневый сад с неровными кронами и скошенными тропинками («not a nursery grid»), ряды ТХ 3 эт., лес; верх 8–12 % — дымка и небо. Трава оливково-золотая, роса — как у `vl-EXT`. Без грейда — минимум `grade`: зелень −15 % насыщенности, тон к оливковому лугу `vl-EXT` |
| vl-YARD | ok | Сильный кадр. 3 фигуры со спины < 5 % | — |
| vl-LOBBY | ok | Премиально, свет логичен | — |
| vl-INT1 | ok | Якорь интерьеров. Ножки стульев на 100 % местами путаются, на 1440w этого не видно | — |
| vl-VIEW-valley-low | ok | Кроны для −7 м крупноваты, но как иллюстрация полосы работает | — |
| vl-VIEW-valley-high | ok | Эталон серии | — |
| vl-VIEW-valley-roof | ok | ≈ high (+3,6 м) — это честно | — |
| V1 | blocked | `kling3_0 pro`: «Requires plus plan» | Решает Антон (§90.11 п. 7): Plus / std / `minimax_h3` / без видео |
| tz-BOARD | ok | — | — |
| tz-EXT | ok | Этажность 9/8/9 + задний ряд сходится с паспортом, туман и отражения хороши | Замечание: каменная наброска с подпорной стенкой читается как дамба, а не как променад «900 м». На производные не тянем |
| tz-AER | ok | Тот же квартал и пирс, что в EXT | — |
| tz-YARD | ok | Камера ≈ 8–10 м, вертикали ровные | — |
| tz-LOBBY | ok | Кресла и стойка на 100 % чистые | — |
| tz-INT1 | **regenerate** (правка от себя) | Почти копия `vl-INT1`: шеврон-паркет, тот же диван, стулья, стол и ваза. Паркет-ёлка ≠ продаваемая чистовая tz («light oak engineered floor», §90.2 п. 8). Кадр — обложка Н6 и `OfferCard` акции террас | NB Pro edit `tz-INT1` (не от `vl-INT1`): «Same photograph, same camera, windows, terrace, kitchen and light. Replace the chevron parquet with a straight-plank light oak engineered floor, planks running towards the windows. Replace the sofa with a lower light-grey fabric sofa on slim legs, and the dining chairs with four simple light-oak chairs with grey upholstered seats; remove the vase. Change nothing else.» + `NEG_EDIT` |
| tz-VIEW-water-high | ok | Горизонт 0,32. Пирс — маленький Т-образный, не марина из EXT. Допустимо | — |
| tz-VIEW-water-mid | **regenerate** (ретрай 2/2) | Другое место: нет ближнего острова и Т-пирса, хотя они есть у high и у low. На лоте среднему этажу показан чужой пейзаж | Правка от high: «Same place as the reference: keep the near island, the T-shaped timber pier and the far shore exactly where they are. Only the camera is 10 m lower (15.4 m): the shoreline pines and birches now rise to about 45 % of the frame height and hide the pier except its far end; the far islands and hills sink behind the near island; the reservoir surface is a narrower band. Level horizon at one third from the top.» |
| tz-VIEW-water-low | ok | Та же сцена, что high (остров, пирс) | Риск бюджета 1440w 167 КБ — проверит `budget.mjs` после композита |
| tz-BUILD-4 | ok | Стадии = data: К1–К3 фасады, К4–К6 каркасы; 2 крана | — |
| oy-BOARD | ok | — | — |
| oy-EXT | ok | Паспорт сходится с картой корпусов. Свет — контровой спереди-слева (отклонение от §90.3, как у всех EXT). Сильная вуаль слева; К5 срезан правым краем | Не трогаем: якорь, ретраи исчерпаны, на производные завязано |
| oy-AER | ok | Карта корпусов = EXT, детсад на месте | — |
| oy-YARD | **retouch** (0 кр.) | Второе баскетбольное кольцо стоит посреди площадки, в её дальней трети (≈ x 1225–1300, y 1085–1215, 0,2 %) | `clone-patch` покрытием площадки симметрично относительно оси, линии разметки продолжить; кольцо на дальнем торце оставить |
| oy-LOBBY | ok | Ящики без номеров | — |
| oy-INT1 | ok | Честная чистовая бизнес-класса | — |
| oy-VIEW-ravine-high | ok | — | — |
| oy-VIEW-ravine-mid | **regenerate** (ретрай 1) | Дубль high (overlay 3 px): камера не опустилась, видны поля за 3 км вместо склона на 1,5 км | Правка от high: «The camera is 10 m lower (14.8 m): the alder crowns on the near ravine edge rise to about 45 % of the frame height and hide the far fields; above them only the forested opposite slope about 1.5 km away, its top at one third from the top of the frame; the stream glints through a gap in the crowns at the lower centre. Same palette and backlight.» |
| oy-VIEW-ravine-low | **regenerate** (кадра нет) | Tier A не сгенерирован, `--check` красный | Правка от high: «Eye height 4.9 m (2nd floor), 35mm, camera pitched 5.5° DOWN, never up. Alder trunks and undergrowth on the ravine edge about 60 m away fill the frame; the trunks rise through the top third, between them the slope dropping away and hazy light. The true horizon is hidden but lies one third from the top. Same palette and front-left backlight as the reference; nothing of the building, window or railing.» |
| oy-BUILD-4 | ok | Стадии `roof` / `frame` = data, 2 крана | Замечание: каркас отступающего этажа читается почти как скатная кровля. Терпимо |
| sl-BOARD | ok | — | — (если `sl-EXT` переделываем — пересобрать, 0 кр.) |
| sl-EXT | **regenerate** (сверх лимита 2/2) | Голый газон без парка, аллеи и дорожек. УТП «Липовый парк 6 га» не читается, хотя на AER и YARD парк есть. QA 6 не пройден: верх 22 % L\* p5 63, нижний левый RMS 15,9, кровля К1 на 7 % от верха. Кадр — hero, OG, B09 «Фото готового ЖК», обложка Г4 | NB Pro, refs [`vl-EXT` — стиль, `sl-AER` — те же дома и партер]: «Eye-level, 1.6 m, 24mm tilt-shift, standing on the main gravel alley of the formal parterre in reference 2, about 70 m from the 6-storey building. A double row of old pleached lime trees runs along the right edge from the foreground towards its entrance; their crowns stay below the top quarter. Lower left: mown lawn parterre with low clipped box hedges in even soft shadow. The 6-storey building (rusticated base + 4 floors + setback attic) on the right, its roof line 26–30 % from the top; the 5-storey building (base + 3 + attic) behind it on the left; pavilion out of frame. Horizon at 0.60, the top 22 % is clean bright sky.» Этажность — «exactly», как в `sg`/`sl` r2. Потом — `sl-BOARD`, сверка с AER/YARD, OG |
| sl-AER | ok | Флигель, партер, аллеи. На торце К1 рядов окон больше, чем на фасаде, но на аэро не видно | — |
| sl-YARD | **retouch** | Лучший кадр `sl`. Но на торце К1 ≈ 7 рядов окон против цоколя + 4 на главном фасаде: этажи не совпадают, на превью 1200 это заметно. Кадр — B09 и cover | Перестроить торец (≈ x 1750–1975, y 380–1140, ≈ 4 %): одно окно с французским балконом на этаж, по поясам главного фасада (y 342–474, 517–649, 692–817, 861–992; цоколь 1036–1142). Локально по образцу `storey-insert-persp` (0 кр.) или NB 2.1 inpaint по маске (2 кр.): «Rebuild the narrow end facade: one tall window with a black French balcony per floor, aligned with the floor bands of the main facade; smooth warm-white plaster; keep everything else unchanged» |
| sl-POOL | ok | Перспектива бассейна сходится в одну точку с полом и стеной | — |
| sl-INT1 | ok | Торшер стоит перед диваном неудачно — мелочь | — |
| sl-VIEW-park-high | ok | — | — |
| sl-VIEW-park-low | ok (замечание) | Точка ≈ 1,6 м на оси аллеи, а не окно 2-го этажа (5,3 м); мастер 1920; бюджет 1440w под вопросом | Если останется пул после A: правка от high, «eye height 5.3 m from a second-floor window above the gravel forecourt, looking into the lower crowns and trunks of the lime alley» |
| sg-BOARD | ok | — | — |
| sg-EXT | ok | Паспорт 4/5/4, терренкур, бор. Слабее vl/tz/oy: плоский свет, высокий ключ (молочное небо) | Не трогаем — для бизнес+ приемлемо |
| sg-AER | ok | Отражён по горизонтали — не страшно | — |
| sg-YARD | ok | Сильный кадр, обложка Н2 | — |
| sg-TH | ok | 6 объёмов | — |
| sg-INT1 | ok | — | — |
| sg-VIEW-forest-high | ok (замечание) | Точка выше 12 м (взгляд поверх крон); верх — синтез неба | — |
| sg-VIEW-forest-low | **regenerate** (ретрай 1) | Кадра нет: кандидат отклонён (камера у земли смотрит вверх, горизонт 0,78) | Правка от финального high (`aa27c369`): промпт `retry_prompt_suggestion` из `manifest-sg.json` (pitch 5.5° DOWN, never up; горизонт на 1/3 = линия дальнего леса как у high; стволы за 40 м; пол мох-черника; тропа к горизонту) |
| G-FRAME-premium | ok | Поля §90.9 в норме, ключ ровный | — |
| G-FRAME-business | ok | То же | — |
| G-OFFICE | ok | Δb\* 4,24 — терпимо | — |

## Список на переделку (по приоритету)

1. `oy-VIEW-ravine-low` — regenerate, 2 кр. (гейт).
2. `sg-VIEW-forest-low` — regenerate, 2 кр. (гейт).
3. `sl-EXT` — regenerate, 2 кр. + ретушь, **сверх лимита ретраев**.
4. `tz-VIEW-water-mid` — regenerate, 2 кр. (последний ретрай).
5. `oy-VIEW-ravine-mid` — regenerate, 2 кр.
6. `tz-INT1` — regenerate (правка), 2 кр.
7. `vl-AER` — regenerate, 2 кр., **сверх лимита**. Если исключения нет — grade 0 кр.
8. `oy-YARD` — retouch, 0 кр.
9. `sl-YARD` — retouch, 0–2 кр.

Пункты 3 и 7 требуют решения о выходе за «≤ 2 ретрая» (§90.12): у tier A нет фолбэка, бюджет при этом в пределах 290.
