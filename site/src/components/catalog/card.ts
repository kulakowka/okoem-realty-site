// Данные карточки LotCard (§7.3 Г, 30 §30.9.2): слоты — lotSlots() (одна функция SSR и клиента, D18), бейджи —
// badgesFor() (≤ 2, 30 §30.10), иконка строки вида — ветка viewLine() (core horizon.ts). SSR и <template> рисует один
// компонент LotCardView (в шаблоне — прототип первой карточки, слоты переписывает движок), поэтому разметка
// клиента и сервера совпадает по построению.
import { badgesFor } from '~/lib/catalog/status';
import { zhkView } from '~/lib/catalog/indexes';
import { lotSlots, slotLotOf, type LotSlots } from '~/lib/catalog/view';
import type { ViewLineKind } from '~/lib/catalog/status';
import { viewLine } from '../ui/horizon';
import { iconHref } from '../ui/icons';
import type { LotView, ProjectId, ViewPassport } from '~/types/catalog';

export type CardVariant = 'row' | 'tile' | 'compact';
export interface CardBadge {
  kind: 'warn' | 'promo' | 'neutral' | 'ok' | 'brand';
  text: string;
  icon?: string;
}
export interface CardData {
  id: string;
  queue: string;
  zhk: ProjectId;
  slots: LotSlots;
  badges: CardBadge[];
  /** Иконка строки вида (имя символа спрайта) */
  viewIcon: string;
}

const baseFinish = new Map<ProjectId, LotView['finish']>();
const finishOf = (zhk: ProjectId) => {
  let f = baseFinish.get(zhk);
  if (!f) baseFinish.set(zhk, (f = zhkView(zhk).finish));
  return f;
};

/** Карточка лота со страницей (free / reserved в sale / built) */
export function cardOf(lot: LotView): CardData {
  const view = viewLine(lot.view);
  return {
    id: lot.id,
    queue: lot.queue.id,
    zhk: lot.zhk.id,
    slots: lotSlots(slotLotOf(lot)),
    badges: badgesFor({ lot }, { baseFinish: finishOf(lot.zhk.id) }),
    viewIcon: view.icon,
  };
}

/** Иконка каждой ветки строки вида — для движка (href символа спрайта); ветки — через viewLine() core */
export function viewIcons(): Record<ViewLineKind, string> {
  const probe = (side: ViewPassport['side'], horizonKm: number) =>
    iconHref(viewLine({ side, horizonKm, sunHoursMarch: 5, note: 'x', asOf: '2026-01-01' } as LotView['view']).icon);
  return {
    km: probe('yard', 3),
    forest: probe('forest', 0.5),
    park: probe('park', 0.5),
    ravine: probe('ravine', 0.5),
    water: probe('water', 0.5),
    meadow: probe('meadow', 0.5),
    valley: probe('valley', 0.5),
    sun: probe('yard', 0.5),
  };
}
