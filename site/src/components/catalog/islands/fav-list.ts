// <fav-list> (§7.3 Ж, data-load idle, T29): оболочка избранного и сравнения — тег = файл, движки вне islands/ (D121):
// ../fav — список fav.v1, ../compare — таблица cmp.v1 (mode="cmp"). Без статических импортов и с import() отдельным
// выражением: иначе в остров и L1 попадает обёртка предзагрузки зависимостей (no-preload-helper).
// Отметки в хранилище (или подборка ?ids=) — сразу вид списка (его start(): счётчики, «Пусто», монтаж) и catalog.json
// тем же моментом: без лесенки «старт → вид → JSON» (ревью r1 perf P1-2) и без чанка старта (ревью r3 perf P0-1);
// пусто — только старт fav.ts / compare.ts (счётчики и «Пусто», без графа выдачи).
customElements.define(
  'fav-list',
  class FavList extends HTMLElement {
    /** Запрос catalog.json, начатый оболочкой (его ждёт вид списка) */
    res?: Promise<Response>;
    connectedCallback() {
      const cmp = this.getAttribute('mode') === 'cmp';
      let has = !cmp && /[?&]ids=/.test(location.search);
      try {
        has ||= /"id"|^\[\s*"/.test(localStorage.getItem(cmp ? 'cmp.v1' : 'fav.v1') ?? '');
      } catch {
        // без хранилища — «нет хранилища» покажет старт
      }
      if (has) {
        const j = (JSON.parse(this.dataset.json ?? '{}') as { j?: string }).j;
        if (j) {
          this.res = fetch(j, { signal: AbortSignal.timeout(8000), credentials: 'same-origin' });
          this.res.catch(() => {}); // сбой покажет вид (fav--error)
        }
        // карточка — той же волной, что вид: её status и format приходят второй волной, а не третьей-четвёртой (rolldown
        // транзитивные импорты в чанк вида не поднимает); чанк уже есть — без фасада и лишнего запроса старта T29 (D127)
        if (!cmp) void import('../cards');
      }
      const m = has ? (cmp ? import('../compare-view') : import('../fav-view')) : cmp ? import('../compare') : import('../fav');
      void m.then((x) => x.start(this));
    }
  },
);
