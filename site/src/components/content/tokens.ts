// Токены текстов (70 §70.18, 50 §50.13): числа легенды в src/content/** — только токены, значения — из проекций data.
// Синтаксис: {key} · {key:lc} (первая буква строчная) · {key|форма,формы,форм} (число + слово по plural()).
// Неизвестный ключ, форма у нечисла или пустое значение — ошибка сборки с указанием источника. Голый Node.
import { formatNumber } from '../../lib/format.ts';
import { pluralForm } from '../../lib/plural.ts';

export interface Token {
  /** Текст значения (уже отформатирован: разряды, «–», м²) */
  text: string;
  /** Число — для {key|формы} */
  n?: number;
  /** Готовый HTML вместо текста (цена в [data-price], D105) */
  html?: string;
}
export type Dict = Readonly<Record<string, Token>>;

export const TOKEN_RE = /\{([a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)*)(?::(lc))?(?:\|([^{}|]+))?\}/g;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const lc = (s: string) => s.charAt(0).toLocaleLowerCase('ru') + s.slice(1);

/** Значение-текст */
export const t = (text: string): Token => ({ text });
/** Значение-число: разряды — от 5 знаков («1354», «100 000», 70 §70.17), в формах — по plural() */
export const n = (v: number): Token => ({ text: formatNumber(v, { group4: false }), n: v });

/**
 * Подставляет токены в HTML; ключи вне словаря — ошибка. `text` — строка без разметки (мета и H1 из frontmatter): без
 * экранирования, HTML-значение — его текстом
 */
export function fill(html: string, dict: Dict, source: string, o: { text?: boolean } = {}): string {
  const e = o.text ? (s: string) => s : esc;
  const out = html.replace(TOKEN_RE, (all, key: string, mod: string | undefined, forms: string | undefined) => {
    const tok = dict[key];
    if (!tok) throw new Error(`[tokens] ${source}: неизвестный токен {${key}}`);
    if (!tok.text && !tok.html) throw new Error(`[tokens] ${source}: пустое значение {${key}}`);
    if (forms) {
      const f = forms.split(',').map((s) => s.trim());
      if (f.length !== 3 || f.some((x) => !x)) throw new Error(`[tokens] ${source}: формы ${all} — три через запятую`);
      if (tok.n === undefined) throw new Error(`[tokens] ${source}: ${all} — формы у нечисла`);
      return `${e(tok.text)} ${e(pluralForm(tok.n, f as [string, string, string]))}`;
    }
    if (tok.html && !o.text) {
      if (mod) throw new Error(`[tokens] ${source}: ${all} — модификатор у HTML-значения`);
      return tok.html;
    }
    return e(mod === 'lc' ? lc(tok.text) : tok.text);
  });
  if (/\{[^}\s]*\}/.test(out.replace(/<[^>]+>/g, ''))) throw new Error(`[tokens] ${source}: нераспознанный токен в «${out.slice(0, 80)}»`);
  return out;
}

/** Ключи токенов в исходнике (для тестов и отчётов) */
export const tokenKeys = (src: string) => [...src.matchAll(TOKEN_RE)].map((m) => m[1] as string);
