// Реестр данных в браузере (70 §70.10.6, D87) — источник таблиц cookie-документа T28d.
// TODO(convert): STORAGE и StorageEntry — из ~/lib/storage (convert) после слияния зоны; до него — копия с той же
// сигнатурой (D125). Новый ключ вносит convert в свой реестр, здесь — только переэкспорт.

export interface StorageEntry {
  key: string;
  area: 'local' | 'session';
  purpose: string;
  /** Срок, текстом для cookie-документа */
  ttl: string;
  /** Необходимое (без согласия); attr.v1 — нет (D87) */
  necessary: boolean;
}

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
