// Выбор колонок сравнения на узком экране (< 37.5em, > 2 лотов; 20 §20.21): два <select> — чанк по делу, в старт
// T29 «Сравнение» с двумя лотами не входит (D127 ≤ 14).
import { NBSP, formatNumber } from '~/lib/format';

/**
 * Пункты обоих <select>: «№ 118 · 64,8 м²» — площадь как в строке «Площадь» и карточке (ревью final design P2-7), на 320 —
 * «№ 118» (иначе обрезана площадь); выбран лот своей колонки
 */
export function fill(
  picks: readonly HTMLSelectElement[],
  live: readonly string[],
  pick: readonly string[],
  byId: ReadonlyMap<string, { area: number }>,
  tiny: boolean,
) {
  picks.forEach((s, k) =>
    s.replaceChildren(
      ...live.map((id) => {
        const no = `№ ${id.slice(id.lastIndexOf('-') + 1)}`;
        // как area() SSR, без своей функции в общем чанке format (его делят острова buy)
        const o = new Option(tiny ? no : `${no} · ${formatNumber(Math.round((byId.get(id)?.area ?? 0) * 10) / 10)}${NBSP}м²`, id);
        o.selected = id === pick[k];
        return o;
      }),
    ),
  );
}
