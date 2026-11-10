// Хранилища браузера (80 §80.12, 70 §70.10.6; порт storage.ts «Сажени» 🔧): всё в try/catch — приватный режим, запрет
// cookie, превью работают и без них. Запись не удалась → <html data-store="0"> (счётчики ♡ ⇄ скрыты), состояние —
// в памяти вкладки. ПДн — только sessionStorage (`form:*`), в localStorage и URL их нет. Реестр STORAGE — источник
// таблиц cookie-документа (content) и гейта [storage-registry] (qa-gates): каждый ключ setItem в dist — здесь.

export interface StorageEntry {
  key: string;
  area: 'local' | 'session';
  purpose: string;
  /** Срок, текстом для cookie-документа */
  ttl: string;
  /** Необходимое (без согласия); attr.v1 — нет (D87) */
  necessary: boolean;
}

/** Реестр ключей (70 §70.10.6); ключи других зон вносит convert по их просьбе (inbox) */
export const STORAGE: readonly StorageEntry[] = [
  { key: 'fav.v1', area: 'local', purpose: 'Избранные квартиры (до 50)', ttl: 'до удаления', necessary: true },
  { key: 'cmp.v1', area: 'local', purpose: 'Квартиры для сравнения (до 4)', ttl: 'до удаления', necessary: true },
  { key: 'catalog.last', area: 'local', purpose: 'Последний фильтр каталога', ttl: 'до удаления', necessary: true },
  { key: 'quiz.v1', area: 'local', purpose: 'Ответы подбора квартиры', ttl: '30 дней', necessary: true },
  { key: 'consent.v1', area: 'local', purpose: 'Выбор в баннере cookie', ttl: '12 месяцев', necessary: true },
  {
    key: 'attr.v1',
    area: 'local',
    purpose: 'Источник перехода: метки кампании, страница входа, сайт-источник',
    ttl: '90 дней',
    necessary: false,
  },
  { key: 'form:contact', area: 'session', purpose: 'Имя и телефон для следующей заявки', ttl: 'до закрытия вкладки', necessary: true },
  { key: 'form:draft', area: 'session', purpose: 'Черновик формы до отправки', ttl: 'до закрытия вкладки', necessary: true },
  { key: 'msg:code', area: 'session', purpose: 'Код обращения в мессенджере', ttl: 'до закрытия вкладки', necessary: true },
  { key: 'carry', area: 'session', purpose: 'Фильтр при переходе между страницами каталога', ttl: 'до закрытия вкладки', necessary: true },
  {
    key: 'catalog.reload',
    area: 'session',
    purpose: 'Однократная перезагрузка после обновления каталога',
    ttl: 'до закрытия вкладки',
    necessary: true,
  },
];
export type StorageKey = (typeof STORAGE)[number]['key'];

const mem = new Map<string, unknown>();
const area = (s: 'local' | 'session'): Storage | null => {
  try {
    return s === 'local' ? localStorage : sessionStorage;
  } catch {
    return null;
  }
};
const failed = () => {
  try {
    document.documentElement.dataset.store = '0';
  } catch {}
};
const changed = (key: string) => {
  try {
    dispatchEvent(new CustomEvent('store:change', { detail: { key } }));
  } catch {}
};

function get<T>(s: 'local' | 'session', key: string): T | null {
  if (mem.has(key)) return mem.get(key) as T;
  try {
    const raw = area(s)?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function set(s: 'local' | 'session', key: string, v: unknown): void {
  try {
    const st = area(s);
    if (!st) throw 0;
    if (v == null) st.removeItem(key);
    else st.setItem(key, JSON.stringify(v));
    mem.delete(key);
  } catch {
    if (v == null) mem.delete(key);
    else mem.set(key, v);
    failed();
  }
  changed(key);
}

export const lsGet = <T>(key: StorageKey, fallback: T): T => get<T>('local', key) ?? fallback;
export const lsSet = (key: StorageKey, v: unknown) => set('local', key, v);
export const ssGet = <T>(key: StorageKey): T | null => get<T>('session', key);
export const ssSet = (key: StorageKey, v: unknown) => set('session', key, v);
export const ssDel = (key: StorageKey) => set('session', key, null);

/** Подписка на ключ: `store:change` своей вкладки + `storage` других; возвращает отписку */
export function onStore(key: StorageKey, cb: () => void): () => void {
  const own = (e: Event) => (e as CustomEvent<{ key: string }>).detail?.key === key && cb();
  const other = (e: StorageEvent) => e.key === key && cb();
  addEventListener('store:change', own);
  addEventListener('storage', other);
  return () => {
    removeEventListener('store:change', own);
    removeEventListener('storage', other);
  };
}

// ── Списки ♡ ⇄ (вид — catalog) ──

export interface FavItem {
  id: string;
  /** Когда добавлена, мс */
  t: number;
  /** Цена при добавлении */
  p?: number;
  /** «Кв. 118, корп. 4 · Тихий затон» — для проданных */
  l?: string;
  /** Планировка `{zhk}-{slug}` (dict.fp): у проданной строка T29 ведёт на T07 (20 §20.21) */
  fp?: string;
}
export interface CmpItem {
  id: string;
  t: number;
}
export interface StoredList<T extends { id: string }> {
  all(): T[];
  has(id: string): boolean;
  count(): number;
  add(item: T): 'added' | 'exists' | 'full';
  remove(id: string): void;
  /** Новое состояние: true — в списке */
  toggle(item: T): boolean;
  clear(): void;
}

/** Список `{v:1, items}` с пределом; новые — первыми; битый JSON или чужая `v` — пусто */
export function storedList<T extends { id: string }>(key: 'fav.v1' | 'cmp.v1', limit: number): StoredList<T> {
  const all = (): T[] => {
    const s = lsGet<{ v?: number; items?: unknown }>(key, {});
    return s.v === 1 && Array.isArray(s.items) ? (s.items.filter((x) => typeof x?.id === 'string') as T[]) : [];
  };
  const save = (items: T[]) => lsSet(key, { v: 1, items });
  const list: StoredList<T> = {
    all,
    has: (id) => all().some((x) => x.id === id),
    count: () => all().length,
    add(item) {
      const items = all();
      if (items.some((x) => x.id === item.id)) return 'exists';
      if (items.length >= limit) return 'full';
      save([item, ...items]);
      return 'added';
    },
    remove: (id) => save(all().filter((x) => x.id !== id)),
    toggle(item) {
      if (list.has(item.id)) {
        list.remove(item.id);
        return false;
      }
      return list.add(item) === 'added';
    },
    clear: () => save([]),
  };
  return list;
}
export const FAV_MAX = 50;
export const CMP_MAX = 4;
export const fav = storedList<FavItem>('fav.v1', FAV_MAX);
export const cmp = storedList<CmpItem>('cmp.v1', CMP_MAX);

// ── Квиз (80 §80.10.2): без under7 ──

export interface QuizAnswers {
  who?: 'family' | 'couple' | 'parents' | 'invest';
  bed?: '1' | '2' | '3' | '4' | 'premium' | 'any';
  pay?: 'mortgage' | 'family' | 'installment' | 'cash' | 'tradein' | 'unknown' | 'manager';
  kids?: number;
  budget?: [number, number | null];
  ready?: string; // built · {yyyy} · any
  want?: string[];
}
export interface QuizState {
  v: 1;
  ts: number;
  step: number;
  answers: QuizAnswers;
  /** Итог quizProgram() — калькуляторам buy */
  prog?: { prog: 'family' | 'market'; children?: number } | null;
  done: boolean;
}
export const QUIZ_TTL = 30 * 864e5;
/** Состояние квиза не старше 30 дней или null */
export function readQuiz(now = Date.now()): QuizState | null {
  const q = lsGet<QuizState | null>('quiz.v1', null);
  return q?.v === 1 && typeof q.ts === 'number' && now - q.ts < QUIZ_TTL && q.answers ? q : null;
}
