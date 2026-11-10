// Якоря заголовков Markdown (раунд 1, #107): Astro (Sätteri) слагает id из текста заголовка, а в исходниках после
// коротких слов стоят U+00A0 — github-slugger их выкидывает, и слова склеиваются («ичто-невходит»). Плагин mdast
// до генерации id заменяет в тексте заголовков U+00A0 / U+202F → пробел, U+2011 → дефис. Видимый текст не теряет
// неразрывности: тело записи всё равно проходит tpHtml (components/content/render.ts, content), который ставит U+00A0 заново.
const SPECIAL = /[  ‑]/;
const normalize = (s) => s.replace(/[  ]/g, ' ').replace(/‑/g, '-');

/** mdast-плагин Sätteri: нормализует текст внутри heading */
export const headingTextNormalize = {
  name: 'okoem:heading-text-normalize',
  text(node, ctx) {
    if (!SPECIAL.test(node.value ?? '')) return;
    let p = ctx.parent(node);
    while (p && p.type !== 'heading' && p.type !== 'root') p = ctx.parent(p);
    if (p?.type === 'heading') ctx.setProperty(node, 'value', normalize(node.value));
  },
};
