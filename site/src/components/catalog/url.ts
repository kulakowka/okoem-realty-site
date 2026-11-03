// Клиентский фасад url-state (20 §20.8.3): движок грузит его import() при уходе от SSR — namespace динамического
// импорта не вытряхивается, поэтому наружу — только нужное клиенту (без presetOf и таблицы фасетов, их считает SSR).
export { activeGroups, carryQuery, clearGroup, fromQuery, fromSearch, leavePreset, search } from '~/lib/catalog/url-state';
