// Подмножество Markdown текстов зоны content (D94, 50 §50.13): абзацы, списки «- », подзаголовки «### », ссылки
// [текст](@ref), **полужирный** и `код` (ключи хранилища в cookie-документе — вне [latin], 70 §70.9); в статьях и
// юр. документах (T22, T23a, T28d) — ещё разделы «## » с якорем и таблицы «| … |».
// Один рендер для сборки и тестов — слова, уникальность и [kw-stuff] считаются по тому же HTML, что уходит на
// страницу. Токены {…} проходят насквозь (их подставляет tokens.ts уже в HTML).

/** Ссылка с атрибутами: внешняя (новая вкладка, «↗» и пояснение для скринридера) или mailto/tel */
export interface MdLink {
  href: string;
  /** Атрибуты после href: ` rel="noopener" target="_blank"` */
  attrs?: string;
  /** HTML после подписи внутри <a>: иконка и `.vh` */
  after?: string;
}

export interface MdOptions {
  /** Ссылка из текста → href (render.ts: ссылки только на опубликованное, D79) */
  link: (ref: string) => string | MdLink;
  /** Где текст — для ошибок сборки */
  source: string;
  /** Разделы «## » статьи: H2 с якорем `razdel-{n}` для оглавления (20 §20.17); без опции «## » — ошибка */
  sections?: boolean;
  /**
   * Таблицы-карточки на узком экране (юр. документы): явные роли таблицы (семантика переживает `display: block`) и
   * подпись столбца в каждой ячейке — `.prose__lbl` с aria-hidden (скринридер берёт заголовок столбца из таблицы)
   */
  stack?: boolean;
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
const CODE = /`([^`\n]+)`/g;
/** Место кода до разбора ссылок и полужирного: `_ym_*` внутри — не разметка */
const SLOT = (i: number) => `\u0000${i}\u0000`;

function anchor(label: string, l: string | MdLink): string {
  const { href, attrs = '', after = '' } = typeof l === 'string' ? { href: l } : l;
  return `<a href="${escAttr(href)}"${attrs}>${label}${after}</a>`;
}

function inline(text: string, o: MdOptions): string {
  const codes: string[] = [];
  const out = esc(text)
    .replace(CODE, (_, c: string) => SLOT(codes.push(`<code>${c}</code>`) - 1))
    .replace(LINK, (_, label: string, ref: string) => anchor(label, o.link(ref)))
    .replace(STRONG, '<strong>$1</strong>');
  // формы токенов {n|а,б,в} — не разметка таблицы
  if (/[*[\]|`]/.test(out.replace(/<[^>]+>/g, '').replace(/\{[^{}]*\}/g, '')))
    throw new Error(`[md] ${o.source}: незакрытая разметка в «${text.slice(0, 60)}»`);
  return out.replace(/\u0000(\d+)\u0000/g, (_, i: string) => codes[Number(i)] as string);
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
  const heads = cells(head).map((c) => inline(c, o));
  const r = (role: string) => (o.stack ? ` role="${role}"` : '');
  const th = heads.map((c) => `<th scope="col"${r('columnheader')}>${c}</th>`).join('');
  // у таблицы «название — значение» (2 столбца) подпись столбца в карточке не нужна
  const lbl = (i: number) => (o.stack && heads.length > 2 ? `<span class="prose__lbl" aria-hidden="true">${heads[i]}</span> ` : '');
  const tr = rows
    .map(
      (row) =>
        `<tr${r('row')}>${cells(row)
          .map((c, i) =>
            i === 0 ? `<th scope="row"${r('rowheader')}>${inline(c, o)}</th>` : `<td${r('cell')}>${lbl(i)}${inline(c, o)}</td>`,
          )
          .join('')}</tr>`,
    )
    .join('');
  const id = `tablica-${n}`;
  const box = o.stack ? 'prose__table prose__table--stack' : 'prose__table';
  return `<figure class="prose__fig"><figcaption id="${id}" class="prose__cap">${inline(caption, o)}</figcaption><div class="${box}" role="group" tabindex="0" aria-labelledby="${id}"><table${r('table')} aria-labelledby="${id}"><thead${r('rowgroup')}><tr${r('row')}>${th}</tr></thead><tbody${r('rowgroup')}>${tr}</tbody></table></div></figure>`;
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
    .replace(/<span class="vh">[^<]*<\/span>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/⁠/g, '')
    .replace(/[\s  ]+/g, ' ')
    .trim();
}
