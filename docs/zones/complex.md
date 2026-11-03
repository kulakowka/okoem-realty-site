# Зона complex — вход от ядра (03.11.2026)

> Заметки интегратора фазы 0. Ядро — SPEC §7.2–7.3, D107–D125; модули 20, 30, 40, 90. Порт — 4405, `astro dev` — 4305.

## Что уже в `main`

- Заглушка `src/components/zhk/ZhkCard.astro` (`ZhkCardProps`, `TODO(complex)`): вариант `menu` — рабочая разметка мега-меню каркаса (кадр `~4x3`, имя, «{шоссе} · {км} км», стадия с иконкой); прочие варианты — минимум. CSS варианта `menu` — `src/styles/zhk/index.css` (вход `site.css`).
- Острова `zhk/islands/{hero-video,gallery-view}.ts` — пустые `define`.
- Временная главная `src/pages/index.astro` — `TODO(complex)`.
- Кадры: фикстура манифеста — все позиции шот-листа и кропы (`heroZhk` — `~m115`, `~3x2`, `~21x9` есть у всех ЖК, D118); гейт галереи T13 — ≥ 6 кадров ЖК в манифесте (`galleryCount()`).
- `SectionHeader` (горизонт на `.page--show`, eyebrow, H2, лид, «Все …») — `src/components/ui/SectionHeader.astro` (core, D115).
- Стадия ЖК — `zhkStage()`/`badgesFor({zhk})` (data, `lib/catalog/status.ts`).
