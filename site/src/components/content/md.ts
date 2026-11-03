// Подмножество Markdown текстов зоны content (D94, 50 §50.13): абзацы, списки «- », подзаголовки «### », ссылки
// [текст](@ref) и **полужирный**; в статьях (новости T22, гайды T23a) — ещё разделы «## » с якорем и таблицы «| … |».
// Один рендер для сборки и тестов — слова, уникальность и [kw-stuff] считаются по тому же HTML, что уходит на
// страницу. Токены {…} проходят насквозь (их подставляет tokens.ts уже в HTML).

export interface MdOptions {
  /** Ссылка из текста → href (render.ts: ссылки только на опубликованное, D79) */
  link: (ref: string) => string;
  /** Где текст — для ошибок сборки */
  source: string;
  /** Разделы «## » статьи: H2 с якорем `razdel-{n}` для оглавления (20 §20.17); без опции «## » — ошибка */
  sections?: boolean;
}

/** Раздел статьи: якорь и текст заголовка (оглавление T23a при ≥ 4 разделах) */
export interface MdHeading {
  id: string;
  /** Исходник заголовка (до токенов и типографа) */
  src: string;
}

/** Якорь раздела статьи (локальный, как #q{n} на /faq/) */
export const sectionId = (n: number) => `razdel-${n}`;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s: string) => esc(s).replace(/"/g, '&quot;');

const LINK = /\[([^\]\n]+)\]\(([^)\s]+)\)/g;
const STRONG = /\*\*([^*\n]+)\*\*/g;

function inline(text: string, o: MdOptions): string {
  const out = esc(text)
    .replace(LINK, (_, label: string, ref: string) => `<a href="${escAttr(o.link(ref))}">${label}</a>`)
    .replace(STRONG, '<strong>$1</strong>');
  // формы токенов {n|а,б,в} — не разметка таблицы
  if (/[*[\]|]/.test(out.replace(/<[^>]+>/g, '').replace(/\{[^{}]*\}/g, '')))
    throw new Error(`[md] ${o.source}: незакрытая разметка в «${text.slice(0, 60)}»`);
  return out;
}

const cells = (line: string) =>
  line
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());

/**
 * Таблица «| a | b |» + строка «|---|---|» + строки; «: Подпись» после таблицы (последней строкой или отдельным блоком
 * через пустую строку) — подпись над областью прокрутки (видна целиком, не уезжает с таблицей), имя области и таблицы.
 * Область — `div[role=group]` с фокусом (axe scrollable-region-focusable), не `section`: его lint-ads считает
 * карточкой, и цене в таблице понадобилась бы своя Dz. Первый столбец — заголовок строки; `n` — номер таблицы (id подписи).
 */
function table(lines: string[], o: MdOptions, n: number): string {
  const caption = lines.at(-1)?.startsWith(': ') ? (lines.pop() as string).slice(2) : undefined;
  if (!caption) throw new Error(`[md] ${o.source}: у таблицы нет подписи «: …» последней строкой`);
  const [head, sep, ...rows] = lines;
  if (!head || !sep || !/^\|(?:\s*:?-{3,}:?\s*\|)+$/.test(sep)) throw new Error(`[md] ${o.source}: таблица — шапка, «|---|», строки`);
  const cols = cells(head).length;
  if (!rows.length) throw new Error(`[md] ${o.source}: таблица без строк`);
  for (const r of rows) if (cells(r).length !== cols) throw new Error(`[md] ${o.source}: в строке «${r.slice(0, 40)}» не ${cols} ячеек`);
  const th = cells(head)
    .map((c) => `<th scope="col">${inline(c, o)}</th>`)
    .join('');
  const tr = rows
    .map(
      (r) =>
        `<tr>${cells(r)
          .map((c, i) => (i === 0 ? `<th scope="row">${inline(c, o)}</th>` : `<td>${inline(c, o)}</td>`))
          .join('')}</tr>`,
    )
    .join('');
  const id = `tablica-${n}`;
  return `<figure class="prose__fig"><figcaption id="${id}" class="prose__cap">${inline(caption, o)}</figcaption><div class="prose__table" role="group" tabindex="0" aria-labelledby="${id}"><table aria-labelledby="${id}"><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table></div></figure>`;
}

/** Markdown-подмножество → HTML. Пустые строки делят блоки, переносы внутри абзаца — пробел */
export function mdToHtml(src: string, o: MdOptions, headings: MdHeading[] = []): string {
  const blocks = src
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n/)
    .map((b) =>
      b
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
    )
    .filter((lines) => lines.length > 0)
    // подпись «: …» отдельным блоком сразу после таблицы (так её оставляет prettier) — к таблице
    .reduce<string[][]>((out, lines) => {
      const prev = out.at(-1);
      if (prev?.[0]?.startsWith('|') && lines.length === 1 && lines[0]?.startsWith(': ')) prev.push(lines[0]);
      else out.push(lines);
      return out;
    }, []);
  let tables = 0;
  return blocks
    .map((lines) => {
      const first = lines[0] as string;
      const heading = /^(#{2,3}) /.exec(first)?.[1];
      if (heading) {
        if (lines.length > 1) throw new Error(`[md] ${o.source}: подзаголовок «${first}» — отдельным блоком`);
        const text = first.slice(heading.length + 1);
        if (heading === '###') return `<h3>${inline(text, o)}</h3>`;
        if (!o.sections) throw new Error(`[md] ${o.source}: в тексте только «### » (H2 — у страницы)`);
        const id = sectionId(headings.length + 1);
        headings.push({ id, src: text });
        return `<h2 id="${id}">${inline(text, o)}</h2>`;
      }
      if (first.startsWith('#')) throw new Error(`[md] ${o.source}: заголовок «${first.slice(0, 20)}» — только «## » и «### »`);
      if (first.startsWith('|')) return table(lines, o, ++tables);
      if (first.startsWith('- ')) {
        // пункт — с «- », строки без маркера продолжают пункт (перенос длинного пункта в исходнике)
        const items: string[] = [];
        for (const l of lines) l.startsWith('- ') ? items.push(l.slice(2)) : (items[items.length - 1] += ` ${l}`);
        return `<ul>${items.map((i) => `<li>${inline(i, o)}</li>`).join('')}</ul>`;
      }
      if (lines.some((l) => l.startsWith('- '))) throw new Error(`[md] ${o.source}: список и абзац смешаны в одном блоке`);
      return `<p>${inline(lines.join(' '), o)}</p>`;
    })
    .join('');
}

/** Видимый текст HTML: без тегов, сущности обратно, пробелы схлопнуты */
export function htmlText(html: string): string {
  return html
    .replace(/<(?:p|li|h[1-6]|ul|figcaption|th|td)\b[^>]*>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/⁠/g, '')
    .replace(/[\s  ]+/g, ' ')
    .trim();
}
