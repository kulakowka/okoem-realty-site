// Вид избранного <fav-list> (20 §20.21, D91 п. 5): fav.v1 → карточки из catalog.<hash>.json (клон
// <template id="tpl-lot-tile"> + статус и «Сравнить»), нет в JSON — строка из снимка «… — больше не продаётся» с ✕.
// Есть отметки — оболочка зовёт start() этого модуля сразу (без чанка fav.ts, ревью r3 perf P0-1), пусто — fav.ts.
// ♡ и «Сравнить» жмёт actions.ts core (data-act, store:change): снятое сердце не убирает карточку до ✕ или перезахода —
// отметку можно вернуть. Подборка по ссылке ?ids= — без хранилища, [Сохранить себе] переносит её в fav.v1; id лота
// ЖК, которого нет в каталоге, отбрасывается. Строки проданных и действия (сохранить, отправить) — fav-acts.ts: чанк
// по делу, в старт T29 не входит (ревью r3 perf P0-1).
import { load, type Loaded } from './data';
import { actName, cardNode, type CardCfg } from './cards';
import { buildingOf } from '~/lib/catalog/view';
import { pruneDz } from './dz-live';
import { cmp, fav, onStore, type FavItem } from './store';
import { t29, tabs } from './shared';
import { sharePath, sharedIds } from './share';
import type { ClientCatalog } from '~/types/catalog';

const $ = <T extends Element = HTMLElement>(root: ParentNode, sel: string) => root.querySelector<T>(sel) as T;
const acts = () => import('./fav-acts');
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

  let gen = 0; // перерисовка: строки проданных от прошлой не пишут поверх
  /** Список и Dz; строки проданных — чанком fav-acts, только если они есть (обещание — для фокуса после ✕) */
  function render(): Promise<void> {
    const d = data;
    if (!d) return Promise.resolve();
    const my = ++gen;
    const list = items();
    shown = new Set(list.map((x) => x.id));
    if (!list.length) {
      ol.replaceChildren();
      gone.replaceChildren();
      state('fav--empty');
      sync();
      return Promise.resolve();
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
    const lost = list.filter((x) => !byId.has(x.id));
    const rows = lost.length
      ? acts().then((m) => void (my === gen && gone.replaceChildren(...m.goneRows(tplGone, lost, d, cfg.h))))
      : Promise.resolve(gone.replaceChildren());
    // Dz списка — строки очередей отмеченных в продаже (20 §20.21)
    const dz = root.querySelector('.fav__legal [data-disclaimer="zhk"]');
    if (dz) pruneDz(dz, new Set(list.filter((x) => byId.has(x.id)).map((x) => cfg.q[buildingOf(x.id)] ?? '')));
    ol.dataset.state = 'ready';
    state('fav--list');
    sync();
    return rows;
  }

  async function fetchData(again = false) {
    const wait = setTimeout(() => root.classList.add('fav--wait'), 300); // скелетон — только при долгом ожидании
    try {
      data = await load(again, res);
      // подборка по ссылке: грамматика ids пускает любой ЖК из двух букв — лоты ЖК вне каталога отбрасываем
      if (link) link = known(link, data.c);
      void render();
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
      // фокус — на соседний ✕, иначе на «Сравнить выбранные» или «Выбрать квартиру» пустого списка
      void render().then(() => {
        const next = gone.querySelectorAll<HTMLElement>('.fav__x');
        (next[Math.min(k, next.length - 1)] ?? root.querySelector<HTMLElement>('.fav--list .fav__tools a, .fav__empty a'))?.focus();
      });
    } else if (b.classList.contains('fav__save') && data && link) {
      const [d, ids] = [data, link];
      link = null;
      history.replaceState(history.state, '', location.pathname);
      void acts().then((m) => {
        m.save(ids, d);
        void render();
      });
    } else if (b.classList.contains('fav__share')) {
      const path = sharePath(location.pathname, [...shown]);
      void acts().then((m) => m.share(path));
    } else if (b.classList.contains('fav__retry')) void fetchData(true);
  });
  // новые отметки (другая вкладка, сохранение) — перерисовать; снятые — оставить карточку, обновить счётчики
  onStore('fav.v1', () => (!link && fav.all().some((x) => !shown.has(x.id)) ? void render() : sync()));
  onStore('cmp.v1', sync);
  addEventListener('pageshow', (e) => e.persisted && void render());
  void fetchData(); // счётчики вкладок и «Пусто» — до загрузки этого модуля (shared.ts t29)
}

/** Старт <fav-list> с отметками или подборкой ?ids= (оболочка зовёт его вместо fav.ts) */
export const start = (root: HTMLElement) => t29(root, fav, 'fav.v1', !!sharedIds(location.search), () => Promise.resolve({ mount }));

/** id подборки — только лоты ЖК из каталога (dict.zk): чужие не рисуются и не сохраняются */
export const known = (ids: readonly string[], c: Pick<ClientCatalog, 'dict'>): string[] =>
  ids.filter((id) => c.dict.zk.some((z) => z[0] === id.slice(0, 2)));
