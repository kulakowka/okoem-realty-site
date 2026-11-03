# Зона catalog — вход от ядра (03.11.2026)

> Заметки интегратора фазы 0. Ядро — `docs/spec/SPEC.md` §7.2–7.3, D107–D125; модули 20, 30, 60. Пути — от `site/`. Порт — 4404, `astro dev` — 4304 (`scripts/qa/zone.sh dev catalog`).

## Что уже в `main`

- Заглушки с пропсами §7.3 Г и меткой `TODO(catalog)`: `src/components/catalog/LotCard.astro` (`LotCardProps`), острова `catalog/islands/{lot-filter,fav-list}.ts` (пустой `customElements.define`).
- CSS: вход `src/styles/catalog/catalog.css` (`@import` `./index.css`, `../lot/index.css`, `../plans/index.css`) — страницы T04–T10, T15, T16, T25, T26, T29 подключают `import catalogCss from '~/styles/catalog/catalog.css?url'` первым `<link>` слота по умолчанию; свои правила — в `src/styles/catalog/index.css`.
- Данные: `lotView()`, `lotsOf()`, `lotSlots()` (`lib/catalog/status.ts`; `view.ts` — реэкспорт), `badgesFor({lot}, {baseFinish})` — бейджи ≤ 2 (30 §30.10); JSON — `~/.generated/catalog.json?url` (L0 уже ставит preload при `html.q`).
- `meta(t, ctx)` и `graph(t, ctx)` (D120) — передавайте их результат в `<Head>`; тексты 50 §50.8 — фаза 1 core.

## Правила

- **Движок `lot-filter` — вне `islands/`** (`src/components/catalog/engine.ts`, `import('../engine')` из острова): L1 считает островом любой файл в `islands/`, `[contract]` ловит лишний (D121).
- `[lcp-element]` эталонов — `h1, [data-disclaimer]` (D113): Dz над выдачей на mobile бывает крупнее H1.
- Ленты с прокруткой — класс `.u-track` (фокус прокручивает элемент целиком, D119).
- Поля, чекбоксы, сегмент, ползунок, `.data-table`, пагинация, «Пусто», скелетон — кит core (`ui.css`, D115); витрина — `/dev/core/`.
