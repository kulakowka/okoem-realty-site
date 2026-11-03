# Зона lot — вход от ядра (03.11.2026)

> Заметки интегратора фазы 0. Ядро — SPEC §7.2–7.3, D107–D125; модули 20, 30, 60. Порт — 4411, `astro dev` — 4311.

## Что уже в `main`

- Заглушки `TODO(lot)`: `src/components/lot/PlanCard.astro` (`PlanCardProps`), острова `lot/islands/{plan-viewer,genplan-map}.ts`, `chess/islands/chess-grid.ts`; CSS — `src/styles/lot/index.css` (часть `catalog.css`).
- Чужие компоненты — заглушками по путям владельцев: `LotCard` (catalog), `<Raschet>` (buy: секции `#raschet[data-ad="mortgage"]` и `#rassrochka`, на странице нужен `buy.css`), `<GenplanSvg>`, `<FloorScheme>` (plans), `<LeadForm>` (convert).
- **Планы (D110):** `<PlanSvg layout mode="inline" mirrored level north title>`; без точной геометрии — черновик scaffold (`plan--draft`), страницы T07/T08 собираются для всех 50 планировок; `hasPlan()` — точная. Эталоны: T08 `tz-k4-118`, `tz-k4-22`, `sl-k2-19`, `sl-k1-5`; T08t `sg-t2-1`, `sg-t3-1` (D111); T09 К1 и T09k К4.
- `[lcp-element]`: T07, T08, T08t — `h1, [data-price], [data-disclaimer]`; T06, T09, T09k, T10 — `h1, [data-disclaimer]` (D113).
- Таблицы («Эта планировка на других этажах», экспликация) — `.data-table` кита core; высоту строк экспликации (≥ 56) — согласовать с plans до T07/T08.
