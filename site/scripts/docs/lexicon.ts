// Лексика PDF-образцов — предпроверка data до гейтов qa-gates (`lint-ads`, `lint-content`, `pdf-check`): правила
// 70 §70.8 (AD_RE + белый список) и 70 §70.9 (`[ban]`, `[ctx]`, `[d37]`, `[latin]`, `[caps]`, `[bang]`, `[yo]`) дословно.
// Нормализация — как у гейтов: NFC, без U+2060 и U+00AD, U+00A0 и U+202F → пробел.

const B = String.raw`(?<![\p{L}\d])`;
const E = String.raw`(?![\p{L}\d])`;
const N = String.raw`\d+(?:[.,]\d+)?(?:\s?[–—-]\s?\d+(?:[.,]\d+)?)?`;
export const AD_RE = new RegExp(
  [
    String.raw`₽\s?\/\s?мес`,
    String.raw`(?:тыс\.?|млн)\s?₽?\s?(?:\/|в)\s?мес`,
    String.raw`в\s+месяц`,
    String.raw`ежемесячн\p{L}*\s+плат`,
    String.raw`плат[её]ж\p{L}*\s+(?:от|—|–|-|:)?\s*\d`,
    B + String.raw`(?:ипотек\p{L}*|под|от|ставк\p{L}*)\s*[—–:-]?\s*` + N + String.raw`\s?%`,
    String.raw`%\s*годовых`,
    String.raw`взнос\p{L}*\s*[—–:-]?\s*(?:от\s+)?\d`,
    B + String.raw`ПВ(?![\p{L}\d])`,
    String.raw`без\s+(?:первоначальн\p{L}*\s+)?взнос\p{L}*`,
    String.raw`полн\p{L}*\s+стоимост\p{L}*\s+кредит\p{L}*(?:\s*\(займа\))?\s*[—–:-]?\s*(?:от\s+)?\d`,
    B + String.raw`ПСК(?![\p{L}\d])\s*[—–:-]?\s*(?:от\s+)?\d`,
    String.raw`(?:срок|сумм)\p{L}*\s+кредит\p{L}*\s*[—–:-]?\s*(?:до\s+|от\s+)?\d`,
    String.raw`лимит\p{L}*(?:\s+семейн\p{L}*)?(?:\s+ипотек\p{L}*)?\s*[—–:-]?\s*(?:до\s+)?\d`,
  ].join('|'),
  'giu',
);
export const AD_WHITELIST = [
  /ключев\p{L}*\s+ставк\p{L}*(?:\s+ЦБ)?\s*[—–:-]?\s*\d+(?:[.,]\d+)?\s?%/giu,
  /1\/300\s+(?:ключев\p{L}*\s+)?ставк\p{L}*/giu,
  /₽\/м²\s+в\s+месяц/giu,
  /раз\s+в\s+месяц/giu,
  /НДФЛ[^.]{0,40}\d+[–-]\d+\s?%/giu,
];

const words = (xs: string[]) => new RegExp(`${B}(?:${xs.join('|')})${E}`, 'giu');
const stems = (xs: string[]) => new RegExp(`${B}(?:${xs.join('|')})`, 'giu');
/** Правила lint-content 70 §70.9 для текста PDF (полная и узкая области совпадают) */
export const CONTENT_RULES: readonly [id: string, re: RegExp][] = [
  [
    'ban',
    stems([
      String.raw`лучш\p{L}*`,
      'уникальн',
      'элитн',
      'престижн',
      'эксклюзивн',
      'идеальн',
      'роскошн',
      'единственн',
      'доходност',
      'окупаем',
      'гарантиру',
      'гарантированн',
      'сдадим',
      'успе(?:й|йте)',
    ]),
  ],
  [
    'ban',
    words([
      'сам(?:ый|ая|ое|ые|ого|ой|ому|ую|ым|ыми|ых)',
      'без переплат',
      'без удорожани',
      String.raw`в шаговой доступности`,
      'экологически чист',
      'в подарок',
      String.raw`одобрени\p{L}*\s+100\s?%`,
      String.raw`цен\p{L}*\s+(?:раст|выраст)`,
      'вид навсегда',
      String.raw`осталось\s+\d`,
    ]),
  ],
  ['ban', /(?<![\d,.])0\s?%/gu],
  ['ctx', new RegExp(String.raw`${B}(?:перв\p{L}*|№\s?1|лидер\p{L}*)\s+(?:застройщик|девелопер|по\s|в\s|среди)`, 'giu')],
  ['ctx', new RegExp(String.raw`${B}скидк\p{L}*\s+до\s+\d`, 'giu')],
  ['d37', words(['лобби', 'шоурум', 'лаунж', 'коммьюнити', 'сторадж', 'ресепшен', 'смарт', 'вью', 'велнес', 'спа', 'SMS', 'e-mail'])],
  ['yo', /Окоем/gu],
  ['bang', /!/gu],
];
const CAPS_OK = new Set(['ЕИСЖС', 'ЕГРЮЛ', 'СНИЛС', 'ОКТМО']);
const LATIN_OK = /^(?:[IVX]{1,4}|MAX|IT|PDF|VK|cookie|Telegram|Firebase|Google|LLC|Higgsfield|Astro|WCAG|AA|VoiceOver|iOS|axe)$/;

export const normalize = (s: string) => s.normalize('NFC').replace(/[⁠­]/g, '').replace(/[  ]/g, ' ');

/** Нарушения лексики: «[правило] фрагмент» */
export function lexicon(text: string): string[] {
  const s = normalize(text);
  const out: string[] = [];
  let ad = s;
  for (const w of AD_WHITELIST) ad = ad.replace(w, (m) => ' '.repeat(m.length));
  for (const m of ad.matchAll(AD_RE)) out.push(`[lint-ads] ${m[0]}`);
  for (const [id, re] of CONTENT_RULES) for (const m of s.matchAll(re)) out.push(`[${id}] ${m[0]}`);
  // URL, почта и домены — не латиница текста
  const plain = s.replace(/https?:\/\/\S+|[\w.+-]+@[\w.-]+|\b[\w-]+(?:\.[\w-]+)+\b/g, ' ');
  for (const m of plain.matchAll(/[A-Za-z]{2,}/g)) if (!LATIN_OK.test(m[0])) out.push(`[latin] ${m[0]}`);
  for (const m of plain.matchAll(/\p{Lu}{5,}/gu)) if (!CAPS_OK.has(m[0])) out.push(`[caps] ${m[0]}`);
  return out;
}
