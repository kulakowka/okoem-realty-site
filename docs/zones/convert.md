# Зона convert — вход от ядра (03.11.2026)

> Заметки интегратора фазы 0. Ядро — SPEC §7.2–7.3, D86, D107–D125; модули 70, 80. Порт — 4407, `astro dev` — 4307.

## Что уже в `main`

- Заглушки `TODO(convert)`: `src/components/forms/LeadForm.astro` (`LeadFormProps`), `quiz/Quiz.astro` (`<dialog id="quiz">` + `<template id="tpl-quiz-step">`), `forms/frame.ts` (`initForms()` — core-frame уже её зовёт), острова `forms/islands/lead-form.ts`, `quiz/islands/quiz-flow.ts`; `LeadDialog`, `WriteSheet` — как были.
- CSS: `src/styles/forms/index.css` (вход `site.css`). **Поля и выбор — кит core** (`.field`, `.check`, `.choice`, `.seg`, `.slider`, `.fold`, `.status`; D115, витрина `/dev/core/`): `:user-invalid`, `aria-invalid`, `:autofill`, disabled, «(необязательно)»; префикс `fld` — для раскладки форм зоны.
- Бюджет `forms/frame.ts` — ≤ 0,8 КБ br внутри L2 ≤ 3,4 (D107).
