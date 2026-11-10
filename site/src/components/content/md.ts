// Подмножество Markdown текстов зоны content (D94, 50 §50.13): абзацы, списки «- », подзаголовки «### », ссылки
// [текст](@ref), **полужирный** и `код` (ключи хранилища в cookie-документе — вне [latin], 70 §70.9); в статьях и
// юр. документах (T22, T23a, T28d) — ещё разделы «## » с якорем и таблицы «| … |».
// Статьи (опция `sections`): `:::kratko` первой строкой списка — блок «Коротко» после лида; `:::frame {id} Подпись` —
// кадр media в тексте (место `<figure id="kadr-{id}">` — не data-*, их задаёт канон §7.3 Е; кадр рисует
// ArticleProse.astro через <Img>).
// Версии «до / после даты» (D83): блок с первой строкой `:::before {offer.endIso}` или `:::after {offer.endIso}` —
// атрибут data-before / data-after у блока (дату подставляет токен, переключает предохранитель L0 и postbuild).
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
  /** Ссылка из текста → href (render.ts: ссылки только на опубликованное, D79); null — подпись без ссылки */
  link: (ref: string) => string | MdLink | null;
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

/** Оглавление статьи и документа — при стольких разделах «## » и больше (20 §20.17, §20.20) */
export const TOC_MIN = 4;

/** Якорь раздела статьи (локальный, как #q{n} на /faq/) */
export const sectionId = (n: number) => `razdel-${n}`;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s: string) => esc(s).replace(/"/g, '&quot;');

const LINK = /\[([^\]\n]+)\]\(([^)\s]+)\)/g;
const STRONG = /\*\*([^*\n]+)\*\*/g;
const CODE = /`([^`\n]+)`/g;
/** Место кода до разбора ссылок и полужирного: `_ym_*` внутри — не разметка */
const SLOT = (i: number) => `\u0000${i}\u0000`;

function anchor(label: string, l: string | MdLink | null): string {
  if (l === null) return label;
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

/** Знаков в ячейке исходника, после которых таблица-карточка — в один столбец полей */
export const LONG_CELL = 60;
/**
 * Таблица «| a | b |» + строка «|---|---|» + строки; «: Подпись» после таблицы (последней строкой или отдельным блоком
 * через пустую строку) — подпись над таблицей, её имя. Таблица-карточка (статьи и юр. документы, content/index.css):
 * < 37.5em — карточки, шире — по колонке текста; явные роли таблицы (семантика переживает `display: block`), подпись
 * столбца в ячейке — `.prose__lbl` с aria-hidden (скринридер берёт заголовок столбца из таблицы). Обёртка — `div`, не
 * `section` (его lint-ads считает карточкой). Первый столбец — заголовок строки; `n` — номер таблицы (id подписи).
 * Числовой столбец — `|---:|` (выравнивание вправо в строке-разделителе): `prose__num` у шапки и ячеек, в режиме таблицы
 * числа вправо (30 §30.7.5); первый столбец — заголовок строки, числовым не бывает.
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
  const num = cells(sep).map((c) => /^-+:$/.test(c));
  if (num[0]) throw new Error(`[md] ${o.source}: первый столбец — заголовок строки, не числовой «---:»`);
  const r = (role: string) => ` role="${role}"`;
  const cls = (i: number) => (num[i] ? ' class="prose__num"' : '');
  const th = heads.map((c, i) => `<th scope="col"${cls(i)}${r('columnheader')}>${c}</th>`).join('');
  // у таблицы «название — значение» (2 столбца) подпись столбца в карточке не нужна
  const lbl = (i: number) => (heads.length > 2 ? `<span class="prose__lbl" aria-hidden="true">${heads[i]}</span> ` : '');
  const tr = rows
    .map(
      (row) =>
        `<tr${r('row')}>${cells(row)
          .map((c, i) =>
            i === 0 ? `<th scope="row"${r('rowheader')}>${inline(c, o)}</th>` : `<td${cls(i)}${r('cell')}>${lbl(i)}${inline(c, o)}</td>`,
          )
          .join('')}</tr>`,
    )
    .join('');
  const id = `tablica-${n}`;
  // значение длиннее строки (цели и основания Политики) — карточка в один столбец: в столбце 8.5rem цепочка с U+00A0
  // («1 ст. 18 Федерального») шире ячейки на 320; короткие значения (Г4, отделка) — по 2–4 в ряд
  const long = rows.some((row) =>
    cells(row)
      .slice(1)
      .some((c) => c.replace(/\]\([^)]*\)/g, ']').length > LONG_CELL),
  );
  // таблица-карточка не прокручивается ни на какой ширине: области прокрутки с фокусом нет — нет и лишней остановки Tab,
  // а высокий блок не уходит под липкую шапку (2.4.11)
  return `<figure class="prose__fig"><figcaption id="${id}" class="prose__cap">${inline(caption, o)}</figcaption><div class="prose__table${long ? ' prose__table--long' : ''}"><table${r('table')} aria-labelledby="${id}"><thead${r('rowgroup')}><tr${r('row')}>${th}</tr></thead><tbody${r('rowgroup')}>${tr}</tbody></table></div></figure>`;
}

/** Строка версии блока: `:::before {token}` / `:::after {token}` (токен даты ISO) */
const GUARD = /^:::(before|after) (\{[a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)*\})$/;
/** Кадр в тексте статьи: `:::frame tz-FIN-pre Предчистовая отделка в «Тихом затоне»` */
const FRAME = /^:::frame ([A-Za-z0-9-]+) (.+)$/;
/** Место кадра в HTML статьи — его заменяет ArticleProse.astro */
export const FRAME_SLOT = /<figure class="prose__frame" id="kadr-([A-Za-z0-9-]+)"><figcaption>([\s\S]*?)<\/figcaption><\/figure>/g;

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
    // подпись «: …» отдельным блоком сразу после таблицы (так её оставляет prettier) — к таблице; строка-директива
    // отдельным блоком (`:::kratko`, `:::before …` перед списком prettier отделяет пустой строкой) — к следующему блоку
    .reduce<string[][]>((out, lines) => {
      const prev = out.at(-1);
      if (prev?.[0]?.startsWith('|') && lines.length === 1 && lines[0]?.startsWith(': ')) prev.push(lines[0]);
      else if (prev?.length === 1 && (prev[0] === ':::kratko' || GUARD.test(prev[0] as string))) prev.push(...lines);
      else out.push(lines);
      return out;
    }, []);
  let tables = 0;
  return blocks
    .map((all) => {
      const guard = GUARD.exec(all[0] as string);
      const lines = guard ? all.slice(1) : all;
      if (guard && !lines.length) throw new Error(`[md] ${o.source}: «${all[0]}» без текста`);
      const html = block(lines);
      return guard ? html.replace(/^<([a-z0-9]+)/, `<$1 data-${guard[1]}="${guard[2]}"`) : html;
    })
    .join('');

  function block(lines: string[]): string {
    const first = lines[0] as string;
    const frame = FRAME.exec(first);
    if (frame || first === ':::kratko') {
      if (!o.sections) throw new Error(`[md] ${o.source}: «${first.split(' ')[0]}» — только в статьях`);
      if (frame) {
        if (lines.length > 1) throw new Error(`[md] ${o.source}: кадр «${frame[1]}» — отдельным блоком`);
        return `<figure class="prose__frame" id="kadr-${frame[1]}"><figcaption>${inline(frame[2] as string, o)}</figcaption></figure>`;
      }
      const list = lines.slice(1);
      if (!list.length || !list[0]?.startsWith('- ')) throw new Error(`[md] ${o.source}: «:::kratko» — список «- » следом`);
      return `<div class="prose__short"><p class="prose__short-t">Коротко</p>${block(list)}</div>`;
    }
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
  }
}

/**
 * «Содержание ↑» перед разделами статьи, кроме первого: ссылка на #main (якорь канона, оглавление — в начале страницы);
 * `icon` — href символа спрайта. Вид — только < 64em (guide.css): шире оглавление липкое в колонке
 */
export const upLinks = (html: string, icon: string) =>
  html.replace(
    /<h2 id="razdel-(\d+)">/g,
    (h, n: string) =>
      `${n === '1' ? '' : `<a class="prose__up" href="#main">Содержание<svg class="icon" aria-hidden="true"><use href="${escAttr(icon)}"></use></svg></a>`}${h}`,
  );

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

/**
 * Ссылка на текущую страницу — текстом (самоссылка никуда не ведёт, 50 §50.12): общий ответ FAQ с хвостом «на странице
 * «Владельцам»» в B13 самой /vladelcam/. Якорь этой же страницы (`/vladelcam/#garantii`) и прочие ссылки — как есть
 */
export const unlinkSelf = (html: string, path: string) =>
  html.replace(/<a href="([^"#]*)"[^>]*>([\s\S]*?)<\/a>/g, (a, href: string, inner: string) => (href === path ? inner : a));
