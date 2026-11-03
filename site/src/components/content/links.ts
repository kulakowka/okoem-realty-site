// Ссылки статей (50 §50.12, 20 §20.17): подписи коммерческих ссылок `money` и подбор «Подходящих квартир» по ним.
// Цели — только опубликованные (ближайший опубликованный родитель по ROUTES), подписи — с объектом, без «Подробнее».
// Голый Node (тесты).
import { FACET_LABELS, WAY_LABELS, pubOf } from '../../lib/published.ts';
import { match, type Way } from '../../lib/routes.ts';
import { getCatalog } from '../../lib/catalog/load.ts';
import { lotsOf, lotView } from '../../lib/catalog/indexes.ts';
import type { LotView, ProjectId } from '../../types/catalog.ts';
import { publishedOrParent } from './render.ts';

const zhkName = (slug: string | undefined) => getCatalog().projects.find((p) => p.slug === slug)?.name ?? '';

/** Коммерческая ссылка статьи: опубликованный путь и подпись с объектом */
export function moneyLink(path: string, source = 'money'): { href: string; label: string } {
  const href = publishedOrParent(path, source).path;
  const m = match(href);
  if (!m) throw new Error(`[money] ${source}: «${path}» — не маршрут`);
  const z = zhkName(m.params.zhk);
  const facet = m.params.facet ?? (m.route.t === 'T05' ? m.params.tip : undefined);
  const label =
    m.route.t === 'T02'
      ? 'Жилые комплексы «Окоёма»'
      : m.route.t === 'T03'
        ? `ЖК «${z}»`
        : m.route.t === 'T04'
          ? `Квартиры в ЖК «${z}»`
          : m.route.t === 'T05' && facet
            ? `${FACET_LABELS[facet] ?? facet} в ЖК «${z}»`
            : m.route.t === 'T16' && facet
              ? (FACET_LABELS[facet] ?? facet)
              : m.route.t === 'T18' && m.params.way
                ? WAY_LABELS[m.params.way as Way]
                : (pubOf(href)?.label ?? href);
  return { href, label };
}

/**
 * «Подходящие квартиры» статьи (20 §20.17): набор — по первой ссылке `money` на выдачу (T16 → подборка, T05 → ЖК ×
 * тип, T04/T03 → ЖК, T02 → весь каталог); 3 свободные квартиры — по цене снизу, разные ЖК и планировки.
 */
export function suitableLots(money: readonly string[], k = 3): LotView[] {
  const scope = money.map((p) => match(p)).find((m) => m && ['T16', 'T05', 'T04', 'T03', 'T02'].includes(m.route.t));
  if (!scope) return [];
  const cat = getCatalog();
  const projectId = cat.projects.find((p) => p.slug === scope.params.zhk)?.id as ProjectId | undefined;
  const facet = scope.route.t === 'T16' ? scope.params.facet : scope.route.t === 'T05' ? scope.params.tip : undefined;
  const set = lotsOf({ ...(projectId ? { projectId } : {}), ...(facet ? { facet } : {}) }).sort(
    (a, b) => a.price - b.price || (a.id < b.id ? -1 : 1),
  );
  const out: typeof set = [];
  const seen = new Set<string>();
  // сначала разные ЖК, затем разные планировки, затем — по цене
  for (const pass of [
    (u: (typeof set)[number]) => !out.some((o) => o.projectId === u.projectId),
    (u: (typeof set)[number]) => !seen.has(u.floorPlanId),
    () => true,
  ])
    for (const u of set) {
      if (out.length >= k) break;
      if (!out.includes(u) && pass(u)) {
        out.push(u);
        seen.add(u.floorPlanId);
      }
    }
  return out.map((u) => lotView(u));
}
