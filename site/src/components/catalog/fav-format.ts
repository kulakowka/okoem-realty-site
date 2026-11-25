// Волна загрузки вида избранного (ревью r2 perf P1-3): status → format — статический импорт, modulepreload в сборке
// нет (no-preload-helper core), а rolldown транзитивные импорты в чанк вида не поднимает — format шёл четвёртой волной.
// Оболочка <fav-list> берёт этот фасад import() вместе с видом: format приходит второй волной, вместе со status.
export { rub } from '~/lib/format';
