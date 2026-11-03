# 90 · Медиа и шот-лист Higgsfield

> **Модуль спецификации «Окоём». Версия 1.0, 01.11.2026.** Исполнитель — зона **media** (SPEC §7.2, порт 4409). Детализирует ядро: §0 (строка 90-media), D38, D39, D47, D48, D49, §3.15–3.16, §6.1 (видео), §6.5, §6.8, §7.3 п. 7, §8.4. «Почему» — 05 §4–10, 04 §3.1, §9, §14, 01 §4, §5.6.
> **Вход:** `projects.yaml` (заморожен в фазе 0). **Выход:** `docs/spec/media-shotlist.json` (план, 106 позиций; генератор — `docs/spec/media-shotlist.gen.py`), `media/manifest.json` (факт), `site/src/data/media-manifest.json` (контракт сайта), файлы `site/src/assets/media/**`, `public/video/**`, `public/og/**`.
> **Деньги:** баланс Higgsfield 01.11.2026 — **441,11 кр.** (Starter, `balance`). План — **217,75 кр.**, пул ретраев и ретуши — **72,25**, потолок факта — **290** (SPEC §6.8), остаток на решения Антона — **≥ 151**.
> **Вопросы к ядру** — §90.18 (10 пунктов). До ответа работаем по ядру.

---

## 90.0 Границы

Здесь — кадры и видео от паспорта до манифеста. У соседей: **20-pages** — блоки (мы отдаём id, поле `use`); **30-design** — кадрирование, OG, иконки, плашки; **40-motion** — hero-видео, M2, M21, M22, M27; **60-tech** — `<Img>`, `astro:assets`, CI; **70-legal** — тексты плашек ИИ; **10-data** — `view`, `ConstructionUpdate`; **50-seo** — `sitemap-media.xml`, `ImageObject`.

---

## 90.1 Объём и приоритеты

**Две шкалы.** `priority` шот-листа — производственный приоритет **внутри этой итерации**: **P1** = MVP-гейт медиа, `mvp: true` (SPEC §6.8, D49); **P2** = делаем после P1, сайт без них работает по фолбэкам §90.15.6; **P3** = только если в пуле осталось ≥ цены P3 + 10. P1/P2 ядра (следующие итерации) в JSON не входят — §90.16.

| | P1 (MVP) | P2 | P3 | Итого |
|---|---|---|---|---|
| Кадров (без бордов, сцены, видео, маски) | 43 | 48 | 6 | 97 |
| Плит «вид из окна» | 13 | 26 | — | 39 |
| Видео | V1 + маска | — | deflicker (условно) | 1 ролик |
| **Кредиты** | **103,25** | **99,75** | **14,75** | **217,75** |

| ЖК | P1 / P2 / P3, кр. | Кадров P1 | Галерея T13 из P1 |
|---|---|---|---|
| `vl` | 33,25 (с V1 и маской) / 25,75 / 4,75 | 8 | 8 |
| `tz` | 18 / 28 / 2 | 9 | 8 |
| `oy` | 18 / 24 / 2 | 9 | 8 |
| `sl` | 14 / 8 / 2 | 7 | 7 |
| `sg` | 14 / 6 / 2 | 7 | 7 |
| `G-*` | 6 / 8 / 2 | 3 | — |

**P1 закрывает:** все hero, `ZhkCard`, мега-меню, 5 OG ЖК, «Двор и холл», «Отделка» (один вариант), галерею ≥ 7 кадров у каждого ЖК (T13 требует ≥ 6), «Вид» главной стороны (13 полос), «Горизонт», последний месяц стройки ТЗ и ОЯ, офис, V1.

---

## 90.2 Арт-дирекшн

Концепция **A «Окоём: горизонт у леса»** (D41; почему — 04 §3).

1. **Один съёмочный день:** 25 августа, 07:00 МСК, солнце 89° / 12° (NOAA, 05 §6.2), ясно, дымка, роса, туман над водой — для всех кадров, кроме `vl-DUSK` 20:15 (297° / −5°) и `vl-SUNSET` 19:15 (284° / 3°). Зимы нет.
2. **Камера «одного фотографа»:** полный кадр; 24 мм tilt-shift — экстерьер, интерьер; 35 мм — аэро, виды; 50 мм — детали, руки. Вертикали вертикальны. Глаз 1,6 м или дрон 15 м (`tz`, `oy`); аэро — 130 м, 45° вниз; интерьер — 1,2 м.
3. **Композиция hero** (04 §9): дома в правых 60 %; нижний левый сектор 45 × 50 % спокоен (на десктопе там плита текста); верхние 22 % — ровное светлое небо, L\* p5 ≥ 70. Горизонт — на нижней трети, `horizonY` — в манифест. `vl-EXT` — первый и последний кадр неподвижного видео.
4. **Грейд:** ≈ 5200 K, насыщенность −10 %, приподнятые тени, мягкая S-кривая, зерно. Источник грейда — только `STYLE_*`; цель цвета сайта — финальный `vl-EXT`.
5. **Материалы и мотив** (под-темы 04 §3.1):

| ЖК | Фасад | Рамы | Мотив | `--zhk-tint` |
|---|---|---|---|---|
| `vl` | известняк `#D9D0C1` + дубовые ламели `#8B6B4A` | бронза `#5A4636` | берег 38 м, луг, сад, долина до 12 км | `straw-100` |
| `tz` | песочный кирпич `#C9B28E` | графит `#3A3D3F` | вода, набережная, пирс | `sky-100` |
| `oy` | кирпич `#D8C3A5` / `#6E4E3A` | графит | лесной овраг, ольха, ручей | `moss-100` |
| `sl` | штукатурка `#EDE6DA`, неоклассика | бронзовый тон | липовая аллея, флигель | `cedar-100` |
| `sg` | клинкер `#A5583A` | тёмная бронза `#4A3B30` | сосновый бор, терренкур | `pine-50` |

6. **Люди:** лиц нет; во дворах и на пирсе — до 3 далёких фигур со спины < 5 % высоты; руки — только `G-MAKET`, `G-KEYS` (D56).
7. **Запрещено:** текст, цифры, логотипы, вывески, номера; машины на территории; реальные ориентиры; «рендерный» вид; заваленные вертикали; этажность не по паспорту.
8. **Честность** (05 §8, 08 §7): интерьер с мебелью — подпись «Мебель и декор не входят в стоимость»; показываем ту отделку, что продаётся в ЖК (предчистовая, чистовая, дизайн, без отделки); стройка — «ИИ-изображение, не реальная съёмка»; на проде стройка и «реальность» — только фото (SPEC §8.4).

---

## 90.3 Паспорта ЖК, солнце, стороны

`scripts/media/passport.mjs` собирает `media/passports/{zhk}.yaml` из `projects.yaml` (корпуса, этажность, ДнК, ТХ, потолки, отделка) и ручного `media/passports/base.yaml` (таблица ниже). **`passport.mjs --lint`** сверяет с паспортом и данными числа в промптах JSON (этажи, дома, павильоны, ряды ТХ, % стройки) и гейт файла §90.8.1; расхождение — `exit 1` до любой генерации.

| ЖК | Состав в кадре (ядро §2.2) | `floorH`, м | Фасад → | EXT: азимут, высота, дистанция | Стороны → азимут (первая — главная) | Полосы D48 → этаж |
|---|---|---|---|---|---|---|
| `vl` | 5 домов × 4 эт.; ДнК: Д1 — 2, Д2–Д5 — по 1; 5 рядов ТХ: 4, 4, 4, 5, 5; берег 38 м | 3,6 | 150° | 320°, 1,6 м, 45 м | `valley` 150 · `meadow` 60 · `yard` 330 | `low` 2 · `high` 4 · `roof` |
| `tz` | передний ряд 9 / 8 / 9 (К1–К3), задний 9 / 8 / 7 (К4–К6); набережная, пирс | 3,45 | 120° | 330°, дрон 15 м, 220 м | `water` 120 · `forest` 210 · `yard` 300 · `street` 30 | `low` 2 · `mid` 5 · `high` 8 |
| `oy` | передний 9 / 7 / 6 (К1–К3), задний 9 / 8 / 6 (в EXT виден К4); детсад 2 эт.; овраг | 3,3 | 160° | 340°, дрон 15 м, 180 м | `ravine` 160 · `park` 250 · `yard` 340 · `street` 70 | `low` 2 · `mid` 5 · `high` 8 |
| `sl` | К1 6 эт., К2 5 эт.; флигель с бассейном; парк | 3,7 | 135° | 315°, 1,6 м, 60 м | `park` 135 · `yard` 315 | `low` 2 · `high` 5 |
| `sg` | в EXT — 3 дома из 14 (4, 4, 5 эт.); ряд ТХ по 6; бор | 3,45 | 110° | 320°, 1,6 м, 40 м | `forest` 110 · `yard` 290 | `low` 2 · `high` 4 |

- **Высота глаза** `h = (этаж − 1) × floorH + 1,6`; у `vl` `valley` — плюс 38 м берега (01 §4): `high` = 50,4 м.
- **Ключи** сторон и полос = `view.side` / `view.band` 10-data (§90.18 п. 8).
- **Свет по камере:** `rel = ((89 − camAz + 540) mod 360) − 180`; минус — слева, |rel| > 90 — за камерой; тени — на 269°. Генератор подставляет фразу: rel ≥ 90 — *behind the camera's right shoulder* (все EXT, AER, стороны `yard` у `vl`/`tz`/`sl`/`sg`, `sg-TH`); ≤ −90 — *behind the camera's left shoulder* (все YARD 240°, `tz` `forest`, `oy` `park`); −90…−15 — *in front of the camera and to the left, outside the frame* (все главные стороны, `vl-ROOF`); +15…+90 — *in front … to the right* (`vl` `meadow`, `street`, `tz-PIER`). Солнце 12° выше верхней кромки кадра вида (наклон −5,5°, поле 35 мм ±16°).
- **`passport_check`** (агент, визуально, при приёмке): число зданий и этажность каждого = паспорт; павильоны `vl`; ряды ТХ; сюжетные ориентиры. Итог — в `media/manifest.json`: `"ok"` или список расхождений → ретушь или ретрай.

---

## 90.4 Модели Higgsfield и вызовы

Цены — `get_cost` 01.11.2026 (05 §5, ревью 05 r2 §1); параметры — `models_explore get` 01.11.2026.

| Задача | `model` | Параметры | Кр. | В плане |
|---|---|---|---|---|
| Мастера, производные, плиты, интерьеры, стройка, правки FIN / RR | `nano_banana_pro` | `resolution: "2k"`, `aspect_ratio` = `ratio`, `medias[]` `role: "image_references"` в порядке `refs` («Reference 1, 2»; ≤ 14) | 2 | 84 позиции, 86 заданий |
| Ракурсы сцены `vl` | `3d_jutsu_angles` через `scene_builder_3d_generate_angles` | `projectId`, `operationId` + `artifactId` рендера, `referenceMediaId` = загруженный финальный `vl-EXT`, `aspectRatio`, `resolution: "2k"`, `requestId` (UUID) | 2,5 | 11 |
| Вечер, закат | `gpt_image_2_5` | `quality: "high"`, `resolution: "2k"`, `aspect_ratio: "16:9"`, `medias` = [`vl-EXT`] | 2,75 | 2 |
| Ретушь по маске | `nano_banana_2_1` | `is_inpaint: true`, кадр (`image_references`) + маска (`mask`), `resolution: "2k"`, фиксированный `seed` | 2 | пул |
| Видео V1 | `kling3_0` | `mode: "pro"`, `duration: 5`, `sound: "off"`, `aspect_ratio: "16:9"`, `start_image` = `end_image` | 8,75 | 1 |
| Маска композита | `image_decompose` | `mode: "granular"` | 2 | 1, условно |
| Антимерцание | `video_deflicker` | `input_video` 5 с | 2 | 1, P3 |

**Не используем:** NB Pro 4K (на Starter — отказ), апскейл (2752 px закрывают `widths` ≤ 2560), `reframe`, `upscale_video`, `minimax_h3` (только A/B V1 по решению Антона), видео из сцены, студии `marketing_*`/`cinematic_*`, `use_unlim`.

**Правила вызова:**
1. Перед первым заданием модели — тот же вызов с `get_cost: true` и `balance`; цена ≠ таблице → стоп, пересчёт §90.12.
2. Референсы — `job_id` неизменённого результата или `media_id` загруженного файла. Ретушированный мастер — `media_upload` → `curl PUT` → `media_confirm`, дальше — новый `media_id`. Рендер сцены для NB Pro — `scene_builder_3d_get_artifact` → `media_import_url`.
3. Пакеты — `generate_image_batch` ≤ 6 заданий; `count` > 1 — только `vl-EXT` × 3.
4. 429 / таймаут: не пересабмитить, пока исход неизвестен (`jobs_wait`, `show_generations`); у ракурсов — повтор с тем же `requestId`.
5. `get_preferences`, затем один `create_project` «Окоём — медиа»; его `default_folder_id` — во всех вызовах.
6. Отправляем `prompt + "\n\n" + negative`.
7. Результат — `media/raw/{id}.png` (варианты `{id}.v2.png`…); перед ретушью — копия `{id}.orig.png`.

**Согласование трат.** Перед M1 агент шлёт Антону смету (§90.12) и ждёт «ок» в чате. «Ок» = P1 и P2 в пределах 290 кр. факта, ≤ 2 ретраев на позицию (ракурс — ≤ 1, правило Higgsfield). Отдельного «ок» требуют P3, A/B V1, выход за потолок, `use_unlim`. Того же требует сценарий 3D Jutsu `location-new-angles`: рендеры камер и смета — до платной генерации.

---

## 90.5 Консистентность

```
vl-SCENE ─ рендер CAM_EXT ─▶ vl-EXT ×3 → выбор → ретушь → грейд  ══ ЦЕЛЬ ЦВЕТА САЙТА
  ├─ CAM_AER/YARD/TH/ROOF/VIEW×7 ─ generate_angles (+ vl-EXT) ─▶ vl-AER, vl-YARD, vl-TH, vl-ROOF, vl-VIEW-*
  │                          vl-EXT ─ edit: vl-DUSK, vl-SUNSET, V1 · реф: vl-LOBBY, vl-DET · стиль: {z}-EXT
vl-BOARD ─▶ vl-INT1 (якорь интерьеров) ─ edit: vl-FIN-* · реф: vl-INT2 · стиль: {z}-INT1 ─ edit: {z}-FIN-*
{z}-EXT + {z}-BOARD ─▶ {z}-AER, {z}-YARD, {z}-LOBBY / sl-POOL, sg-TH, tz-PIER, G-COM
{z}-AER ─▶ {z}-VIEW-{side}-high ─ edit ─▶ -mid, -low   (каждая от high)
{z}-EXT ─ edit ─▶ BUILD-4; BUILD-3 = edit EXT + реф BUILD-4 … BUILD-1; {z}-RR = edit EXT
```

1. **Один якорь на ЖК** — одобренный финальный `{z}-EXT`; производные — только после него.
2. **Без цепочек**: каждая вариация — правка одной базы (`EXT`, `INT1`, `VIEW-…-high`). Реф 2 у BUILD — только для крана, бытовок, забора.
3. **Протечка** форм или материалов `vl` в `tz`–`sg-EXT` → повтор без рефа (ретрай).
4. **Борд** (0 кр.): `tools.mjs board {z}` — 4 патча 512² из EXT в сетку 2 × 2 = 1024²; координаты — `media/boards/{z}-BOARD.json` (HEX модель держит хуже картинки, 05 §6.4).
5. **Грейд-норма:** `tools.mjs grade {id} --to vl-EXT` (интерьеры — `--to vl-INT1`): коэффициенты каналов по нейтралям (C\* < 8), гамма по L\* p50, правка ≤ ±3 % на канал; приёмка |Δb\*| ≤ 4, ΔL\* p50 ≤ 3; нужно больше — ретрай.
6. **Правки:** `tools.mjs overlay {a} {b}` — наложение 50 % и Canny-разность, контуры ≤ 4 px на 1600w.

---

## 90.6 3D Jutsu: сцена `vl`

**Зачем** — 05 §6.3. **Инструменты** `scene_builder_3d_*`: `create_project` (один раз, «okoem-vl»), `query_python`, `run_python`, `get_artifact`, `show_scene`, `generate_angles`, `get_generation`; до работы — `get_preset_instructions` `/3d-jutsu` и `/3d-jutsu/references/location-new-angles`. Рантайм: `bpy` 5.2 без сети; `BLENDER_EEVEE`/`WORKBENCH`/`CYCLES`; лампы Sun; ≤ 8 артефактов и ≈ 5 мин на операцию; мутация — с `revision` и `expectedSceneSequence` свежего `query`, стабильный `operationId`; конфликт — новый `query` и `operationId`.

**Координаты:** X — восток, Y — север, Z — вверх, м; начало — центр Д3 на бровке; река Z = 0, плато ≈ 38. Бровка — по азимуту 60° (`u` = (0,866; 0,5)), нормаль к долине — 150° (`n` = (0,5; −0,866)); `t` — координата по `n`.

| Объект | Геометрия | Положение (X; Y; Z основания) |
|---|---|---|
| Д1 … Д5 | 54 × 20 × 14,4 м (4 × 3,6) + парапет 1,1; ось по `u` (rot Z 30°); окна шагом 3,6; террасы 3 м к долине | Д1 (−139,1; −71,1; 37,0) · Д2 (−68,5; −37,3; 37,5) · Д3 (0; 0; 38,0) · Д4 (66,5; 40,7; 38,5) · Д5 (131,1; 84,9; 39,0) |
| ДнК | стекло 14 × 12 × 3,6, отступ 3 м от парапета, терраса | Д1 — два (±14 м по `u`), Д2–Д5 — по одному |
| ТХ | 3 эт. × 3,3; секция 8 × 14; фасад на `n` | Т1 4 (−158,7; −5,0) · Т2 4 (−115,4; 20,0) · Т3 4 (−72,1; 45,0) · Т4 5 (−2,9; 85,0) · Т5 5 (49,1; 115,0); Z ≈ 38,5 |
| Сад | кроны r 2 м на стволах 1,5, шаг 6 | `t` −25…−60, по `u` −170…+170 |
| Рельеф, река | луг `t` 12…30 (Z 38 → 36), склон `t` 30…100 (Z 36 → 1), вода `t` 100…260 (Z 0), лес-прокси 18–22 м на `t` 260…600, гряда 80 м в 12 км по 150°, ±8 км | — |
| `LGT_key` | Sun 89° / 12°: `d` = (0,978; 0,017; 0,208), `rotation = (−d).to_track_quat('-Z','Y')` + слабый ambient | — |

| Камера | X; Y; Z | Азимут · наклон · мм | Формат |
|---|---|---|---|
| `CAM_EXT` | −5,3; −53,1; 31,0 (склон, 45 м до Д2–Д3) | 320° (подбор 300–325°, чтобы Д2–Д4 заняли правые 60 %) · 0° + `shift_y` 0,2–0,3 · 24 | 16:9 |
| `CAM_AER` | 83,6; −99,6; 168 | 320° · −45° · 35 | 16:9 |
| `CAM_YARD` | −74,6; −10,8; 40,2 | 240° · 0° · 24 | 3:2 |
| `CAM_TH` | −83,8; 15,1; 40,1 | 330° · 0° · 24 | 3:2 |
| `CAM_ROOF` | −137,1; −74,5; 53,0 (терраса ДнК Д1) | 120° · 0° · 24 | 3:2 |
| `CAM_VIEW_valley_{low,high,roof}` | 5,2; −9,1; 43,2 / 50,4 / 54,0 | 150° · −5,5° · 35 | 16:9 |
| `CAM_VIEW_meadow_{low,high}` | 154,9; 98,7 (торец Д5); Z 44,2 / 51,4 | 60° · −5,5° · 35 | 16:9 |
| `CAM_VIEW_yard_{low,high}` | −5,2; 9,1; Z 43,2 / 50,4 | 330° · −5,5° · 35 | 16:9 |

Рендер: сенсор 36 мм, EEVEE 1920 × 1080 / 1920 × 1280, 16 сэмплов, AgX; плоские цвета — известняк `#D9D0C1`, дуб `#8B6B4A`, стекло `#46525C`, бронза `#5A4636`, трава `#6F8A4A`, вода `#5A7180`, кроны `#3E5A35`.

**Операции:** `vl-blockout-01` (всё выше + 12 камер) → `vl-render-01` (EXT, AER, YARD, TH, ROOF) и `vl-render-02` (7 видов) + `cameras.json` → проверка: состав = паспорт, зоны `CAM_EXT`, горизонт видов на верхней трети → правки новыми операциями → один `show_scene` → файлы в `media/scene/vl/`. `balance` до и после блокаута: > 0,5 кр. за операцию — стоп, вопрос Антону.

**Тайм-бокс:** 2 раунда правок сцены; не прошёл `passport_check` — фолбэк кадра: NB Pro с рефами [рендер, `vl-EXT`] и `REF_SCENE` (2 кр., пул).

---

## 90.7 Промпты

**Формула** (05 §8): `SUBJECT (сцена → объект → свет в мировых координатах → зоны → камера) + REF_* + ARCH_{zhk} + STYLE_*`, отдельно `negative`. Правка — только инструкция + `NEG_EDIT`. Полные тексты 106 позиций — в JSON; правим только через генератор (`python3 -I docs/spec/media-shotlist.gen.py <out.json> <table.md>`; при старте зоны — в `site/scripts/media/shotlist.py`) и повторный `--lint`.

- **`ZONES`:** *The {houses} occupy the right 60% of the frame; the lower-left 45% of the width and 50% of the height is calm, evenly lit {meadow grass / still water / alder treetops / gravel alley and lawn / forest floor} without high-contrast detail; the top 22% is bright, evenly lit hazy sky.*
- **`STYLE_EXT`:** *Editorial architectural photography for a premium residential developer, one photographer, full-frame camera, tilt-shift lens: perfectly vertical lines, natural perspective. True material texture, believable scale, physically correct soft shadows, natural dynamic range. Moscow region context: Scots pines, birches, meadows. Warm-neutral white balance, saturation about ten percent lower, slightly lifted blacks, gentle S-curve, subtle film grain, photorealistic.*
- **`STYLE_INT`:** *Editorial interior photography of a finished show apartment by the same photographer: 24mm tilt-shift, camera 1.2 m, straight verticals, soft window daylight, oak, limestone, linen, bronze, minimal styling, warm-neutral white balance, saturation about ten percent lower, slightly lifted blacks, subtle film grain, photorealistic.*
- **`ARCH_{zhk}`** — 80–110 слов: корпуса по рядам и этажность, `floorH`, ДнК и ТХ (`vl`), фасад и рамы с HEX (§90.2), террасы, ландшафт, «car-free site». Словарь `ARCH` генератора.
- **`REF_SAME`:** *Reference 1 is the same place: keep its massing, floors, materials, window rhythm and colours exactly; reference 2 shows its materials; change only the camera.* **`REF_STYLE`:** *Match only the photographic style, light and grading of the reference photograph; the buildings and the site are different.* **`REF_INT`:** *Match only the photographic style and grading of reference 1; reference 2 shows this building's facade materials and window frames.* **`REF_SCENE`:** *The scene render defines the camera, layout, footprints, heights and terrain; the photograph of the same place defines materials, palette, white balance and light. Follow the render's geometry exactly.*
- **Негативы** (по 6 пунктов, 05 §8). `NEG_EXT`: *No text, letters, numbers or logos anywhere. No close-up faces. No recognisable real landmarks. No inconsistent floor count between houses. No curved or leaning vertical lines. No CGI or 3D-render look.* `NEG_INT`: то же без этажности, плюс «including on screens, books and packaging», «No people», «No clutter» (у рук — «No faces»). `NEG_VIEW`: …«No window frame, railing or glass in view. No tilted horizon.» `NEG_FRAME`: *No text or logos. No reflections, gradients or shadows on the green area. No people. No plants in front of the glass. No curved lines. No CGI look.* `NEG_EDIT`: *No new objects. No text, letters, numbers or logos. Do not move any edge of any building.*
- **Правки:** FIN — «Same photograph, same camera, composition and morning light. Show this room with {pre-finish / standard finish / shell condition}: … Change nothing else.»; RR — «…pre-construction marketing visualisation…: young 3 m trees, freshly laid lawn, spotless new facades… Do not change the architecture, the camera or the horizon.»; BUILD — §90.10; нижние полосы — «Same view direction and the same morning light as the reference photograph, but the camera is lower: eye height {h} m, the {N}th floor… nothing of the building, window or railing in view; level horizon in the upper third.»

---

## 90.8 Шот-лист

### 90.8.1 Поля `media-shotlist.json`

Массив из 106 объектов: поля ядра (SPEC §0) + `use`, `crops`, `notes` (§90.18 п. 1).

| Поле | Значение |
|---|---|
| `id` | `{zhk}-{KIND}[-{уточнение}]`, `G-*`, `V1*`; уникален; ключ обоих манифестов |
| `zhk` | `vl·tz·oy·sl·sg` или null (общие) |
| `kind` | `scene board ext aer yard lobby amen int fin det th roof view frame build dusk sunset rr gen video mask` |
| `priority`, `mvp` | `P1·P2·P3`; `mvp: true` ⟺ P1 |
| `use` | шаблон (T01–T29 ядра §4) и блок (03 §5.1–5.2) |
| `ratio`, `model` | формат генерации; модель §90.4 (`local:sharp`, `3d_jutsu_scene` — 0 кр.) |
| `refs` | id мастеров в порядке «Reference 1, 2»; `vl-SCENE/CAM_X` — рендер камеры |
| `prompt`, `negative` | полный текст EN; negative дописывается при отправке |
| `credits` | план первой попытки (`vl-EXT` — 3 варианта = 6) |
| `alt`, `caption` | русский (§90.15.4) |
| `focus`, `horizonY` | план: центр кропов [x, y] и горизонт от верха, доли; факт — в манифест |
| `camera`, `sun` | {az, h, lens, pitch, dist?} — азимут взгляда, м, мм, ° (минус — вниз), м; {az, alt, at} — МСК «ММ-ДДTчч:мм» |
| `crops` | производные форматы (§90.15.3); `win:…` — композит вида с рамой |
| `notes` | условия, ретраи, фолбэк |

**Гейт файла** (`passport.mjs --lint`): id уникальны; `refs` резолвятся (до `/`); Σ `credits` при `mvp: true` ≤ 200 (сейчас 103,25), по файлу ≤ 290 (217,75); видов 39, P1 — 13; числа в промптах = паспорт.

### 90.8.2 Состав по ЖК

Число — кредиты первой попытки, «—» — позиции нет. Блоки — 03 §5.1 (главная) и §5.2 (ЖК).

| `kind` · id | Куда | Модель · формат | `vl` | `tz` | `oy` | `sl` | `sg` |
|---|---|---|---|---|---|---|---|
| `board` · `{z}-BOARD` | реф 2 производных, не публикуется | sharp 1:1 | P1 0 | P1 0 | P1 0 | P1 0 | P1 0 |
| `ext` · `{z}-EXT` | hero T03 (`vl` — ещё T01 и постер V1), `ZhkCard`, мега-меню, OG ЖК, «О ЖК» на T08, T13 | NB Pro 16:9 (`vl` ×3 с рендером; прочие — реф `vl-EXT` по стилю) | P1 6 | P1 2 | P1 2 | P1 2 | P1 2 |
| `aer` · `{z}-AER` | б.4 «Концепция», б.5 «Генплан», T12, T13; реф верхних плит | `vl` angles, прочие NB Pro; 16:9 | P1 2,5 | P1 2 | P1 2 | P1 2 | P1 2 |
| `yard` · `{z}-YARD` | б.6 «Двор и холл»; `sl`, `sg` — ещё б.11 «Фото готового ЖК»; T13 | `vl` angles, прочие NB Pro; 3:2 | P1 2,5 | P1 2 | P1 2 | P1 2 | P1 2 |
| `lobby`/`amen` · `{z}-LOBBY`, `sl-POOL` | б.6 (`sl` — бассейн во флигеле), T13 | NB Pro 3:2 | P1 2 | P1 2 | P1 2 | P1 2 | — |
| `int` · `{z}-INT1` | б.9 «Отделка», T13; `vl-INT1` — якорь интерьеров | NB Pro 3:2 | P1 2 | P1 2 | P1 2 | P1 2 | P1 2 |
| `int` · `{z}-INT2` | б.9, T13 | NB Pro 3:2 | P2 2 | P3 2 | P3 2 | P3 2 | P3 2 |
| `fin` · `{z}-FIN-*` | б.9: варианты отделки (edit INT1) | NB Pro 3:2 | P2 `pre`+`final` 4 | P2 `pre` 2 | — | P2 `shell` 2 | — |
| `th` · `{z}-TH` | T08t, T07 планировки ТХ, б.8 «Архитектура» | `vl` angles, `sg` NB Pro; 3:2 | P2 2,5 | — | — | — | P1 2 |
| `roof`, `det` · `vl-ROOF`, `vl-DET` | T07 ДнК, б.8 | angles 3:2; NB Pro 4:5 | P2 2,5 + 2 | — | — | — | — |
| `amen` · `tz-PIER` | б.4: набережная, пирс | NB Pro 3:2 | — | P2 2 | — | — | — |
| `view` · `{z}-VIEW-{side}-{band}` | §90.9 | §90.9 | P1 7,5 + P2 10 | P1 6 + P2 18 | P1 6 + P2 18 | P1 4 + P2 4 | P1 4 + P2 4 |
| `build` · `{z}-BUILD-1…4` | T11; `-4` ещё б.11 «Стройка», T01 б.6, T24 | NB Pro edit EXT 16:9 | — | P1 2 + P2 6 | P1 2 + P2 6 | — | — |
| `rr` · `{z}-RR` | б.11: слайдер M22 «до строительства ↔ сейчас» | NB Pro edit EXT 16:9 | — | — | — | P2 2 | P2 2 |
| `dusk` / `sunset` | T01 «День · Вечер» / T13 | gpt edit 16:9 | P2 2,75 / P3 2,75 | — | — | — | — |
| `video`, `mask` · `V1`, `V1-MASK`, `V1-DEFLICKER` | T01 hero-видео (§90.11) | Kling pro / decompose / deflicker | P1 8,75 + P1 2 + P3 2 | — | — | — | — |
| `scene` · `vl-SCENE` | геометрия ракурсов (§90.6) | bpy | P1 0 | — | — | — | — |

| Общие | Куда | Модель · формат | P · кр. |
|---|---|---|---|
| `G-FRAME-premium`, `G-FRAME-business` | рамы композита вида | NB Pro 16:9 | P1 2 + 2 |
| `G-OFFICE` | T27 `/kontakty/`, `/zapis-na-prosmotr/`, `/partneram/`; T01 б.8, T03 б.13 | NB Pro 3:2 | P1 2 |
| `G-MAKET` | T27 `/o-kompanii/`, T01 б.5 | NB Pro 3:2 | P2 2 |
| `G-PARK`, `G-STOR` | T26; `G-PARK` — обложка `oy-parking-30` | NB Pro 3:2 | P2 2 + 2 |
| `G-COM` | T25 | NB Pro 3:2 | P2 2 |
| `G-KEYS` | T27 `/vladeltsam/` | NB Pro 3:2 | P3 2 |

Обложки акций: `vl-pervye-20` — `vl-EXT~3x2`, `tz-terrasy-5` — `tz-INT1` (с угловой террасой), `oy-parking-30` — `G-PARK`. Новости и журнал — типографика 30-design, 0 кр.

---

## 90.9 Вид из окна

Ядро бренда (01 §4): 39 плит пейзажа + 2 рамы; P1 — 13 плит главной стороны.

| ЖК · сторона (азимут) | Полоса: глаз, м → `horizonKm` | P | Модель | Рама |
|---|---|---|---|---|
| `vl` · `valley` (150) | `low` 43,2 → 8 · `high` 50,4 → 12 · `roof` 54,0 → 14 (над рекой) | P1 | angles | premium |
| `vl` · `meadow` (60) / `yard` (330) | `low` 5,2 / `high` 12,4: 0,6 / 0,9 · 0,05 / 1,0 | P2 | angles | premium |
| `tz` · `water` (120) | `low` 5,1 → 1,4 · `mid` 15,4 → 4 · `high` 25,8 → 7 | P1 | NB Pro | business |
| `tz` · `forest` (210) / `yard` (300) / `street` (30) | low / mid / high: 0,08 / 0,2 / 1,5 · 0,05 / 0,06 / 0,07 · 0,03 / 0,5 / 1,5 | P2 | NB Pro | business |
| `oy` · `ravine` (160) | `low` 4,9 → 0,06 · `mid` 14,8 → 1,5 · `high` 24,7 → 3 | P1 | NB Pro | business |
| `oy` · `park` (250) / `yard` (340) / `street` (70) | 0,1 / 0,4 / 1,0 · 0,05 / 0,06 / 0,07 · 0,03 / 0,4 / 1,2 | P2 | NB Pro | business |
| `sl` · `park` (135) / `yard` (315) | `low` 5,3 / `high` 16,4: 0,03 / 1,8 (P1) · 0,04 / 0,06 (P2) | P1 / P2 | NB Pro | premium |
| `sg` · `forest` (110) / `yard` (290) | `low` 5,1 / `high` 12,0: 0,04 / 0,6 (P1) · 0,04 / 0,05 (P2) | P1 / P2 | NB Pro | business |

- **`horizonKm`** главной стороны — 01 §5.6 (D48), прочие — оценка модуля. `--lint` сверяет с медианой `view.horizonKm` 10-data по (ЖК, сторона, полоса); > 30 % — правим текст промпта (0 кр.).
- **Генерация:** `vl` — ракурсы сцены; прочие — `high` NB Pro с рефом `{z}-AER`, `mid`/`low` — правка от `high`. 35 мм, наклон −5,5°, горизонт на 0,33 высоты; здания, рамы, перил в кадре нет.
- **Рамы:** `G-FRAME-premium` (бронза, дубовый подоконник, лён; `vl`, `sl`), `G-FRAME-business` (графит, светлый камень; `tz`, `oy`, `sg`). Вертикаль рамы справа — 8–12 % ширины, перекладина — 12–17 % высоты, подоконник — 84–88 %, штора слева — 6–9 %; стекло — ровный `#00FF00`. Поля держат кроп 21:9 (полоса 11,6–88,4 %) и 3:2 при `focus.x` 0,58.
- **Композит** (`import-media`, шаг `views`, sharp): холст — меньший из двух размеров (больший — lanczos); ключ `k = smoothstep(40, 100, G − max(R, B))`; despill `G' = min(G, max(R, B))` при `k > 0`; растушёвка 1,5 px; `out = plate × k + frame × (1 − k)` → `{id}~win-3x2`, `{id}~win-21x9`.
- **Подпись:** «Иллюстрация вида с {нижних / средних / верхних этажей / дома на крыше}. Фактический вид может отличаться» (01 §5.6); точные этажи полосы выводит рядом зона catalog из данных лота.
- **На лоте** (T08, вкладка «Вид», D65): `{zhk}-VIEW-{view.side}-{view.band}~win-*`; «Ниже · Ваш · Выше» — соседние принятые полосы той же стороны. **Нет плиты своей стороны и полосы — вкладка без картинки (`HorizonMeter` + текст паспорта); плиту другой стороны не подставляем.** У `vl` (presale, лотов нет) — блок «Вид» на T07 по главной стороне планировки.

---

## 90.10 Ход строительства

**Объём** (D47): `tz`, `oy` × 4 месяца × 1 кадр: `{z}-BUILD-1` (ранний) … `-4` (последний, P1); 1–3 — P2, без кадра секция месяца — только полосы %. `ConstructionUpdate` 10-data ссылается на кадр по id (`photo: "tz-BUILD-4"`); дата и % — только из данных. **Метод:** правка `{z}-EXT`, реф 2 — соседний более поздний принятый месяц; порядок 4 → 1; листва — летняя, как у базы (§90.18 п. 5).

**Стадия из % (`stage(p, n)` генератора, n — этажность):** < 10 — котлован, фундаментная плита · 10–49 — каркас на k = round(n × (p − 10) / 40) из n этажей, опалубка (k = n — «каркас завершён») · 50–64 — каркас завершён, кладка на нижних m = round(n × (p − 50) / 15) этажах, проёмы не остеклены, зелёная сетка · 65–79 — фасад до верха, остекление, леса с сеткой на двух верхних · 80–94 — фасад и окна готовы, леса сняты · ≥ 95 — готово. Краны: 0, если все ≥ 65 %; 1 — если ниже у 1–2 корпусов; иначе 2. Площадка: бытовки, забор, грунт и щебень; `tz` — недостроенная набережная, `oy` — закрытый спуск в овраг.

**Умолчания % для `BUILD-4`** (шаг назад в месяц: tz-1 −5, tz-2 −7, oy-1 −6, oy-2 −5 п. п.). 10-data берёт их или даёт свои — тогда генератор пересобирает фразы до генерации:

| Очередь (ввод, ядро §2.2) | Корпуса, % |
|---|---|
| tz-1 (II кв. 2027) | К1 85 · К2 80 · К3 75 |
| tz-2 (IV кв. 2027) | К4 55 · К5 50 · К6 45 |
| oy-1 (IV кв. 2027) | К1 55 · К2 55 · К3 60 |
| oy-2 (III кв. 2028) | К4 20 · К5 15 · К6 10 (в кадре только К4) |

**Подписи:** плашка и `caption` — «ИИ-изображение, не реальная съёмка»; `alt` — «ИИ-изображение: ход строительства ЖК «…»» + стадия и дата из данных (зона complex; пример 08 §9.1).

---

## 90.11 Видео V1

Один ролик — hero главной (D39): 5 с, петля 120 кадров @ 24 fps; на сайте 3 цикла ≈ 15 с, затем кроссфейд в `<picture>` (40-motion). На мобайле, при `reduce`, `saveData`, 2g/3g видео нет (SPEC §6.1). V2 — бэклог.

1. **Мастер:** финальный `vl-EXT` (ретушь → грейд) + зерно σ 1 % (`tools.mjs grain`) → загрузка → `media_id`. Раньше видео не генерируем — вернётся убранный псевдотекст.
2. **Kling:** параметры §90.4, промпт V1 из JSON. Последним в P1, при `balance` ≥ 2 × 8,75 + 10. В манифест — факт разрешения и N кадров.
3. **Обрезка** `-frames:v N−1`; fps ≠ 24 → `fps=24`. **Плита** — мастер, уменьшенный lanczos до размера видео (для 1440p — 2560 × 1440).
4. **Совмещение** (`scripts/media/v1-match.py`, `python3 -I`, `opencv-python-headless`, `numpy`): `cv2.phaseCorrelate` кадра 0 и плиты: ≤ 0,5 px — как есть; ≤ 3 px — `crop`/`pad` ролика; > 3 px или дрейф между кадрами > 1 px в жёсткой зоне — брак: ретрай (пул) или вариант «только `start_image` + петля `xfade`» (05 §4, 120 → 108 кадров).
5. **Маска жёстких зон:** сначала маска движения (0 кр.): σ яркости по 120 кадрам, жёстко при σ < 1,5 (8 бит), закрытие 5 px, `gblur=sigma=3`. Не прошёл гейт фасада — `V1-MASK` (`image_decompose`, 2 кр.): слои зданий, павильонов, террас, дорожек. ID-проход сцены не годится — генерация не совпадает с рендером по пикселям.
6. **Цвет природы:** 1D LUT на канал (256 точек), сопоставление CDF кадра 0 и плиты вне маски → `media/luts/v1-k0-to-master.cube` → `lut1d`.
7. **Композит:** фасады, стекло, кровли — из плиты; небо, трава, кроны, вода — из видео; команда 05 §4 с `lut1d`, `format=gbrp` у всех входов.
8. **Петля:** start = end → 120 кадров по кругу; шов природы SSIM < 0,90 → `xfade` 12 кадров.
9. **Кодирование** (`scripts/media/encode-video.sh` «Сажени»; `-an -pix_fmt yuv420p -movflags +faststart`, 24 fps, `-g 120`) в `public/video/v1.{sha8}.{вариант}.mp4`, `sha8` — от H.264 1080p:

| Вариант | Кодек | `codecs` | Предел |
|---|---|---|---|
| `av1-1440` | `libsvtav1 -crf 36 -preset 4` | `av01.0.12M.08` | ≤ 1,3 МБ |
| `av1-1080` | `-crf 35` | `av01.0.08M.08` | ≤ 0,9 МБ (гейт) |
| `av1-720` | `-crf 38` | `av01.0.05M.08` | ≤ 0,5 МБ |
| `h264-1080` | `libx264 -crf 23 -preset slow -profile:v high -level 4.0` | `avc1.640028` | ≤ 1,5 МБ (гейт) |
| `h264-720` | `-level 3.1` | `avc1.64001F` | ≤ 0,9 МБ |

**QA (SPEC §6.1):** постер ↔ кадр 0 после композита — ΔE00 ≤ 2 в среднем, SSIM ≥ 0,98; жёсткая зона кадр ↔ кадр после кодирования — SSIM ≥ 0,995; природа первый ↔ последний — ≥ 0,90; размеры — таблица. Мерцание кромки — растушёвка до 8 px, затем `V1-DEFLICKER` (P3). **Фолбэк:** не принят после 1 ретрая — записи `V1` в манифесте нет, hero-видео не выводится, сайт проходит гейты без него; решение Антона: A/B `minimax_h3` (10 кр. из остатка) или без видео.

---

## 90.12 Бюджет кредитов

| Статья | Кр. |
|---|---|
| P1 / P2 / P3 | 103,25 / 99,75 / 14,75 |
| **План = Σ `credits` JSON** | **217,75** |
| Пул ретраев и ретуши | 72,25 |
| **Потолок факта (SPEC §6.8)** | **290** |
| Остаток — решения Антона (A/B V1, V2, бэклог) | ≥ 151,11 |

**Ожидаемый расход пула:** EXT и виды 20 % (≈ 16), прочее 10 % (≈ 9), ракурсы ≤ 1 ретрая (≈ 8, худший 27,5), ретрай V1 8,75, ретушь NB 2.1 ≈ 8 × 2 = 16. Итого ≈ 58, худший ≈ 77.

**Остановка** (после каждого пакета, по `media/manifest.json._meta.spent` = `balance_start − balance`): позиция — ≤ 2 ретраев (ракурс — ≤ 1), исчерпала → `rejected` + фолбэк §90.15.6; факт ≥ 150 до конца P1 → P2 не начинаем, доклад; остаток пула < цены P3 + 10 → P3 нет; факт ≥ 280 → только ретраи P1; 290 → стоп.

**Урезание P2** при нехватке пула: 1) `G-STOR`, `G-COM`; 2) виды `street` `tz`, `oy` (6); 3) виды `yard` `tz`, `oy` (6); 4) `BUILD-1`, `-2` (4); 5) `vl-INT2`, `vl-DET`; 6) прочие виды; 7) остальное.

**Учёт:** задание → `media/manifest.json` `jobs[]` `{job_id, model, credits, at, result}`; цена — `get_cost` или разница `balance`; неуспешные тоже пишем.

---

## 90.13 Порядок работ

Старт — после заморозки `projects.yaml` (фаза 0′, ядро §7.4); P1 — к концу фазы 1.

| Фаза | Что | Кр. | Выход |
|---|---|---|---|
| **M0** | `passport.mjs` + `--lint`; `placeholders.mjs` по всем id (сайт собирается сразу); сцена `vl`: блокаут, 12 рендеров, проверка; `get_cost` 6 моделей; смета и «ок» Антона | 0 | паспорта, рендеры, «ок» |
| **M1** | `vl-EXT` × 3 → выбор → QA → ретушь → грейд → загрузка; `vl-BOARD` | 6 | цель цвета |
| **M2** | ракурсы `vl-AER`, `vl-YARD`, `vl-VIEW-valley` × 3; NB Pro `vl-LOBBY`, `vl-INT1` | 16,5 | P1 `vl` |
| **M3** | `tz`/`oy`/`sl`/`sg-EXT` → QA, ретушь, борды → AER, YARD, LOBBY/POOL, INT1, `sg-TH` → виды главной стороны (`high` → `mid`/`low`) → `BUILD-4` × 2 → рамы, `G-OFFICE` | 70 | все P1-кадры |
| **M4** | V1 + маска → композит → кодирование → QA | 10,75 | V1 |
| **✓ P1** | `import-media` P1, `--check`, доклад Антону: факт, ретраи, отказы | — | MVP-гейт медиа |
| **M5** | P2: ракурсы `vl` (виды × 4, TH, ROOF), `vl-DUSK`, `vl-INT2`, FIN × 4, `vl-DET`, виды прочих сторон, `BUILD-1…3`, `tz-PIER`, RR × 2, `G-MAKET`, `G-PARK`, `G-STOR`, `G-COM` | 99,75 | P2 |
| **M6** | P3 при остатке пула ≥ 24,75 | 14,75 | P3 |
| **M7** | финальный импорт, `make-og`, `--check`, раздел «Медиа» в `docs/REPORT.md` | 0 | сдача зоны |

Внутри фазы: мастера пакетом → их ретушь → производные; ретушь мастера — до производных и видео.

---

## 90.14 QA кадра и пост-обработка

**Выбор** из 3 `vl-EXT`: `passport_check` → зоны → свет → впечатление; отклонённые — `media/raw/candidates/`.

**Чек-лист** (каждый кадр, итог — `qa` в `media/manifest.json`; любой «нет» — не принят):

| # | Проверка | Инструмент · порог | Для кого |
|---|---|---|---|
| 1 | `passport_check` | визуально · 100 % | экстерьеры, AER, BUILD |
| 2 | Вертикали | `tools.mjs grid` · ≤ 0,5° | все, кроме AER |
| 3 | Псевдотекст, логотипы, номера | зум 200 % · 0 | все |
| 4 | Перила, балконы, окна целы; нет «второго дома» в стекле | зум 200 % · 0 | экстерьеры, интерьеры |
| 5 | Тени на 269° | `tools.mjs shadow` (кадр + стрелка по `camera.az`); у `vl` — сверка с рендером | экстерьеры |
| 6 | Зоны hero | `tools.mjs zones` · верх 22 %: L\* p5 ≥ 70; нижний левый 45 × 50 %: RMS-контраст L\* ≤ 12 | EXT |
| 7 | Грейд | `tools.mjs grade --check` · \|Δb\*\| ≤ 4, ΔL\* p50 ≤ 3 | все, кроме рам |
| 8 | Правка = база | `tools.mjs overlay` · ≤ 4 px на 1600w | DUSK, SUNSET, FIN, RR, BUILD, нижние полосы |
| 9 | Бандинг неба | AVIF q45 768w и 1920w · нет ступеней | EXT, виды |
| 10 | Горизонт плиты | `tools.mjs grid` · ±0,5°, `horizonY` 0,30–0,36 | виды |
| 11 | Рама | `tools.mjs zones --frame` · поля §90.9, ровный ключ | рамы |
| 12 | Бюджет | `budget.mjs` после импорта · §90.15.3 | все |
| 13 | Контраст под текстом и плашкой | `photocontrast.mjs` (зона qa) · p5 ≥ 4,5:1 | hero, карточки |

**Ретушь:** дефект ≤ 3 % площади → `nano_banana_2_1` inpaint (2 кр., пул); маска `tools.mjs mask {id} x,y,w,h …` (белое — правка, растушёвка 8 px); промпт «Remove {defect}; keep everything else unchanged; continue the {material} texture.»; из результата берём только область маски — `tools.mjs patch` вклеивает её в оригинал. Больше 3 % — перегенерация.

**Экспорт мастера:** JPEG q90, 4:4:4, sRGB, без EXIF камеры, с IPTC и меткой импорта; родной размер (≤ 2752), без апскейла.

**`scripts/media/tools.mjs`** (sharp, без сети): `board`, `grade [--check]`, `zones [--frame]`, `overlay`, `shadow`, `grid`, `mask`, `patch`, `grain`.

---

## 90.15 Импорт в сайт

### 90.15.1 Файлы и имена

- Мастера — `site/src/assets/media/{zhkSlug | obshchee}/{slug}.jpg`, кропы — `{slug}-{suffix}.jpg` (Git LFS, §90.18 п. 9); `zhkSlug` — D31. Рамы, борды, сцена, маска в `site/` не попадают.
- **`slug`** — латиница по смыслу: EXT `fasad`, AER `aerosemka`, YARD `dvor`, LOBBY `holl`, POOL `basseyn`, INT1 `kuhnya-gostinaya`, INT2 `spalnya`, FIN `otdelka-{predchistovaya,chistovaya}`/`bez-otdelki`, DET `detal-fasada`, TH `taunhausy`, ROOF `terrasa-doma-na-kryshe`, PIER `pirs`, VIEW `vid-{na-vodu,na-les,…}-{nizhnie,srednie,verhnie}-etazhi`, BUILD `hod-stroitelstva-{n}`, DUSK `vecher`, SUNSET `zakat`, RR `do-stroitelstva`, `G-*` — `ofis-prodazh`, `maket`, `parking`, `kladovye`, `kommercheskoe-pomeshchenie`, `klyuchi`. Пример: `vl-EXT` → `vysokiy-lug/fasad.jpg` → `/_astro/fasad.{hash}.avif`.

### 90.15.2 `import-media.mjs` и манифест

`scripts/media/import-media.mjs` («Сажень», пути от `import.meta.url`): (1) берёт из `media/manifest.json` позиции `status: approved`; (2) пишет мастер, перезаписывая только отсутствующее, плейсхолдеры и свои импорты (метка в EXIF); (3) режет кропы из `crops` по `focus` (`cropBox` «Сажени»); (4) собирает композиты видов (§90.9); (5) считает `dominant` (sharp `stats`); (6) пишет `site/src/data/media-manifest.json` с ключами по алфавиту — повтор даёт тот же sha256; (7) `--check` (его вызывает `verify.mjs` зоны qa): `exit 1`, если `mvp: true` не принята или плейсхолдер, факт > 290, у кадра нет `alt`.

**Запись манифеста** (контракт ядра §7.3 п. 7 + `zhk`, `kind`, `placeholder`; кроп — отдельный id `{id}~{suffix}`):

```json
"vl-EXT": {"src": "vysokiy-lug/fasad.jpg", "w": 2752, "h": 1536, "focus": [0.68, 0.55], "horizonY": 0.62, "alt": "Визуализация: …",
           "caption": null, "ai": true, "dominant": "#c8c2b4", "zhk": "vl", "kind": "ext", "placeholder": false},
"vl-EXT~m115": {"src": "vysokiy-lug/fasad-m115.jpg", "w": 1766, "h": 1536, …},
"V1": {"poster": "vl-EXT", "w": 1920, "h": 1080, "duration": 5, "loops": 3, "sources": [{"src": "/video/v1.{sha8}.av1-1440.mp4", "type": "…", "h": 1440}, …]}
```
`<Img id>` (core) получает id кропа целиком; `ai: true` включает плашку «Визуализация · ИИ», `kind: build` — вариант «ИИ-изображение, не реальная съёмка» (тексты — 70-legal).

### 90.15.3 Кропы, ширины, бюджеты

**Суффиксы** (из 16:9 2752 × 1536): `21x9` 2752 × 1179 · `3x2` 2304 × 1536 · `4x3` 2048 × 1536 · `4x5` 1229 × 1536 (из 3:2 2528 × 1696 — 1357 × 1696) · `5x3` 2560 × 1536 · `m115` — 1,15 : 1 мобильного hero, 1766 × 1536 · `og` — 1,91 : 1, вход `make-og` · `win-3x2`, `win-21x9` — композит вида. Мастер — под своим id. В JSON `crops` пишутся как формат: `21:9` → `21x9`, `1.15:1` → `m115`, `1.91:1` → `og`, `win:3:2` → `win-3x2`. Факт размеров — в манифест; `srcset` не шире источника.

| Место | < 600 / 600–1023 / ≥ 1024 | `widths` | AVIF, предел | Загрузка |
|---|---|---|---|---|
| Hero T01 | `vl-EXT~m115` / `~3x2` / мастер | моб. [640, 768, 1080]; план. [768, 1080, 1440]; деск. [1280, 1600, 1920, 2560] | 768w ≤ 45 КБ (q45), 1920w ≤ 150 | LCP: без `lazy`, `fetchpriority="high"`, preload с `imagesrcset` + `media` |
| Hero T03 | `{z}-EXT~m115` / `~3x2` / `~21x9` | те же | те же | LCP |
| `ZhkCard` флагман · прочие | `~4x5` / мастер / `~5x3` · `~3x2` / `~4x5` / `~4x5` | [360, 540, 720, 1080] | 540w ≤ 40 | `lazy` |
| `/zhk/`, мега-меню | `~4x3` | [320, 640] | 320w ≤ 12 | `lazy` (первая карточка `/zhk/` — `eager`) |
| Двор, холл, интерьер, отделка, `G-*` | `~4x5` / мастер 3:2 / мастер или `~21x9` | [540, 720, 1080, 1440] | 1440w ≤ 160 | `lazy` |
| Вид | `~win-3x2` / `~win-3x2` / `~win-21x9` | [540, 720, 1080, 1440] | 1440w ≤ 90 | `lazy` |
| Стройка | мастер 16:9 | [540, 720, 1080, 1440] | 1440w ≤ 60 | `lazy` |
| Галерея T13: превью · лайтбокс | `~4x5` / `~3x2` · мастер | [360, 540, 720] · [1440, 2560] | 540w ≤ 40 · 2560w ≤ 260 | `lazy` · по клику |
| OG | `{z}-EXT~og` → 1200 × 630 | — | JPEG q82 ≤ 120 КБ | — |

Кодирование — `astro:assets` + sharp (SPEC §3.15): AVIF q50 (LCP q45) в `<source>`, JPEG q75 одним кандидатом 1440w в `src`, без WebP, `width`/`height` на каждом `<source>`. Бюджеты — после IPTC; превышение → q42 для кадра. Проверяет `budget.mjs`.

### 90.15.4 `alt`, подписи, IPTC

- **`alt`** — из паспорта, ≤ 125 знаков, кириллица, без цен и эпитетов (08 §2.8), слова D37 («холл», «вестибюль»). Шаблоны: «Визуализация: {что} ЖК «{имя}», {уточнение}»; вид — «Иллюстрация вида {на сторону} из квартир {полоса} ЖК «{имя}»»; стройка — §90.10. «Таунхаусы» (D37, «на проверку») — только в `alt` `sg-TH`, `vl-TH`, решение — 70-legal.
- **`caption`:** интерьер с мебелью — «… Мебель и декор не входят в стоимость»; FIN — вариант отделки; вид — §90.9; RR — «В демо оба кадра созданы ИИ. В реальном проекте — фото сданного дома».
- **IPTC:** мастера — при импорте; `dist` — `iptc-dist.sh` в postbuild («Сажень»): все JPEG и AVIF из `src/assets/media` → `XMP-iptcExt:DigitalSourceType` = `http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia`, `-api Compact=NoPadding,NoIndent,Shorthand` (+0,49 КБ); нет exiftool — `exit 1` (SPEC §6.5).

### 90.15.5 Плейсхолдеры

`scripts/media/placeholders.mjs` («Сажень»): на каждый id без принятого файла — плоский JPEG планового размера `#E9E5DC` с меткой; в манифесте `placeholder: true`. Сайт собирается с фазы 0; на интеграции `--check` падает на плейсхолдере `mvp: true`.

### 90.15.6 Фолбэки P2–P3 и галерея

| Нет кадра | Показываем |
|---|---|
| `vl-DUSK` | переключатель «День · Вечер» не выводится |
| `vl-TH` · `vl-ROOF` · `vl-DET` | `vl-AER~3x2` · `vl-VIEW-valley-roof~win-3x2` · `vl-EXT~4x5` |
| `*-INT2`, `*-FIN-*` | «Отделка» — только INT1 с подписью варианта |
| `tz-PIER` | `tz-AER~3x2` |
| `sl-RR`, `sg-RR` | без слайдера: `{z}-EXT` и `{z}-YARD` |
| `BUILD-1…3` | секция месяца — только полосы % |
| виды P2 | вкладка «Вид» без картинки (§90.9) |
| `G-MAKET` · `G-KEYS` | `vl-AER~3x2` · `sg-YARD` |
| `G-PARK` | акция — `oy-EXT~3x2`; T26 без кадра |
| `G-STOR`, `G-COM` | без кадра (LCP — H1) |

**Галерея T13:** записи с `zhk` = ЖК без плейсхолдеров, порядок `kind`: `ext, aer, yard, lobby, amen, th, roof, det, int, fin, view, dusk, sunset`; виды — `~win-3x2`; BUILD, рамы, RR-«до» не входят.

### 90.15.7 Производные без Higgsfield (0 кр.)

Исполняет зона media, вид и тексты — 30-design: `make-og.mjs` — 57 OG в `public/og/` (5 ЖК из `{z}-EXT~og`, 47 планировок из SVG зоны plans, 4 раздела, 1 общий), JPEG q82 ≤ 120 КБ, без цен; `build-icons.mjs` — спрайт 95 иконок (Lucide 1.66 + 14 своих); фавиконы и `site.webmanifest` — из SVG-знака. Иконки и фавиконы Higgsfield не генерирует (растр, 04 §10).

---

## 90.16 Бэклог (следующие итерации, вне JSON)

| Приор. ядра | Что | Кр. |
|---|---|---|
| P1 | V2 — hero `vl` на `vl-AER`, 21:9 (D39) + deflicker | 10,75 |
| P1 | Подложка генплана из AER у всех ЖК; полигоны M14 из матрицы `CAM_AER`; «Солнце на плане» и фасад-схема из сцены `vl` | 0 |
| P1 | Страницы месяцев стройки (`hod-min` ≥ 6 фото): реальные фото или решение Антона — 6 ИИ-кадров × 8 месяцев | 0 / 96 |
| P1 | Hero 4:5 вместо кропа 1,15 (05 §4) | 14 |
| P2 | WINTER (5 × 2), DUSK у `tz`–`sg` (4 × 2,75), V3 интерьер (10,75), V5–V8 hero прочих ЖК (35), A/B V1 (10), апскейл до 3840 при расширении `widths` (2–4) | ≈ 95 |

Не делаем вообще: Ken Burns, Lottie, GIF (05 §3), растровые фоны под текстом, видео на мобайле (D38), растр и нейросеть для планов, генплана, шахматки, карты (SPEC §3.10).

---

## 90.17 Критерии готовности модуля

1. `media-shotlist.json`: 106 позиций, id уникальны, `refs` резолвятся, Σ P1 = 103,25 ≤ 200, Σ = 217,75 ≤ 290, видов 39 (P1 — 13); `passport.mjs --lint` — 0 ошибок; генератор воспроизводит файл байт в байт.
2. Все `mvp: true` приняты по чек-листу §90.14, в `media-manifest.json` без `placeholder`; `focus`, `horizonY` — фактические.
3. Факт по `media/manifest.json` ≤ 290 кр., баланс после — ≥ 151; у позиции ≤ 2 ретраев (ракурс — ≤ 1).
4. V1: 5 файлов, гейты §90.11, H.264 1080p ≤ 1,5 МБ, AV1 1080p ≤ 0,9 МБ — или задокументированный фолбэк и решение Антона.
5. У каждого ЖК ≥ 6 принятых кадров галереи (план — ≥ 7 из P1); 13 плит главной стороны — с `~win-3x2` и `~win-21x9`.
6. `budget.mjs`: hero 768w ≤ 45 КБ, 1920w ≤ 150; карточка 540w ≤ 40; мега-меню 320w ≤ 12; вид ≤ 90; стройка ≤ 60; интерьер ≤ 160.
7. IPTC во всех JPEG и AVIF `dist`; `ai: true` у всех кадров; `alt` ≤ 125 знаков, проходит `lint-content`.
8. `import-media` детерминирован: повтор — тот же sha256 манифеста и файлов.
9. Раздел «Медиа» в `docs/REPORT.md`: факт по фазам, ретраи, отказы, фолбэки, остаток пула.

---

## 90.18 Вопросы к ядру

1. **Схема шот-листа.** Задача модуля просила `use`, `aspect_ratio`, `credits_est`, `notes`; ядро (§0) — `ratio`, `credits`, без `use`. Сделано: поля ядра + `use`, `crops`, `notes`. Прошу внести три поля в §0.
2. **Бюджет.** Задача допускала план ≈ 330 и резерв ≈ 100; ядро (§6.8, D49) — потолок факта 290, запас ≥ 150. Идём по ядру: 217,75 + пул 72,25 = 290.
3. **Две шкалы приоритета.** Дописать в §0: «`mvp: true` ⟺ `priority: P1`; P1–P3 шот-листа — эта итерация; P1/P2 ядра — вне JSON».
4. **Контракт манифеста** (§7.3 п. 7): нужны `zhk`, `kind`, `placeholder`, id кропов `{id}~{suffix}` и запись `V1`; без `zhk`/`kind` зона complex не соберёт галерею.
5. **D7 и сезон.** Все кадры — конец августа; при сдвиге `LEGEND_EPOCH` > 2–3 мес. месяцы стройки разойдутся с листвой. Предлагаю принять как ограничение демо (строка на `/o-proekte/`).
6. **`horizonKm` нижних полос:** 01 §5.6 (`sl` 0,03, `oy` 0,06, `sg` 0,04) ≠ 04 §3.1 (0,4 / 0,3 / 0,2). Берём 01 (D48); `HorizonMeter` (30-design) читает данные.
7. **Апскейл.** 04 §14 требует мастер ≥ 3840 px, но `widths` кончаются на 2560, а NB Pro 4K на Starter недоступен. В MVP апскейла нет.
8. **Словарь сторон.** `view.side` 10-data = ключи §90.3: `valley, meadow, yard` (`vl`), `water, forest, yard, street` (`tz`), `ravine, park, yard, street` (`oy`), `park, yard` (`sl`), `forest, yard` (`sg`); азимуты сторон — общие для 10-data (`sunHoursMarch`) и медиа.
9. **Git LFS** для `site/src/assets/media/**` (≈ 250 МБ с кропами) и `public/video/**`, как в «Сажени»; `.gitattributes` — у зоны core.
10. **`concept` на кадрах.** На рендерах `vl` видны Д4–Д5 и ряды Т4–Т5 (vl-2). Гейт `[concept]` касается блоков и данных, не кадров; прошу 70-legal подтвердить подпись `vl-EXT` и `vl-AER` на T03 (например, «Визуализация. Состав II очереди может измениться»).
