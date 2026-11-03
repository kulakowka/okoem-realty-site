# Зона content — вход от ядра (03.11.2026)

> Заметки интегратора фазы 0. Ядро — SPEC §7.2–7.3, D94, D107–D125; модули 50, 70. Порт — 4408, `astro dev` — 4308.

## Что уже в `main`

- CSS: `src/styles/content/index.css` (вход `site.css`).
- Посадочные для текстов — `seo/landings.json` (владелец — data, D108): `pages` ∪ `near`.
- `published()` ждёт новости (T21p, T22) и статьи (T23a) — `TODO(content)` в `lib/published.ts` (core их допишет по коллекциям content).
- Версии согласий в `Base` (`data-pd-ver`, `data-ad-ver`, `cookies@1`) — `TODO(content)`: из `src/content/legal/*.md`.
- Страница раздела — `src/pages/<раздел>.astro` или `<раздел>/index.astro` (D122).
