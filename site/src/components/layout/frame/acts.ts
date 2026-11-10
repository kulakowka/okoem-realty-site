// Отложенные действия [data-act] (§7.3 Е) — чанком по первому клику (L2 core ≤ 2,6 КБ br, D107): print · copy · share и
// снимок ♡. Окна транзиентной активации хватает: чанк ≈ 0,3 КБ с того же источника, share и clipboard — в той же активации.
import { toast } from './toast';

export interface FavItem {
  id: string;
  t: number;
  /** Цена при добавлении (80 §80.12) */
  p?: number;
  /** Планировка `{zhk}-{slug}`: у проданного строка T29 ведёт на T07 (подпись catalog строит из id и словаря ЖК) */
  fp?: string;
}

/** Снимок ♡ по карточке (её <article>, на странице лота — <main>): цена из [data-price], планировка из src плана */
export function snap(b: Element, id: string, t = Date.now()): FavItem {
  const c = b.closest('article, main');
  const p = +(c?.querySelector('[data-price]')?.textContent?.replace(/\D/g, '') || 0);
  const plan = c?.querySelector('img[src^="/plans/"], use[href^="/plans/"]');
  const fp = /\/plans\/(.+?)(?:-m)?\.svg/.exec(plan?.getAttribute('src') ?? plan?.getAttribute('href') ?? '')?.[1];
  return { id, t, ...(p ? { p } : {}), ...(fp ? { fp } : {}) };
}

/** ♡ добавлена (frame уже записал {id, t}): дописать снимок в fav.v1 и показать тост с [Открыть] (дубль ссылки шапки, 2.2.1) */
export function added(b: Element, id: string, href?: string | null) {
  try {
    const s = JSON.parse(localStorage.getItem('fav.v1') ?? '') as { items: FavItem[] };
    const i = s.items.findIndex((x) => x.id === id);
    if (i >= 0) {
      s.items[i] = snap(b, id, s.items[i]!.t);
      localStorage.setItem('fav.v1', JSON.stringify(s));
    }
  } catch {}
  if (href) toast('Добавлено в избранное', { href, label: 'Открыть' });
}

export function run(act: string) {
  if (act === 'print') return print();
  const url = location.href.split('#')[0] ?? location.href;
  if (act === 'share' && navigator.share) void navigator.share({ url, title: document.title }).catch(() => {});
  else if (act === 'share' || act === 'copy')
    void navigator.clipboard?.writeText(url).then(
      () => toast('Ссылка скопирована'),
      () => toast('Не получилось скопировать ссылку'),
    );
}
