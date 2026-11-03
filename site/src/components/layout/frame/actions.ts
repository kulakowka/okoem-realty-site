// [data-act] (§7.3 Е): fav · cmp · share · copy · print; счётчики ♡ ⇄ в шапке и баре; pageshow.persisted — пересчёт.
// TODO(convert): хранилище — lib/storage.ts (ключи 03 §12, fav.v1 ≤ 50); до него — localStorage с try/catch.
import { toast } from './toast';

const KEYS = { fav: 'fav.v1', cmp: 'cmp.v1' } as const;
const LIMIT = { fav: 50, cmp: 4 } as const;
type Kind = keyof typeof KEYS;

const read = (k: Kind): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEYS[k]) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
};
const write = (k: Kind, ids: string[]) => {
  try {
    localStorage.setItem(KEYS[k], JSON.stringify(ids));
  } catch {
    document.documentElement.dataset.store = '0'; // хранилище недоступно (80 §80.12)
  }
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
    b.setAttribute('aria-pressed', String(read(k).includes(b.dataset.lot ?? '')));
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

function toggle(k: Kind, id: string, b: HTMLElement) {
  const ids = read(k);
  const i = ids.indexOf(id);
  if (i >= 0) ids.splice(i, 1);
  else if (ids.length >= LIMIT[k]) return toast(k === 'cmp' ? 'Сравнить можно до 4 квартир' : 'В избранном уже 50 квартир');
  else ids.push(id);
  write(k, ids);
  counts();
  if (i < 0) pop([b, ...document.querySelectorAll(`.hdr__n--${k}, .bar__n--${k}`)]);
}

export function initActions() {
  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest?.<HTMLElement>('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if ((act === 'fav' || act === 'cmp') && b.dataset.lot) toggle(act, b.dataset.lot, b);
    else if (act === 'print') print();
    else if (act === 'copy' || act === 'share') {
      const url = location.href.split('#')[0] ?? location.href;
      if (act === 'share' && navigator.share) void navigator.share({ url, title: document.title }).catch(() => {});
      else
        void navigator.clipboard?.writeText(url).then(
          () => toast('Ссылка скопирована'),
          () => toast('Не получилось скопировать ссылку'),
        );
    }
  });
  addEventListener('pageshow', (e) => e.persisted && counts());
  counts();
}
