// Действия и строки «больше не продаётся» избранного и сравнения (20 §20.21, D91 п. 5) — чанк по делу, не в старте T29
// (D127 ≤ 14, ревью r3 perf P0-1): строки проданных — только когда они есть, «Сохранить себе» и «Отправить близким» —
// по клику. Тост — чанк core. TODO(core): D126 «острова не импортируют layout/frame/*» — тост событием, как goal и param
// (просьба в inbox/core.md, ревью final perf P2-5); до того — импорт чанка core (байтов не стоит: toast — свой чанк).
import { toast } from '../layout/frame/toast';
import { fav, type FavItem } from './store';
import { lotLabel } from './shared';
import type { Hrefs } from './slots';
import type { Loaded } from './data';
import type { Item } from '~/lib/catalog/view';
import type { ClientCatalog } from '~/types/catalog';

const $ = <T extends Element = HTMLElement>(root: ParentNode, sel: string) => root.querySelector<T>(sel) as T;

/** «Кв. 118, корп. 4 · Тихий затон» — `l` снимка ♡ (так пишет frame core) и строка проданной; ЖК вне каталога — без имени */
export function snapLabel(id: string, c: Pick<ClientCatalog, 'dict'>): string {
  const zk = c.dict.zk.find((z) => z[0] === id.slice(0, 2));
  return zk ? `${lotLabel(id)} · ${zk[3]}` : lotLabel(id);
}

/** Слаг планировки снимка ♡, если она есть в каталоге его ЖК: fp `{zhk}-{slug}` (зеркальная — с «-m») */
export function planOf(c: Pick<ClientCatalog, 'dict'>, x: Pick<FavItem, 'id' | 'fp'>): string | null {
  const zhk = x.id.slice(0, 2);
  const fp = x.fp?.replace(/-m$/, '');
  if (!fp?.startsWith(`${zhk}-`)) return null;
  return c.dict.fp.some((f) => f[0] === fp) ? fp.slice(zhk.length + 1) : null;
}

/**
 * Строки проданных: «Кв. 118, корп. 4 · Тихий затон — больше не продаётся» + ссылка + ✕. Планировка снимка — только
 * та, что есть в каталоге этого ЖК (dict.fp); иначе (снимок чужой версии, генплан, локация, чужой ЖК — url.plan() слаг не
 * сверяет) — планировки ЖК (T06), а не 404 (ревью core r2 spec); ЖК вне каталога — без ссылки. Ссылки — шаблоны SSR
 * (`Hrefs`, slots.ts) подстановкой здесь же: импорт карточки потянул бы её в граф сравнения (D127)
 */
export function goneRows(tpl: HTMLTemplateElement, xs: readonly FavItem[], d: Loaded, h: Hrefs, cmp = false): HTMLLIElement[] {
  return xs.map((x) => {
    const li = tpl.content.firstElementChild?.cloneNode(true) as HTMLLIElement;
    const zk = d.c.dict.zk.find((z) => z[0] === x.id.slice(0, 2));
    $(li, '.fav__g-t').textContent = (x.l ?? snapLabel(x.id, d.c)).replace(' · ', ' · ');
    const a = $<HTMLAnchorElement>(li, '.fav__g-a');
    const plan = zk ? planOf(d.c, x) : null;
    if (zk && plan) a.href = h.p.replace('{z}', zk[1]).replace('{s}', plan);
    else if (zk) {
      a.href = h.ps.replace('{z}', zk[1]);
      a.textContent = `Планировки ЖК «${zk[3]}»`;
    } else a.remove();
    const b = $<HTMLButtonElement>(li, '.fav__x');
    b.value = x.id;
    b.setAttribute('aria-label', `Убрать из ${cmp ? 'сравнения' : 'избранного'}: ${lotLabel(x.id).toLowerCase()}`);
    return li;
  });
}

/** Снимок по строке JSON (80 §80.12 `{id, t, p, l, fp}`) — для строки «больше не продаётся» после продажи */
export function snap(it: Item, d: Loaded, now = Date.now()): FavItem {
  const r = d.c.rows[it.i] ?? [];
  const fp = d.c.dict.fp[r[d.c.cols.indexOf('fp')] ?? -1]?.[0];
  return { id: it.id, t: now, p: it.price, l: snapLabel(it.id, d.c), ...(fp ? { fp } : {}) };
}

/** «Сохранить себе»: подборка по ссылке → fav.v1 (первая в ссылке — новейшая), со снимками; тост */
export function save(ids: readonly string[], d: Loaded) {
  const byId = new Map(d.items.map((it) => [it.id, it]));
  let full = false;
  for (const id of [...ids].reverse()) {
    const it = byId.get(id);
    full = fav.add(it ? snap(it, d) : { id, t: Date.now(), l: snapLabel(id, d.c) }) === 'full' || full;
  }
  toast(full ? 'В избранном уже 50 квартир — сохранили не все' : 'Подборка сохранена в избранное');
}

/** «Отправить близким»: Web Share, иначе копия ссылки (путь `/izbrannoe/?ids=…` ≤ 20 собирает вид — share.ts) */
export function share(path: string) {
  const href = new URL(path, location.href).href;
  if (navigator.share) void navigator.share({ title: document.title, url: href }).catch(() => {});
  else
    void navigator.clipboard?.writeText(href).then(
      () => toast('Ссылка на подборку скопирована'),
      () => toast('Не получилось скопировать ссылку'),
    );
}
