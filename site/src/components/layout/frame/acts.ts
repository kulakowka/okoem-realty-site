// Отложенные действия [data-act] (§7.3 Е) — чанком по первому клику (L2 core ≤ 2,6 КБ br, D107): print · copy · share и
// снимок ♡. Окна транзиентной активации хватает: чанк ≈ 0,4 КБ с того же источника, share и clipboard — в той же активации.
import { PLAN_RE } from '~/lib/routes';
import { toast } from './toast';

/** Элемент fav.v1 (80 §80.12; = FavItem lib/storage.ts convert) */
export interface FavItem {
  id: string;
  t: number;
  /** Цена при добавлении */
  p?: number;
  /** «Кв. 118, корп. 4 · Тихий затон» — строка проданного на T29 */
  l?: string;
  /** Планировка `{zhk}-{slug}` (dict.fp): у проданного строка T29 ведёт на T07 */
  fp?: string;
}

/** Имена ЖК по префиксу id лота — для `l`; совпадает с ZHK каркаса (acts.test.ts) */
export const ZHK_NAMES: Readonly<Record<string, string>> = {
  tz: 'Тихий затон',
  oy: 'Ольховый яр',
  vl: 'Высокий луг',
  sl: 'Старые липы',
  sg: 'Сосновая гряда',
};

/** `l` снимка: «Кв. 118, корп. 4 · Тихий затон», «Таунхаус 1, блок 2 · Сосновая гряда»; не id лота — undefined */
export function lotLine(id: string): string | undefined {
  const m = /^([a-z]{2})-([kt])(\d+)-(\d+)$/.exec(id);
  if (!m) return;
  const head = m[2] === 't' ? `Таунхаус ${m[4]}, блок ${m[3]}` : `Кв. ${m[4]}, корп. ${m[3]}`;
  const zhk = ZHK_NAMES[m[1]!];
  return zhk ? `${head} · ${zhk}` : head;
}

/**
 * Планировка лота `{zhk}-{slug}` по разметке: план карточки `/plans/{zhk}-{slug}(-m).svg` (img или <use>), иначе ссылка
 * на свою T07 (`/zhk/{slug}/planirovki/{plan}/`, на лоте — «Все такие квартиры»). Генплан, локация и чужой ЖК —
 * мимо (ревью core r2: на T08 первым в <main> стоит файл генплана)
 */
export function planOf(c: ParentNode | null | undefined, zhk: string): string | undefined {
  if (!c) return;
  const ok = (s: string | undefined) => (s && PLAN_RE.test(s) ? `${zhk}-${s}` : undefined);
  for (const n of c.querySelectorAll('img[src^="/plans/"], use[href^="/plans/"]')) {
    const f = /^\/plans\/([a-z]{2})-(.+?)(?:-m)?\.svg(?:#|$)/.exec(n.getAttribute('src') ?? n.getAttribute('href') ?? '');
    if (f?.[1] === zhk && ok(f[2])) return ok(f[2]);
  }
  for (const a of c.querySelectorAll('a[href*="/planirovki/"]')) {
    const s = ok(/^\/zhk\/[^/]+\/planirovki\/([^/]+)\/$/.exec(a.getAttribute('href') ?? '')?.[1]);
    if (s) return s;
  }
}

/** Снимок ♡ {id, t, p, l, fp} по карточке: <article>, превью ячейки (popover) или — на лоте — <main> */
export function snap(b: Element, id: string, t = Date.now()): FavItem {
  const c = b.closest('article, [popover], main');
  const p = +(c?.querySelector('[data-price]')?.textContent?.replace(/\D/g, '') || 0);
  const l = lotLine(id);
  const fp = planOf(c, id.slice(0, 2));
  return { id, t, ...(p ? { p } : {}), ...(l ? { l } : {}), ...(fp ? { fp } : {}) };
}

/** Тост ♡ с [Открыть] → /izbrannoe/ (дубль ссылки шапки, 2.2.1) */
export function added(href?: string | null) {
  if (href) toast('Добавлено в избранное', { href, label: 'Открыть' });
}

export function run(act: string) {
  if (act === 'print') return print();
  const url = location.href.split('#')[0] ?? location.href;
  if (act === 'share' && navigator.share) void navigator.share({ url, title: document.title }).catch(() => {});
  // без navigator.share — копия и [ВКонтакте] в тосте (20 §20.10.4 «Скопировать ссылку · ВКонтакте»; ревью r1, lot)
  else if (act === 'share' || act === 'copy')
    void navigator.clipboard?.writeText(url).then(
      () =>
        toast(
          'Ссылка скопирована',
          act === 'share' ? { href: 'https://vk.com/share.php?url=' + encodeURIComponent(url), label: 'ВКонтакте' } : undefined,
        ),
      () => toast('Не получилось скопировать ссылку'),
    );
}
