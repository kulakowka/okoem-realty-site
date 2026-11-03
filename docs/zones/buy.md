# Зона buy — вход от ядра (03.11.2026)

> Заметки интегратора фазы 0. Ядро — SPEC §7.2–7.3, D85, D107–D125; модули 10, 70, 80. Порт — 4406, `astro dev` — 4306.

## Что уже в `main`

- `src/components/buy/disclosure.ts` — `disclosureFor(kind)` → `Disclosure {kind, head[], body[]}`, строки `{cls?: 'ad-…', text}` (`contracts.ts`, D125); заглушка отдаёт только постоянные строки без чисел. `<Disclaimer kind="mortgage|installment|offer" part? disclosure?>` (core) рисует `div.disclaimer` с `.ad-head` / `.ad-body`; проп `disclosure` важнее умолчания.
- `src/components/buy/Raschet.astro` (`RaschetProps`) — две секции `#raschet[data-ad="mortgage"]` и `#rassrochka[data-ad="installment"]`; острова `buy/islands/{mortgage-calc,installment-calc,family-check}.ts`.
- CSS: вход `src/styles/buy/buy.css` → `./index.css` (T17–T20 и страницы с `#raschet`).
- `familyLimitPrice()` в `lib/catalog/indexes.ts` — константа data с `TODO(buy)`: после `mortgage-programs.json` — расчёт из программы.
- Сегмент, ползунок 2 × `range`, поля, строка статуса — кит core (`ui.css`, D115).
