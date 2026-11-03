// Карточка лота на клиенте (30 §30.9.2, 60 §60.8.3): клон <template id="tpl-lot-tile"> (разметка LotCardView) + слоты
// textContent из lotSlots() — те же, что SSR. Общая для выдачи <lot-filter> и избранного <fav-list>.
import { rowCard, type BadgeCtx, type Item } from '~/lib/catalog/view';
import type { ClientCatalog } from '~/types/catalog';

/** Конфиг страницы для карточек (data-json острова) */
export interface CardCfg {
  /** Корпус → очередь: data-queue цены ([legal-zhk]) */
  q: Record<string, string>;
  /** Базовая отделка ЖК — бейдж «С отделкой» */
  fb: BadgeCtx['baseFinish'];
  /** Ветка строки вида → href символа спрайта */
  vi: Record<string, string>;
}

/** id корпуса лота: `tz-k4-118` → `tz-k4` */
export const buildingOf = (id: string) => id.slice(0, id.lastIndexOf('-'));

/** Имя ♡ ⇄ (20 §20.21): «Добавить в избранное: кв. 118» · «Сравнить: таунхаус 5»; состояние — aria-pressed */
export const actName = (act: string, id: string, townhouse: boolean) =>
  `${act === 'fav' ? 'Добавить в избранное' : 'Сравнить'}: ${townhouse ? 'таунхаус' : 'кв.'} ${id.slice(id.lastIndexOf('-') + 1)}`;

/** <li> с карточкой лота; ♡ ⇄ — aria-pressed по спискам */
export function cardNode(
  tpl: HTMLTemplateElement,
  c: ClientCatalog,
  it: Item,
  cfg: CardCfg,
  pressed: { fav: ReadonlySet<string>; cmp: ReadonlySet<string> },
): HTMLLIElement {
  const { slots, badges } = rowCard(c, it, { baseFinish: cfg.fb });
  const li = tpl.content.firstElementChild?.cloneNode(true) as HTMLLIElement;
  const art = li.querySelector('article') as HTMLElement;
  art.dataset.lot = it.id;
  art.classList.add(`zhk--${it.zhk}`);
  for (const el of art.querySelectorAll<HTMLElement>('[data-slot]')) {
    const k = el.dataset.slot as keyof typeof slots | 'calc';
    if (k === 'plan') (el as HTMLImageElement).src = slots.plan;
    else if (k === 'href') (el as HTMLAnchorElement).href = slots.href;
    else if (k === 'calc') (el as HTMLAnchorElement).href = `${slots.href}#raschet`;
    else if (k === 'view') {
      el.querySelector('use')?.setAttribute('href', cfg.vi[slots.viewKind] ?? '');
      for (const n of [...el.childNodes]) if (n.nodeType === Node.TEXT_NODE) n.remove(); // текст — после иконки
      el.append(slots.view);
    } else el.textContent = slots[k];
  }
  // цена и ₽/м² — одна очередь корпуса ([legal-zhk], D105)
  for (const p of art.querySelectorAll<HTMLElement>('[data-price]')) p.dataset.queue = cfg.q[buildingOf(it.id)] ?? '';
  const box = art.querySelector('.lot-card__badges') as HTMLElement;
  const proto = box.firstElementChild as HTMLElement;
  for (const b of badges) {
    // чип акции — ссылка на правила со сроком (70 §70.6.3), как SSR
    if (b.kind === 'promo' && slots.promoHref) {
      const a = document.createElement('a');
      a.className = 'badge badge--promo lot-card__promo';
      a.href = slots.promoHref;
      a.dataset.end = slots.promoEnd;
      a.textContent = b.text;
      box.append(a);
      continue;
    }
    const x = proto.cloneNode(true) as HTMLElement;
    if (b.kind !== 'warn') x.firstElementChild?.remove();
    if (b.kind !== 'neutral') x.classList.add(`badge--${b.kind}`);
    x.append(b.text);
    box.append(x);
  }
  proto.remove();
  if (!badges.length) box.remove();
  for (const b of art.querySelectorAll<HTMLButtonElement>('[data-act]')) {
    b.dataset.lot = it.id;
    b.setAttribute('aria-label', actName(b.dataset.act ?? '', it.id, it.kind === 'townhouse'));
    b.setAttribute('aria-pressed', String((b.dataset.act === 'fav' ? pressed.fav : pressed.cmp).has(it.id)));
  }
  return li;
}
