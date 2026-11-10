// Правила 70 §70.8–70.9 по видимому тексту — подмножество lint-content и lint-ads qa-gates для самопроверки исходников
// зоны content в тестах (content.test.ts, legal.test.ts): запрет-лист, условия кредита вне [data-ad], латиница, «!»,
// капс, «Окоём». Гейты qa-gates идут по dist; здесь — те же правила до сборки. Голый Node.
export const B = String.raw`(?<![\p{L}\d])`;
export const E = String.raw`(?![\p{L}\d])`;
export const BAN = new RegExp(
  [
    B +
      String.raw`(?:лучш|уникальн|элитн|престижн|эксклюзивн|идеальн|роскошн|единственн|доходност|окупаем|гарантиру|гарантированн|сдадим|успей)`,
    B + String.raw`сам(?:ый|ая|ое|ые|ого|ой|ому|ую|ым|ыми|ых)` + E,
    String.raw`без переплат|без удорожани|в шаговой доступности|экологически чист|в подарок|вид навсегда`,
    String.raw`(?<![\d,.])0\s?%|осталось\s+\d|цен\p{L}*\s+(?:раст|выраст)`,
    String.raw`(?:перв\p{L}*|№\s?1|лидер\p{L}*)\s+(?:застройщик|девелопер)`,
    B + String.raw`(?:лобби|шоурум|лаунж|коммьюнити|сторадж|ресепшен|смарт|вью|велнес|спа)` + E,
  ].join('|'),
  'iu',
);
export const N = String.raw`\d+(?:[.,]\d+)?(?:\s?[–—-]\s?\d+(?:[.,]\d+)?)?`;
export const AD_RE = new RegExp(
  [
    String.raw`₽\s?\/\s?мес`,
    String.raw`(?:тыс\.?|млн)\s?₽?\s?(?:\/|в)\s?мес`,
    String.raw`(?<!раз\s)в\s+месяц`,
    String.raw`ежемесячн\p{L}*\s+плат`,
    String.raw`плат[её]ж\p{L}*\s+(?:от|—|–|-|:)?\s*\d`,
    B + String.raw`(?:ипотек\p{L}*|под|от|ставк\p{L}*)\s*[—–:-]?\s*` + N + String.raw`\s?%`,
    String.raw`%\s*годовых`,
    String.raw`взнос\p{L}*\s*[—–:-]?\s*(?:от\s+)?\d`,
    B + String.raw`ПВ(?![\p{L}\d])`,
    String.raw`без\s+(?:первоначальн\p{L}*\s+)?взнос\p{L}*`,
    B + String.raw`ПСК(?![\p{L}\d])\s*[—–:-]?\s*(?:от\s+)?\d`,
    String.raw`(?:срок|сумм)\p{L}*\s+кредит\p{L}*\s*[—–:-]?\s*(?:до\s+|от\s+)?\d`,
    String.raw`лимит\p{L}*(?:\s+семейн\p{L}*)?(?:\s+ипотек\p{L}*)?\s*[—–:-]?\s*(?:до\s+)?\d`,
  ].join('|'),
  'iu',
);
/**
 * Латиница вне разрешённого (70 §70.9 [latin]): почта и домены — да, слова — нет. IP — из финальных текстов 70
 * §70.12.1 и §70.14.3 («получает IP-адрес»): в списке [latin] его нет — вопрос к core и qa-gates (docs/zones/content.md).
 * `pending` — слова из данных, ждущие решения ядра (CRM в `company.processors`).
 */
export const latinWords = (text: string, pending: readonly string[] = []) =>
  (
    text
      .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '')
      .replace(/\b[\w.-]+\.(?:ru|рф|example)\b/g, '')
      .replace(/Google LLC/g, '')
      .match(/[A-Za-z]{2,}/g) ?? []
  ).filter(
    (w) =>
      !/^(?:MAX|IT|PDF|VK|Telegram|Firebase|Higgsfield|Astro|WCAG|AA|VoiceOver|iOS|axe|cookies?|Cookies?|IP|[IVX]{1,4})$/.test(w) &&
      !pending.includes(w),
  );
export const norm = (s: string) =>
  s
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/[\u2011]/g, '-')
    .replace(/\u2060/g, '');

/** Тариф УК «₽/м² в месяц» и «раз в месяц» — не условия кредита (как lint-ads qa-gates) */
export const adFree = (t: string) => t.replace(/₽\/м²\s+в\s+месяц|раз\s+в\s+месяц/gu, '');

export interface LintOptions {
  /** Статья журнала: «элитн…» можно (Г4 объясняет термин, как в lint-content qa-gates) */
  guide?: boolean;
  /** Латиница из данных до решения ядра (latinWords) */
  pending?: readonly string[];
}
/** Нарушения правил в тексте: [правило, найденное] */
export function violations(text: string, o: LintOptions = {}): string[] {
  const t = norm(text);
  const out: string[] = [];
  const ban = BAN.exec(o.guide ? t.replace(/элитн\p{L}*/giu, '') : t)?.[0];
  if (ban) out.push(`[ban] ${ban}`);
  const ad = AD_RE.exec(adFree(t))?.[0];
  if (ad) out.push(`[ad] ${ad}`);
  for (const w of latinWords(t, o.pending)) out.push(`[latin] ${w}`);
  if (t.includes('!')) out.push('[bang] !');
  for (const w of t.match(/\p{Lu}{5,}/gu)?.filter((x) => !['ЕИСЖС', 'ЕГРЮЛ', 'СНИЛС'].includes(x)) ?? []) out.push(`[caps] ${w}`);
  if (/Окоем/.test(t)) out.push('[yo] Окоем');
  return out;
}

/**
 * Кавычки видимого текста (70 §70.17): «ёлочки» снаружи, „лапки“ внутри, каждая открытая закрыта. Ошибка — строка
 * с местом: незакрытая «, лишняя », „ вне ёлочек, « внутри «.
 */
export function quoteErrors(text: string): string[] {
  const out: string[] = [];
  const stack: string[] = [];
  const at = (i: number) => `«…${text.slice(Math.max(0, i - 24), i + 24)}…»`;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '«') {
      if (stack.includes('«')) out.push(`[quote] « внутри «…»: ${at(i)}`);
      stack.push(c);
    } else if (c === '„') {
      if (stack.at(-1) !== '«') out.push(`[quote] „ вне «…»: ${at(i)}`);
      stack.push(c);
    } else if (c === '»' || c === '“') {
      const open = c === '»' ? '«' : '„';
      if (stack.at(-1) !== open) out.push(`[quote] лишняя ${c}: ${at(i)}`);
      else stack.pop();
    }
  }
  if (stack.length) out.push(`[quote] не закрыто ${stack.join('')}: ${at(text.length)}`);
  return out;
}

/** Висячие в видимой строке (70 §70.17): короткое слово перед обычным пробелом, обычный пробел перед тире */
const SHORT = /(?:^|[\s«„(])((?:в|и|с|к|о|у|а|на|по|за|из|до|от|для|под|не|без|при|об|во|со|ко|но) )(?=\S)/iu;
export function hangErrors(text: string): string[] {
  const out: string[] = [];
  const short = SHORT.exec(text)?.[1];
  if (short) out.push(`[nbsp] после «${short.trim()}» — обычный пробел`);
  if (/ [—–]/.test(text)) out.push('[nbsp] перед тире — обычный пробел');
  return out;
}

/**
 * Поле таблицы-карточки шире своего столбца (md.ts, prose__table.css): < 42rem значения стоят столбцами от 8.5rem
 * (136 px — ≈ 18 знаков кеглем 14), а неразрывный кусок значения (U+00A0 и U+2011 типографа) не переносится и уходит за
 * край карточки — на 320 страница шире окна. Таблицы «название — значение» (2 столбца) и `--long` — в один столбец
 */
export function cardCellErrors(html: string, max = 18): string[] {
  const out: string[] = [];
  for (const [, cls, table] of html.matchAll(/<div class="(prose__table[^"]*)">([\s\S]*?)<\/table>/g)) {
    if (cls?.includes('prose__table--long') || !table?.includes('prose__lbl')) continue;
    for (const [, cell] of table.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)) {
      const value = (cell ?? '').replace(/<span class="prose__lbl"[^>]*>[\s\S]*?<\/span>/, '').replace(/<[^>]+>/g, '');
      for (const run of value.split(/[ \n]+/))
        if ([...run].length > max) out.push(`[card] «${run}» — ${[...run].length} знаков без переноса`);
    }
  }
  return out;
}
