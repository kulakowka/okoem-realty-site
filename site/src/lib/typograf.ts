// Типограф (порт «Сажени», 60 §60.3 ✅; 30 §30.4.3, 70 §70.17): «ёлочки» и „лапки“, U+00A0 после предлогов и перед «—»,
// разряды U+202F, U+00A0 перед ₽ м² %. Только Unicode-символы, без мнемоник: строки уходят в meta, alt и JSON-LD.
// Строки данных проходят типограф один раз — в шаблоне или проекции.
//
// Пост-обработка после движка:
//   · разряды U+202F и у второго числа диапазона («11 800 000–72 500 000», «от 15 до 20 000»);
//   · U+00A0 перед ₽, «тыс.», «млн», «млрд», мм, см, м, м², м³, %, «п. п.»; после «ч.», «гл.»; «₽/м²» не рвётся — U+2060 после «/»;
//   · реквизиты (ИНН, ОГРН, КПП, БИК, р/с, к/с), индексы, нули-заглушки «0000000000» и телефоны — без разрядов;
//   · U+2060 вокруг тире между цифрами: «10:00⁠–⁠21:00», «36⁠–⁠186» не рвутся, у длинных — перенос только после тире;
//   · U+00A0 после «корпус», «секция», «этаж», «блок», «кв.», «эт.» перед номером; после запятой перед числом — нет
//     (D135: перенос после запятой — норма, иначе перечисления склеивались в цепочки шире колонки);
//   · номера документов («50-00-000003-2026») — обычный дефис, без разрядов; не рвёт их span.nowrap (nowrapCodes);
//   · U+2011 (неразрывный дефис) в «2‑комнатная», «евро‑2», «ДДУ‑договор», «что‑то», «кое‑что», «214‑ФЗ» — короткие
//     составные слова (2–3 части, каждая ≤ 10 знаков); числа, даты, URL и e-mail не трогаем; длинные слова
//     postbuild оборачивает в span.hy. В H1–H6, ссылках, <title>, meta, JSON-LD и атрибутах U+2011 убирает
//     scripts/postbuild.mjs (обычный дефис + span.nowrap), tpAttr / tpMeta отдают обычный дефис и без U+2060.
// В HTML-режиме пост-обработка идёт только по текстовым узлам: теги, атрибуты, <script>, <style>, <code>, <pre> — как есть;
// движок — по блокам (p, li, td, h1…), каждый прогон с обнулённым счётчиком меток (кавычки не текут между узлами).
import Typograf from 'typograf';

const engine = new Typograf({
  locale: ['ru', 'en-US'],
  htmlEntity: { type: 'default' }, // символы, а не &nbsp;
  enableRule: ['common/number/digitGrouping', 'ru/money/ruble', 'common/nbsp/afterNumber'],
  disableRule: [
    'common/html/*', // не трогаем разметку и не превращаем переносы в <br>
    'common/symbols/cf',
    'ru/optalign/*', // висячая пунктуация обёртками <span> не нужна
    'common/space/insertFinalNewline',
    'common/space/delBeforePercent', // по SPEC «40 %», «НДС 22 %»: пробел перед % сохраняем (неразрывный — ниже)
    'ru/other/phone-number', // «+7 (495) 000-00-00» — как в данных (движок убирает скобки)
  ],
});

const NBSP = ' ';
const NNBSP = ' '; // разряды
const NBHY = '‑'; // неразрывный дефис
const WJ = '⁠'; // word joiner
const L = 'A-Za-zЀ-ӿ'; // буквы (латиница + кириллица)
const SP = '  '; // обычный или неразрывный пробел

/** Число после разделителя диапазона: «–140 000» (U+0020) → «–140 000» (U+202F); то же после «до» */
const RANGE_GROUP = new RegExp(`([–—-]${WJ}?[${SP}]?|(?:^|[^${L}])до[${SP}])(\\d{1,3}(?:[${SP}]\\d{3})+)(?![\\d${L}])`, 'g');
/** Число и единица: «70 000 ₽», «8 тыс.», «12 мм», «3 м,», «40 %» — U+00A0 */
const UNIT = new RegExp(`(\\d) (₽|тыс\\.|млн|млрд|мм|см|м²|м³|м|%)(?![${L}\\d])`, 'g');
/** Реквизиты: «ИНН 7 700 000 000» → «ИНН 7700000000» */
const REQUISITES = new RegExp(
  `((?:^|[^${L}])(?:ИНН|КПП|БИК|ОГРНИП|ОГРН|ОКПО|ОКТМО|ОКАТО|р/с|к/с))([${SP}]*:?[${SP}]*)(\\d[\\d${NNBSP}]{4,})`,
  'g',
);
/** Текстовый узел кончается ключом реквизита — число в начале следующего узла (ячейка таблицы, <dd>) без разрядов */
const REQ_KEY_END = new RegExp(`(?:^|[^${L}])(?:ИНН|КПП|БИК|ОГРНИП|ОГРН|ОКПО|ОКТМО|ОКАТО|р/с|к/с)[${SP}:]*$`);
const REQ_NUM_START = new RegExp(`^[\\s${NNBSP}]*\\d[\\d${NNBSP} /]*`);
/** Индекс «119 021, г. Москва» (после движка) — без разрядов: перед «, г.», «, Москва», «, … обл.» и т. п. */
const POSTCODE = new RegExp(
  `(^|[^\\d${NNBSP}])(\\d{3})${NNBSP}(\\d{3})(?=,[${SP}]*(?:г\\.|город|пос\\.|пгт|с\\.|д\\.|Москва|Московская|обл))`,
  'g',
);
/** Индекс в начале строки адреса: «141 100, …» */
const POSTCODE_START = new RegExp(`^([${SP}]*)(\\d{3})${NNBSP}(\\d{3})(?=,)`);
/** Строка нулей-заглушек («0 000 000 000» после движка) — обратно «0000000000» */
const ZEROS = new RegExp(`(?<![\\d${NNBSP}])0{1,3}(?:${NNBSP}000)+(?![\\d${NNBSP}])`, 'g');
/** «Евро-4 108 м²»: движок склеивает «4 108» в число с разрядом — после «буква-цифра» разряда нет, пробел обычный (U+00A0) */
const EURO_GROUP = new RegExp(`([${L}][-${NBHY}]\\d{1,2})${NNBSP}(?=\\d{3}(?!\\d))`, 'g');
/** Номер документа из групп цифр через дефис («РНС 50-00-000001-2024»): движок группирует «000001» — снимаем.
 *  Дефисы — обычные (D135: номер копируют в поиск наш.дом.рф, U+2011 его ломал); не рвётся — span.nowrap (nowrapCodes) */
const DOC_NUMBER = new RegExp(`\\d[\\d${NNBSP}]*(?:-\\d[\\d${NNBSP}]*){2,}`, 'g');
const docNumber = (m: string) => ungroup(m);
/**
 * Номер документа (D135, 70 §70.17): цифры через ≥ 2 дефиса, в конце может быть заглавная буква — «50-00-000003-2026»,
 * «25-67381-01850-Р»; с «№» и без. U+2011 внутри (старый набор) тоже узнаётся
 */
export const DOC_CODE = /(?<![\p{L}\d\u2011-])\d+(?:[-\u2011]\d+){2,}(?:[-\u2011]\p{Lu}+)?(?![\p{L}\d]|[-\u2011][\p{L}\d])/gu;
/** Номера документов в HTML → `<span class="nowrap">` с обычным дефисом (теги и атрибуты не трогаем): Dz, `.data-table`, тексты */
export const nowrapCodes = (html: string): string =>
  html
    .split(/(<[^>]*>)/)
    .map((part) =>
      part.startsWith('<') ? part : part.replace(DOC_CODE, (code) => `<span class="nowrap">${code.replace(/\u2011/g, '-')}</span>`),
    )
    .join('');
/** U+00A0 между «корпус», «секция», «этаж», «блок», «кв.», «эт.» и номером (D135): «корпус 4» не рвётся */
const COUNTER = new RegExp(`(^|[^${L}])(корпус|секция|секции|этаж|блок|кв\\.|эт\\.)[ ](?=\\d)`, 'giu');
/** «ч. 7», «Ч. 2», «гл. 3» (70 §70.17 «после №, ст., ч., п.»): движок связывает «ст.» и «п.», «ч.» и «гл.» — нет */
const PART = new RegExp(`(^|[^${L}])([чЧ]|[гГ]л)\\.[ ](?=[\\dIVX])`, 'g');
/** «0,5 п. п.» (70 §70.17 «перед … п. п.»): число и «п. п.» не рвутся */
const PP = new RegExp(`(\\d)[ ${NBSP}]п\\.[ ${NBSP}]п\\.`, 'g');
/** Имя в кавычках из 1–2 слов ≤ 24 знаков («Ольховый яр», „Окоём Затон“) не рвётся внутри — U+00A0 */
const QUOTED_NAME = new RegExp(`([«„])([^«»„“\\s]+)[ ${NBSP}]([^«»„“\\s]+)([»“])`, 'g');
const quotedName = (m: string, a: string, w1: string, w2: string, b: string) =>
  [...`${w1} ${w2}`].length <= 24 ? `${a}${w1}${NBSP}${w2}${b}` : m;
/** Телефон без пробелов «+74950000000»: движок группирует разряды — снимаем */
const PHONE = new RegExp(`\\+\\d[\\d${NNBSP}]{9,}`, 'g');
/** «П-образная», «3D-проект»: 1–2 символа + дефис + слово (≥ 2 букв) */
const SHORT_HYPHEN = new RegExp(`(^|[^${L}\\d\\-@/._:#])([${L}\\d]{1,2})-(?=[${L}]{2})`, 'g'); // не после «/», «@», «.» — URL и e-mail (раунд 3)
/** Короткое составное слово: 2–3 части [буквы/цифры]{1,10} через дефис; не продолжение URL, e-mail или длинного слова */
const CPART = `[${L}\\d]{1,10}`;
const COMPOUND = new RegExp(`(?<![${L}\\d@/._:#\\-${NBHY}])${CPART}(?:-${CPART}){1,2}(?![${L}\\d@/_\\-${NBHY}]|\\.[${L}\\d])`, 'g');
/** Все части — цифры: число, дата, телефон или диапазон — дефис как есть */
const compound = (w: string) => (/^[\d-]+$/.test(w) ? w : w.replace(/-/g, NBHY));
/** Частицы через дефис: «что-то», «какой-либо», «что-нибудь» */
const PARTICLE = new RegExp(`([${L}])-(то|либо|нибудь)(?![${L}])`, 'g');
/** «кое-что», «кое-как», «Кое-где» */
const KOE = new RegExp(`(^|[^${L}])(кое|Кое|КОЕ)-(?=[${L}])`, 'g');
/** Тире между цифрами: короткие диапазоны («1–2», «9:00–21:00», «2011–2026», «14–25») — U+2060 с обеих сторон,
 *  не рвутся; у длинных («125 000–165 000 ₽») — только перед тире: тире не начинает строку, а перенос после него
 *  остаётся (иначе 15+ неразрывных знаков распирают узкие ячейки таблиц на 320) */
const DIGIT_DASH = new RegExp(`(\\d)${WJ}?–${WJ}?(?=\\d[\\d:.,]*(${NNBSP}\\d)?)`, 'g');

/** Разряды между цифрами (U+202F) — убрать */
const ungroup = (m: string) => m.replace(new RegExp(`(\\d)${NNBSP}(?=\\d)`, 'g'), '$1');

function post(s: string): string {
  return s
    .replace(RANGE_GROUP, (_, sep: string, num: string) => sep + num.replace(new RegExp(`[${SP}]`, 'g'), NNBSP))
    .replace(UNIT, `$1${NBSP}$2`)
    .replace(new RegExp(`(тыс\\.|млн|млрд) ₽`, 'g'), `$1${NBSP}₽`)
    .replace(new RegExp(`₽/(?!${WJ})`, 'g'), `₽/${WJ}`)
    .replace(REQUISITES, (_, key: string, sep: string, num: string) => `${key}${sep.replace(/ /g, NBSP) || NBSP}${ungroup(num)}`)
    .replace(ZEROS, ungroup)
    .replace(POSTCODE, (_, pre: string, a: string, b: string) => `${pre}${a}${b}`)
    .replace(POSTCODE_START, (_, pre: string, a: string, b: string) => `${pre}${a}${b}`)
    .replace(PHONE, (m) => m.replace(new RegExp(NNBSP, 'g'), ''))
    .replace(DOC_NUMBER, docNumber)
    .replace(QUOTED_NAME, quotedName)
    .replace(COUNTER, `$1$2${NBSP}`)
    .replace(PART, `$1$2.${NBSP}`)
    .replace(PP, `$1${NBSP}п.${NBSP}п.`)
    .replace(SHORT_HYPHEN, `$1$2${NBHY}`)
    .replace(PARTICLE, `$1${NBHY}$2`)
    .replace(KOE, `$1$2${NBHY}`)
    .replace(COMPOUND, compound)
    .replace(DIGIT_DASH, (_, d: string, long?: string) => `${d}${WJ}–${long ? '' : WJ}`)
    .replace(EURO_GROUP, `$1${NBSP}`);
}

/** «40 %» → «40 %» (U+00A0): число и знак процента не разрываются на строки */
const nbspPercent = (s: string) => s.replace(/(\d) %/g, `$1${NBSP}%`);

/** Пост-обработка только текстовых узлов HTML: теги, комментарии и содержимое script/style/code/pre/textarea не трогаем */
const SKIP = /^<(script|style|code|pre|textarea|kbd|samp)\b/i;
function postHtml(html: string): string {
  const parts = html.split(/(<!--[\s\S]*?-->|<[^>]+>)/);
  let skip: string | null = null;
  let prevText = ''; // предыдущий непустой текстовый узел: «ИНН» в <dt>/<td> — число в соседнем узле
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (i % 2 === 1) {
      if (skip) {
        if (new RegExp(`^</${skip}\\s*>`, 'i').test(p)) skip = null;
      } else {
        const m = SKIP.exec(p);
        if (m && !p.endsWith('/>')) skip = m[1].toLowerCase();
      }
      continue;
    }
    if (!skip && p) {
      let out = post(p);
      if (REQ_KEY_END.test(prevText)) out = out.replace(REQ_NUM_START, ungroup);
      parts[i] = out;
      if (p.trim()) prevText = p;
    }
  }
  return parts.join('');
}

const cache = new Map<string, string>();

/**
 * Доменные имена («наш.дом.рф», «okoem.example») движок рвёт пробелом после точки — прячем их на время прогона
 * в символы частной области (U+E000 + номер), потом возвращаем как есть
 */
const DOMAIN = /(?<![\p{L}\d.@/-])(?:[\p{L}\d][\p{L}\d-]*\.)+(?:рф|ru|com|org|net|example)(?![\p{L}\d])/gu;
function guardDomains(text: string, run: (s: string) => string): string {
  const found: string[] = [];
  const masked = text.replace(DOMAIN, (m) => `\uE000${String.fromCharCode(0xe100 + found.push(m) - 1)}`);
  if (!found.length) return run(text);
  return run(masked).replace(/\uE000([\uE100-\uE1FF])/g, (_, c: string) => found[c.charCodeAt(0) - 0xe100] ?? '');
}

/** Типограф для простой строки (title, подписи из YAML/JSON). Идемпотентен, кешируется. */
export function tp(text: string | undefined | null): string {
  if (!text) return '';
  const hit = cache.get(text);
  if (hit !== undefined) return hit;
  const out = guardDomains(text, (s) => post(nbspPercent(run(s))));
  cache.set(text, out);
  return out;
}

/**
 * Прогон движка. Счётчик меток safeTags у экземпляра общий и сам не сбрасывается: с 10 000-й метки правило
 * digitGrouping режет «tf10000» на «tf10 000», метка не восстанавливается и уходит в текст. Метки уникальны
 * только внутри вызова — обнуляем перед каждым.
 */
const safeTags = (engine as unknown as { safeTags: { counter: number } }).safeTags;
function run(text: string): string {
  safeTags.counter = 0;
  return engine.execute(text);
}

/** Блочные теги — границы прогонов tpHtml: кавычки и прочее состояние движка не переходят из узла в узел */
const BLOCK_TAG =
  /^<\/?(?:p|li|ul|ol|dl|dt|dd|td|th|tr|thead|tbody|tfoot|table|caption|h[1-6]|div|section|article|aside|header|footer|nav|figure|figcaption|blockquote|details|summary|br|hr)\b/i;
/** Мимо движка целиком: комментарии, script, style, pre, textarea (инлайн code/kbd/samp прячет сам движок) */
const OPAQUE = /(<!--[\s\S]*?-->|<(script|style|pre|textarea)\b[^>]*>[\s\S]*?<\/\2\s*>)/i;

/** Меток на прогон с запасом до 10 000 (длинный блок режется по инлайн-тегу) */
const MAX_TAGS = 4_000;

/** Движок по блокам: кусок между блочными тегами (с инлайн-разметкой внутри) — отдельный прогон, пробелы по краям — как были */
function runBlocks(html: string): string {
  let out = '';
  let buf = '';
  let tags = 0;
  const flush = () => {
    tags = 0;
    if (buf.trim()) {
      const lead = /^\s*/.exec(buf)?.[0] ?? '';
      const tail = /\s*$/.exec(buf)?.[0] ?? '';
      out += lead + run(buf.slice(lead.length, buf.length - tail.length)) + tail;
    } else out += buf;
    buf = '';
  };
  for (const [i, chunk] of html.split(OPAQUE).entries()) {
    // split с двумя группами: [текст, opaque, имя тега, текст, …]
    if (i % 3 === 2) continue;
    if (i % 3 === 1) {
      flush();
      out += chunk;
      continue;
    }
    for (const [j, part] of chunk.split(/(<[^>]+>)/).entries()) {
      if (j % 2 === 0) buf += part;
      else if (BLOCK_TAG.test(part)) {
        flush();
        out += part;
      } else {
        if (++tags > MAX_TAGS) flush();
        buf += part;
      }
    }
  }
  flush();
  return out;
}

/** Типограф для HTML: <script>, <style>, <code>, <pre> и атрибуты не трогает (safe tags typograf + postHtml) */
export function tpHtml(html: string): string {
  return guardDomains(html, (s) => postHtml(nbspPercent(runBlocks(s))));
}

/** Обычный дефис и без word joiner — для атрибутов, meta и JSON-LD */
export const plainHyphens = (s: string) => s.replace(/‑/g, '-').replace(/⁠/g, '');

/** Строка для атрибутов (alt, title, aria-label): типограф, но обычный дефис и без U+2060 */
export const tpAttr = (text: string | undefined | null) => plainHyphens(tp(text));

/** Строка для мета-тегов, JSON-LD и фидов (50 §50.7, `[nbsp]`): типограф, без разметки, обычные пробелы и дефисы, без U+2060 */
export function tpMeta(text: string): string {
  return plainHyphens(tp(text.replace(/<[^>]+>/g, '')))
    .replace(/\u00AD/g, '')
    .replace(/[ \t\n\u00A0\u202F]+/g, ' ')
    .trim();
}

/** Предлоги, с которых `.rest` H1 продолжает фразу `.main` без знака («Квартиры» + «в ЖК …») */
const H1_PREP = /^(?:в|во|на|у|с|со|от|до|для|по|из|под|над|при|за|о|об|к|ко)[\s ]/u;
/**
 * Знак между частями H1 `.main` и `.rest` (ревью r1 seo № 2): полный H1 = main + знак + пробел + rest — в name и headline
 * JSON-LD, в разметке тот же знак — скрытым `<span class="vh">` (postbuild, шаг 1b): textContent не склеивает фразы.
 * Хвост с прописной — новое предложение «.», с цифры — «,» («№ 3, 35,8 м²»), со строчной не с предлога — «,» («корпус 4»,
 * «страница 2»), с предлога — без знака; main уже со знаком на конце — без знака
 */
export function h1Sep(main: string, rest: string): '' | '.' | ',' {
  const m = main.trim();
  const r = rest.trim();
  if (!m || !r || /[.!?…:;,—–-]$/u.test(m)) return '';
  if (/^\p{Lu}/u.test(r)) return '.';
  return /^\d/.test(r) || !H1_PREP.test(r) ? ',' : '';
}
