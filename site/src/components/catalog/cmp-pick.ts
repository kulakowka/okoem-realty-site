// Выбор колонок сравнения на узком экране (< 37.5em, > 2 лотов; 20 §20.21): два <select> — чанк по делу, в старт
// T29 «Сравнение» с двумя лотами не входит (D127 ≤ 14).

/** Пункты обоих <select>: «№ 118 · 65 м²», на 320 — «№ 118» (иначе обрезана площадь); выбран лот своей колонки */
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
        const o = new Option(tiny ? no : `${no} · ${Math.round(byId.get(id)?.area ?? 0)} м²`, id);
        o.selected = id === pick[k];
        return o;
      }),
    ),
  );
}
