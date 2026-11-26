// [data-act] (§7.3 Е): fav · cmp · share · copy · print; счётчики ♡ ⇄ в шапке и баре; pageshow.persisted — пересчёт.
// Формат хранилища — 80 §80.12: `{v:1, items:[{id, t, …}]}`, новые первыми, ≤ 50 / 4; старый массив id читается;
// запись шлёт `store:change` (его слушают <fav-list> и <lot-filter>), чужая вкладка — `storage`. Запись не удалась —
// <html data-store="0"> и состояние в памяти вкладки (♡ нажимается, счётчики скрыты).
// Снимок ♡ {p, l, fp} и print · copy · share — чанком acts по клику, тост — параллельно ему (один RTT, D107).
// [data-carry] — фильтр в query ссылки.
// Ключи и формат = fav/cmp из lib/storage.ts convert: после его синка в main писатель переходит на них (заметки core).
import type { FavItem } from './acts';

const acts = () => import('./acts');
const toastMod = () => import('./toast');
const toast = (...a: Parameters<typeof import('./toast').toast>) => void toastMod().then((m) => m.toast(...a));

const KEYS = { fav: 'fav.v1', cmp: 'cmp.v1' } as const;
const LIMIT = { fav: 50, cmp: 4 } as const;
type Kind = keyof typeof KEYS;
type Item = FavItem;

/** Состояние, которое не удалось записать (приватный режим, квота): читается вместо хранилища */
const mem: Partial<Record<Kind, Item[]>> = {};

const read = (k: Kind): Item[] => {
  const m = mem[k];
  if (m) return m;
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEYS[k]) ?? 'null');
    if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string').map((id) => ({ id, t: 0 })); // до v1
    const items = (v as { v?: number; items?: unknown } | null)?.v === 1 ? (v as { items: unknown }).items : [];
    return Array.isArray(items) ? items.filter((x): x is Item => typeof (x as Item | null)?.id === 'string') : [];
  } catch {
    return [];
  }
};
const write = (k: Kind, items: Item[]) => {
  try {
    localStorage.setItem(KEYS[k], JSON.stringify({ v: 1, items }));
    delete mem[k];
  } catch {
    mem[k] = items;
    document.documentElement.dataset.store = '0'; // хранилище недоступно (80 §80.12)
  }
  dispatchEvent(new CustomEvent('store:change', { detail: { key: KEYS[k] } }));
};

/** Счётчики «♡ {n}» и «⇄ {n}»: при 0 — без числа */
function counts() {
  for (const k of ['fav', 'cmp'] as Kind[]) {
    const n = read(k).length;
    document.querySelectorAll<HTMLElement>(`.hdr__n--${k}, .bar__n--${k}`).forEach((el) => {
      el.textContent = n ? String(n) : '';
      el.hidden = !n;
    });
  }
  document.querySelectorAll<HTMLButtonElement>('[data-act="fav"],[data-act="cmp"]').forEach((b) => {
    const k = b.dataset.act as Kind;
    b.setAttribute('aria-pressed', String(read(k).some((x) => x.id === b.dataset.lot)));
  });
}

/** M24 (40 §40.7.5): pop — от клика, не от состояния (восстановленные из хранилища ♡ не «прыгают») */
const pop = (els: Iterable<Element>) => {
  if (!matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
  for (const el of els) {
    el.classList.add('is-pop');
    el.addEventListener('animationend', () => el.classList.remove('is-pop'), { once: true });
  }
};

/** Тексты 20 §20.21: предел сравнения; ♡ — тост с [Открыть] (дубль ссылки шапки, 2.2.1) */
const FULL = { fav: 'В избранном уже 50 квартир. Уберите одну', cmp: 'В сравнении уже 4 квартиры. Уберите одну' } as const;

function toggle(k: Kind, id: string, b: HTMLElement) {
  const items = read(k);
  const was = items.some((x) => x.id === id);
  if (!was && items.length >= LIMIT[k]) return toast(FULL[k]);
  write(k, was ? items.filter((x) => x.id !== id) : [{ id, t: Date.now() }, ...items]);
  // параметр визита (80 §80.14): fav_add · fav_remove · cmp_add — Метрика convert слушает `param`
  const name = k === 'fav' ? (was ? 'fav_remove' : 'fav_add') : was ? '' : 'cmp_add';
  if (name) document.dispatchEvent(new CustomEvent('param', { detail: { name, value: { lot: id } } }));
  if (was) return;
  pop([b, ...document.querySelectorAll(`.hdr__n--${k}, .bar__n--${k}`)]);
  if (k !== 'fav') return;
  // снимок ♡ и тост с [Открыть] → ♡ шапки (/izbrannoe/): чанки acts и toast — параллельно
  void Promise.all([acts(), toastMod()]).then(([m]) => {
    const list = read('fav');
    if (list.some((x) => x.id === id))
      write(
        'fav',
        list.map((x) => (x.id === id ? m.snap(b, id, x.t) : x)),
      );
    m.added(document.querySelector('.hdr__n--fav')?.closest('a')?.getAttribute('href'));
  });
}

/**
 * [data-carry] (20 §20.0 п. 5, §20.8.3, 50 §50.2 п. 1): SSR-ссылка — на чистый путь (`[param-href]`), фильтр
 * `{"korpus":"4"}` дописывается в query в момент перехода — L0 ставит html.q, выдача рисует его с первой отрисовки.
 * href меняется до действия по умолчанию: работает и обычный клик, и в новой вкладке (Ctrl/⌘, средняя кнопка)
 */
function carry(e: Event) {
  const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[data-carry]');
  if (!a || a.search) return;
  try {
    const q = Object.entries(JSON.parse(a.dataset.carry ?? '') as Record<string, unknown>).map(([k, v]) => [k, String(v)]);
    a.search = new URLSearchParams(q).toString().replace(/%2C/g, ',');
  } catch {}
}

export function initActions() {
  document.addEventListener('click', carry, true);
  document.addEventListener('auxclick', carry, true);
  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest?.<HTMLElement>('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if ((act === 'fav' || act === 'cmp') && b.dataset.lot) toggle(act, b.dataset.lot, b);
    else if (act) void Promise.all([acts(), act !== 'print' && toastMod()]).then(([m]) => m.run(act)); // print · copy · share
  });
  // тост событием (D126: острова не импортируют layout/frame/*): detail — { text, link?: { href, label } }
  document.addEventListener('toast', (e) => {
    const d = (e as CustomEvent<{ text?: string; link?: { href: string; label: string } }>).detail;
    if (d?.text) toast(d.text, d.link);
  });
  addEventListener('pageshow', (e) => e.persisted && counts());
  addEventListener('store:change', counts);
  addEventListener('storage', (e) => (e.key === KEYS.fav || e.key === KEYS.cmp) && counts());
  counts();
}
