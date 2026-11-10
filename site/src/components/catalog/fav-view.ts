// Вид избранного <fav-list> (20 §20.21, D91 п. 5; ставит fav.ts, если есть что показать): fav.v1 → карточки из
// catalog.<hash>.json (клон <template id="tpl-lot-tile"> + статус и «Сравнить»), нет в JSON — строка из снимка
// «… — больше не продаётся» с ✕.
// ♡ и «Сравнить» жмёт actions.ts core (data-act): снятое сердце не убирает карточку до ✕ или перезахода — отметку
// можно вернуть. Подборка по ссылке ?ids= — без хранилища, [Сохранить себе] переносит её в fav.v1.
import { load, type Loaded } from './data';
import { actName, cardNode, type CardCfg } from './cards';
import { buildingOf } from '~/lib/catalog/view';
import { pruneDz } from './dz-live';
import { cmp, fav, onStore, type FavItem } from './store';
import { lotLabel, sharePath, sharedIds, tabs } from './shared';
import { toast } from '../layout/frame/toast';
import { url } from '~/lib/routes';
import type { Item } from '~/lib/catalog/view';
import type { ClientCatalog } from '~/types/catalog';

const $ = <T extends Element = HTMLElement>(root: ParentNode, sel: string) => root.querySelector<T>(sel) as T;
const idsOf = (l: { all(): { id: string }[] }) => new Set(l.all().map((x) => x.id));
const STATES = ['fav--list', 'fav--empty', 'fav--error'] as const;

export function mount(root: HTMLElement, res?: Promise<Response>) {
  const cfg = JSON.parse(root.dataset.json ?? '{}') as CardCfg;
  const ol = $<HTMLOListElement>(root, '.fav__list');
  const gone = $<HTMLUListElement>(root, '.fav__gone');
  const tplLot = $<HTMLTemplateElement>(root, '#tpl-lot-tile');
  const tplGone = $<HTMLTemplateElement>(root, '#tpl-fav-gone');
  const cmpN = $(root, '.fav__cmp-n');
  const cta = $(root, '.fav__cta button');
  let data: Loaded | null = null;
  let shown = new Set<string>();
  let link = sharedIds(location.search); // подборка по ссылке, пока не сохранили

  const state = (s: (typeof STATES)[number]) => {
    for (const c of STATES) root.classList.toggle(c, c === s);
    root.classList.toggle('fav--shared', !!link && s === 'fav--list');
  };
  const items = (): FavItem[] => {
    if (!link) return fav.all();
    const mine = new Map(fav.all().map((x) => [x.id, x]));
    return link.map((id) => mine.get(id) ?? { id, t: 0 });
  };
  /** Снимок по строке JSON: цена и планировка — для строки «больше не продаётся» после продажи */
  const snap = (it: Item, d: Loaded): FavItem => {
    const r = d.c.rows[it.i] ?? [];
    const fp = d.c.dict.fp[r[d.c.cols.indexOf('fp')] ?? -1]?.[0];
    return { id: it.id, t: Date.now(), p: it.price, ...(fp ? { fp } : {}) };
  };

  // счётчики, сердца и «Сравнить» по хранилищу, контекст записи на показ
  function sync() {
    tabs();
    // подборка по ссылке: на вкладке — её карточки, а не пустое своё избранное (ревью r1 design P2-11)
    if (link) for (const n of document.querySelectorAll<HTMLElement>('.fav-tab__n--fav')) n.textContent = String(shown.size);
    const pressed = { fav: idsOf(fav), cmp: idsOf(cmp) };
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-act="fav"], [data-act="cmp"]'))
      b.setAttribute('aria-pressed', String((b.dataset.act === 'fav' ? pressed.fav : pressed.cmp).has(b.dataset.lot ?? '')));
    const m = pressed.cmp.size;
    cmpN.textContent = m ? `· ${m}` : '';
    cta.dataset.ctx = JSON.stringify({ favorites: [...shown].slice(0, 50) });
  }

  function goneRow(x: FavItem, d: Loaded): HTMLLIElement {
    const li = tplGone.content.firstElementChild?.cloneNode(true) as HTMLLIElement;
    const zk = d.c.dict.zk.find((z) => z[0] === x.id.slice(0, 2));
    $(li, '.fav__g-t').textContent = x.l ?? `${lotLabel(x.id)}${zk ? `\u00a0· ${zk[3]}` : ''}`;
    const a = $<HTMLAnchorElement>(li, '.fav__g-a');
    // планировка снимка — только та, что есть в каталоге этого ЖК (dict.fp); иначе (снимок чужой версии, генплан,
    // локация, чужой ЖК — url.plan() слаг не сверяет) — планировки ЖК (T06), а не 404 (ревью core r2 spec)
    const plan = zk ? planOf(d.c, x) : null;
    if (zk && plan) a.href = url.plan({ zhk: zk[1], slug: plan });
    else if (zk) {
      a.href = url.plans({ slug: zk[1] });
      a.textContent = `Планировки ЖК «${zk[3]}»`;
    } else a.remove();
    const b = $<HTMLButtonElement>(li, '.fav__x');
    b.value = x.id;
    b.setAttribute('aria-label', `Убрать из избранного: ${lotLabel(x.id).toLowerCase()}`);
    return li;
  }

  function render() {
    const d = data;
    if (!d) return;
    const list = items();
    shown = new Set(list.map((x) => x.id));
    if (!list.length) {
      ol.replaceChildren();
      gone.replaceChildren();
      state('fav--empty');
      return sync();
    }
    const byId = new Map(d.items.map((it) => [it.id, it]));
    const pressed = { fav: idsOf(fav), cmp: idsOf(cmp) };
    ol.replaceChildren(
      ...list.flatMap((x) => {
        const it = byId.get(x.id);
        if (!it) return [];
        const li = cardNode(tplLot, d.c, it, cfg, pressed);
        $(li, '.fav__st').textContent = it.reserved ? 'Забронирована' : 'Свободна';
        const pick = $<HTMLButtonElement>(li, '.fav__pick');
        pick.dataset.lot = it.id;
        pick.setAttribute('aria-label', actName('cmp', it.id, it.kind === 'townhouse'));
        return [li];
      }),
    );
    gone.replaceChildren(...list.filter((x) => !byId.has(x.id)).map((x) => goneRow(x, d)));
    // Dz списка — строки очередей отмеченных в продаже (20 §20.21)
    const dz = root.querySelector('.fav__legal [data-disclaimer="zhk"]');
    if (dz) pruneDz(dz, new Set(list.filter((x) => byId.has(x.id)).map((x) => cfg.q[buildingOf(x.id)] ?? '')));
    ol.dataset.state = 'ready';
    state('fav--list');
    sync();
  }

  async function fetchData(again = false) {
    const wait = setTimeout(() => root.classList.add('fav--wait'), 300); // скелетон — только при долгом ожидании
    try {
      data = await load(again, res);
      render();
    } catch {
      state('fav--error');
    } finally {
      clearTimeout(wait);
      root.classList.remove('fav--wait');
    }
  }

  root.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!b) return;
    if (b.classList.contains('fav__x')) {
      const k = [...gone.querySelectorAll('.fav__x')].indexOf(b);
      fav.remove(b.value);
      document.dispatchEvent(new CustomEvent('param', { detail: { name: 'fav_remove', value: { lot: b.value } } })); // 80 §80.14
      if (link) link = link.filter((id) => id !== b.value);
      render();
      // фокус — на соседний ✕, иначе на «Сравнить выбранные» или «Выбрать квартиру» пустого списка
      const next = gone.querySelectorAll<HTMLElement>('.fav__x');
      (next[Math.min(k, next.length - 1)] ?? root.querySelector<HTMLElement>('.fav--list .fav__tools a, .fav__empty a'))?.focus();
    } else if (b.classList.contains('fav__save') && data) {
      const d = data;
      const byId = new Map(d.items.map((it) => [it.id, it]));
      let full = false;
      for (const id of [...(link ?? [])].reverse()) {
        const it = byId.get(id);
        full = fav.add(it ? snap(it, d) : { id, t: Date.now() }) === 'full' || full;
      }
      link = null;
      history.replaceState(history.state, '', location.pathname);
      render();
      toast(full ? 'В избранном уже 50 квартир — сохранили не все' : 'Подборка сохранена в избранное');
    } else if (b.classList.contains('fav__share')) {
      const href = new URL(sharePath(location.pathname, [...shown]), location.href).href;
      if (navigator.share) void navigator.share({ title: document.title, url: href }).catch(() => {});
      else
        void navigator.clipboard?.writeText(href).then(
          () => toast('Ссылка на подборку скопирована'),
          () => toast('Не получилось скопировать ссылку'),
        );
    } else if (b.classList.contains('fav__retry')) void fetchData(true);
  });
  // новые отметки (другая вкладка, сохранение) — перерисовать; снятые — оставить карточку, обновить счётчики
  onStore('fav.v1', () => (!link && fav.all().some((x) => !shown.has(x.id)) ? render() : sync()));
  onStore('cmp.v1', sync);
  // TODO(core): actions.ts пишет мимо store:change — синхронизация после его обработчика клика
  root.addEventListener('click', (e) => (e.target as Element).closest?.('[data-act]') && setTimeout(sync));
  addEventListener('pageshow', (e) => e.persisted && render());
  void fetchData(); // счётчики вкладок и «Пусто» — до загрузки этого модуля (shared.ts t29)
}

/** Слаг планировки снимка ♡, если она есть в каталоге его ЖК: fp `{zhk}-{slug}` (зеркальная — с «-m») */
export function planOf(c: Pick<ClientCatalog, 'dict'>, x: Pick<FavItem, 'id' | 'fp'>): string | null {
  const zhk = x.id.slice(0, 2);
  const fp = x.fp?.replace(/-m$/, '');
  if (!fp?.startsWith(`${zhk}-`)) return null;
  return c.dict.fp.some((f) => f[0] === fp) ? fp.slice(zhk.length + 1) : null;
}
