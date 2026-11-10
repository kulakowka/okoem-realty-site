// Карточка лота на клиенте (30 §30.9.2, 60 §60.8.3): клон <template id="tpl-lot-tile"> (разметка LotCardView) + слоты
// textContent из lotSlots() — те же, что SSR (D18); бейджи строки = badgesFor() SSR. Общая для выдачи <lot-filter>
// (render.ts) и избранного <fav-list>; граф фильтра её не тянет — slots и routes едут только с рендером.
import { lotSlots, slotLotOfRow } from '~/lib/catalog/status';
import { FEATURE_BIT, FINISH_BIT, buildingOf, glue, type Item } from '~/lib/catalog/view';
import type { ClientCatalog, ProjectId } from '~/types/catalog';

/** Конфиг страницы для карточек (data-json острова) */
export interface CardCfg {
  /** Корпус → очередь: data-queue цены ([legal-zhk]) */
  q: Record<string, string>;
  /** Базовая отделка ЖК (индекс FINISH_IDS) — бейдж «С отделкой» */
  fb: Partial<Record<ProjectId, number>>;
  /** Ветка строки вида → href символа спрайта */
  vi: Record<string, string>;
  /** Бейджи, которые на этой посадочной говорят то же, что пресет («Терраса» на «С террасой») — не рисуем */
  nb?: string[];
}

/** Имя ♡ ⇄ (20 §20.21): «Добавить в избранное: кв. 118» · «Сравнить: таунхаус 5»; состояние — aria-pressed */
export const actName = (act: string, id: string, townhouse: boolean) =>
  `${act === 'fav' ? 'Добавить в избранное' : 'Сравнить'}: ${townhouse ? 'таунхаус' : 'кв.'} ${id.slice(id.lastIndexOf('-') + 1)}`;

export { glue } from '~/lib/catalog/view';

// ── Бейджи строки (30 §30.10) = badgesFor() SSR: «Бронь» → акция → «С отделкой» → «Терраса»/«Сад», не больше двух ──

export type CardBadgeKind = 'warn' | 'promo' | 'neutral';
export interface CardBadge {
  kind: CardBadgeKind;
  text: string;
}
const TERRACE = 1 << FEATURE_BIT.terrace;
const GARDEN = 1 << FEATURE_BIT.garden;
const FINAL = [FINISH_BIT.final, FINISH_BIT.design];

/** Бейджи строки клиента; promo — чип активной акции (dict.pm); fb — базовая отделка ЖК */
export function rowBadges(c: ClientCatalog, it: Item, fb: CardCfg['fb']): CardBadge[] {
  const out: CardBadge[] = [];
  if (it.reserved) out.push({ kind: 'warn', text: 'Бронь' });
  const pm = it.pm ? c.dict.pm[Math.log2(it.pm & -it.pm)] : undefined;
  if (pm) out.push({ kind: 'promo', text: pm[1] });
  const base = fb[it.zhk];
  if (FINAL.includes(it.fin) && base !== undefined && it.fin !== base) out.push({ kind: 'neutral', text: 'С отделкой' });
  // терраса и сад квартиры — outdoor планировки; у ТХ сад — это участок, бейджа нет (как badgesFor)
  if (it.kind === 'flat' && it.ft & TERRACE) out.push({ kind: 'neutral', text: 'Терраса' });
  else if (it.kind === 'flat' && it.ft & GARDEN) out.push({ kind: 'neutral', text: 'Сад' });
  return out.slice(0, 2);
}

/** Карточка строки: слоты + бейджи */
export const rowCard = (c: ClientCatalog, it: Item, fb: CardCfg['fb']) => ({
  slots: lotSlots(slotLotOfRow(c, it.i)),
  badges: rowBadges(c, it, fb),
});

/** id отмеченных ♡ / ⇄ из localStorage: `{v:1, items}` (80 §80.12) или массив id (frame core до lib/storage) */
export function listIds(key: 'fav.v1' | 'cmp.v1'): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null') as { items?: { id?: unknown }[] } | unknown[] | null;
    const xs = Array.isArray(v) ? v : (v?.items ?? []).map((x) => x?.id);
    return new Set(xs.filter((x): x is string => typeof x === 'string'));
  } catch {
    return new Set();
  }
}

/** <li> с карточкой лота; ♡ ⇄ — aria-pressed по спискам */
export function cardNode(
  tpl: HTMLTemplateElement,
  c: ClientCatalog,
  it: Item,
  cfg: CardCfg,
  pressed: { fav: ReadonlySet<string>; cmp: ReadonlySet<string> },
): HTMLLIElement {
  const { slots, badges: all } = rowCard(c, it, cfg.fb);
  const badges = cfg.nb?.length ? all.filter((b) => !cfg.nb?.includes(b.text)) : all;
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
      for (const n of [...el.childNodes]) if (n.nodeType === 3) n.remove(); // текст — после иконки
      el.append(slots.view);
    } else if (k === 'keys' && !slots.keys)
      el.remove(); // сданный дом: строки срока нет (как SSR)
    else el.textContent = glue(slots[k]);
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

let kept = false;
/**
 * Позиция выдачи — в history.state перед уходом (переход по ссылке, закрытие вкладки), когда «Показано» больше
 * страницы: возврат без bfcache дорисует выдачу и вернёт её (back.ts). Ставят more.ts и render.ts — один раз
 */
export function keepY() {
  if (kept) return;
  kept = true;
  const save = () => {
    const st = history.state as { shown?: number } | null;
    if ((st?.shown ?? 0) > 24) history.replaceState({ ...st, y: Math.round(scrollY) }, '');
  };
  addEventListener('pagehide', save);
  document.addEventListener('click', (e) => (e.target as Element).closest?.('a[href]') && save(), true);
}
