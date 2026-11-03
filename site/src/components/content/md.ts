// Подмножество Markdown текстов зоны content (D94, 50 §50.13): абзацы, списки «- », подзаголовки «### », ссылки
// [текст](@ref) и **полужирный**. Один рендер для сборки и тестов — слова, уникальность и [kw-stuff] считаются по тому
// же HTML, что уходит на страницу. Токены {…} проходят насквозь (их подставляет tokens.ts уже в HTML).

export interface MdOptions {
  /** Ссылка из текста → href (render.ts: ссылки только на опубликованное, D79) */
  link: (ref: string) => string;
  /** Где текст — для ошибок сборки */
  source: string;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s: string) => esc(s).replace(/"/g, '&quot;');

const LINK = /\[([^\]\n]+)\]\(([^)\s]+)\)/g;
const STRONG = /\*\*([^*\n]+)\*\*/g;

function inline(text: string, o: MdOptions): string {
  const out = esc(text)
    .replace(LINK, (_, label: string, ref: string) => `<a href="${escAttr(o.link(ref))}">${label}</a>`)
    .replace(STRONG, '<strong>$1</strong>');
  if (/[*[\]]/.test(out.replace(/<[^>]+>/g, ''))) throw new Error(`[md] ${o.source}: незакрытая разметка в «${text.slice(0, 60)}»`);
  return out;
}

/** Markdown-подмножество → HTML. Пустые строки делят блоки, переносы внутри абзаца — пробел */
export function mdToHtml(src: string, o: MdOptions): string {
  const blocks = src
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n/)
    .map((b) =>
      b
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
    )
    .filter((lines) => lines.length > 0);
  return blocks
    .map((lines) => {
      const first = lines[0] as string;
      if (first.startsWith('### ')) {
        if (lines.length > 1) throw new Error(`[md] ${o.source}: подзаголовок «${first}» — отдельным блоком`);
        return `<h3>${inline(first.slice(4), o)}</h3>`;
      }
      if (first.startsWith('#')) throw new Error(`[md] ${o.source}: в тексте только «### » (H2 — у страницы)`);
      if (lines.every((l) => l.startsWith('- '))) return `<ul>${lines.map((l) => `<li>${inline(l.slice(2), o)}</li>`).join('')}</ul>`;
      if (lines.some((l) => l.startsWith('- '))) throw new Error(`[md] ${o.source}: список и абзац смешаны в одном блоке`);
      return `<p>${inline(lines.join(' '), o)}</p>`;
    })
    .join('');
}

/** Видимый текст HTML: без тегов, сущности обратно, пробелы схлопнуты */
export function htmlText(html: string): string {
  return html
    .replace(/<(?:p|li|h3|ul)\b[^>]*>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\u2060/g, '')
    .replace(/[\s\u00a0\u202f]+/g, ' ')
    .trim();
}
