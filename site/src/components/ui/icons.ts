// Спрайт иконок (30 §30.15, D77): внешний /_astro/icons.<hash>.svg (immutable) + 5 символов 1Э инлайн в шапке.
// TODO(media): src/assets/media/icons.svg (95 символов, build-icons.mjs) — до него временный спрайт core ./stub/icons.svg.
import stubUrl from './stub/icons.svg?url';
import stubRaw from './stub/icons.svg?raw';
import wordmarkRaw from './brand/wordmark.svg?raw';

const pick = <T>(m: Record<string, T>) => Object.values(m)[0];
const mediaUrl = pick(import.meta.glob<string>('/src/assets/media/icons.svg', { eager: true, query: '?url', import: 'default' }));
const mediaRaw = pick(import.meta.glob<string>('/src/assets/media/icons.svg', { eager: true, query: '?raw', import: 'default' }));

export const SPRITE_URL: string = mediaUrl ?? stubUrl;
const RAW: string = mediaRaw ?? stubRaw;

/** Символы спрайта по id без префикса `i-` */
const SYMBOLS = new Map([...RAW.matchAll(/<symbol id="i-([a-z0-9-]+)"[\s\S]*?<\/symbol>/g)].map((m) => [m[1] as string, m[0]]));
export const hasIcon = (name: string) => SYMBOLS.has(name);

/** Инлайн в 1Э (D77): ☎ ♡ ≡ ✕ ▶ */
export const INLINE = ['phone', 'heart', 'menu', 'x', 'play'] as const;
const isInline = (name: string): boolean => (INLINE as readonly string[]).includes(name);

export function iconHref(name: string): string {
  if (!hasIcon(name)) throw new Error(`[icon-set] нет иконки «${name}» в спрайте`);
  return isInline(name) ? `#i-${name}` : `${SPRITE_URL}#i-${name}`;
}

/** Вордмарк как символ спрайта: шапка и футер ссылаются на него через <use> (≤ 2 КБ, currentColor) */
const wordmark = (() => {
  const m = /<svg[^>]*viewBox="([^"]+)"[^>]*>([\s\S]*)<\/svg>/.exec(wordmarkRaw);
  if (!m) throw new Error('brand/wordmark.svg: нет viewBox');
  return { viewBox: m[1] as string, body: (m[2] as string).trim() };
})();

/** Скрытый инлайн-спрайт шапки: 5 символов 1Э + вордмарк; fill корневого <svg> файла — на <symbol>, иначе пути
 *  чёрные и в футере на pine-950 бренда не видно (ревью дизайна P1-1) */
export const inlineSprite = () =>
  `${INLINE.map((n) => SYMBOLS.get(n)).join('')}<symbol id="brand-wordmark" viewBox="${wordmark.viewBox}" fill="currentColor">${wordmark.body}</symbol>`;
