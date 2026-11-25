// Карточка лота на клиенте (30 §30.9.2, 60 §60.8.3): клон <template id="tpl-lot-tile"> (разметка LotCardView) + слоты
// textContent — rowSlots() = lotSlots() SSR (D18, slots.ts); бейджи строки = badgesFor() SSR. Общая для выдачи
// <lot-filter> (render.ts, more.ts) и избранного <fav-list>; граф фильтра её не тянет — слоты едут только с рендером.
// Состояние выдачи (позиция в history.state, отметки ♡ ⇄ из хранилища) — back.ts: в путь T29 оно не входит.
import { rowSlots, type Hrefs } from './slots';
// слоты и шаблоны ссылок — через карточку: у slots.ts один читатель, и бандлер кладёт его в чанк карточки, а не
// отдельным файлом (сравнение и строки проданных T29 берут их отсюда же)
export { fill, slotsOf, type Hrefs } from './slots';
import { FEATURE_BIT, FINISH_BIT, buildingOf, byOption, glue, type Item } from '~/lib/catalog/view';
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
  /** Маска отделки состояния SSR (пресет «С отделкой»): «Ещё» без движка рисует «Отделка — опция» как SSR */
  fm?: number;
  /** Шаблоны ссылок слотов (url.* SSR) — объект url в клиент не едет (slots.ts) */
  h: Hrefs;
}

/** Имя ♡ ⇄ (20 §20.21): «Добавить в избранное: кв. 118» · «Сравнить: таунхаус 5»; состояние — aria-pressed */
export const actName = (act: string, id: string, townhouse: boolean) =>
  `${act === 'fav' ? 'Добавить в избранное' : 'Сравнить'}: ${townhouse ? 'таунхаус' : 'кв.'} ${id.slice(id.lastIndexOf('-') + 1)}`;

export { glue } from '~/lib/catalog/view';

// ── Бейджи строки (30 §30.10) = badgesFor() SSR: «Бронь» → акция → «С отделкой» → «Терраса»/«Сад», не больше двух;
// при фильтре отделки лот, попавший в выдачу опцией, — «Отделка — опция» на месте отделки (20 §20.4, §20.8.2) ──

export type CardBadgeKind = 'warn' | 'promo' | 'neutral';
export interface CardBadge {
  kind: CardBadgeKind;
  text: string;
}
const TERRACE = 1 << FEATURE_BIT.terrace;
const GARDEN = 1 << FEATURE_BIT.garden;
const FINAL = [FINISH_BIT.final, FINISH_BIT.design];
/** Текст слота finish lotSlots() (тест: = слоту) */
export const FINISH_OPTION = 'Отделка — опция';

/** «Отделка — опция» на место отделки: после «Бронь» и акции, вместо «С отделкой», до «Терраса»/«Сад»; ≤ 2 */
export function withFinishOption<T extends { kind: string; text: string }>(badges: readonly T[], b: T): T[] {
  const head = badges.filter((x) => x.kind === 'warn' || x.kind === 'promo');
  const tail = badges.filter((x) => x.kind !== 'warn' && x.kind !== 'promo' && x.text !== 'С отделкой');
  return [...head, b, ...tail].slice(0, 2);
}

/** Бейджи строки клиента; promo — чип активной акции (dict.pm); fb — базовая отделка ЖК; fm — маска фильтра отделки */
export function rowBadges(c: ClientCatalog, it: Item, fb: CardCfg['fb'], fm = 0): CardBadge[] {
  const out: CardBadge[] = [];
  if (it.reserved) out.push({ kind: 'warn', text: 'Бронь' });
  const pm = it.pm ? c.dict.pm[Math.log2(it.pm & -it.pm)] : undefined;
  if (pm) out.push({ kind: 'promo', text: pm[1] });
  const base = fb[it.zhk];
  if (FINAL.includes(it.fin) && base !== undefined && it.fin !== base) out.push({ kind: 'neutral', text: 'С отделкой' });
  // терраса и сад квартиры — outdoor планировки; у ТХ сад — это участок, бейджа нет (как badgesFor)
  if (it.kind === 'flat' && it.ft & TERRACE) out.push({ kind: 'neutral', text: 'Терраса' });
  else if (it.kind === 'flat' && it.ft & GARDEN) out.push({ kind: 'neutral', text: 'Сад' });
  return it.fo && byOption(it.fin, fm) ? withFinishOption(out, { kind: 'neutral', text: FINISH_OPTION }) : out.slice(0, 2);
}

/** Карточка строки: слоты + бейджи */
export const rowCard = (c: ClientCatalog, it: Item, cfg: Pick<CardCfg, 'fb' | 'h'>, fm = 0) => ({
  slots: rowSlots(c, it.i, cfg.h),
  badges: rowBadges(c, it, cfg.fb, fm),
});

/** <li> с карточкой лота; ♡ ⇄ — aria-pressed по спискам; fm — маска фильтра отделки выдачи */
export function cardNode(
  tpl: HTMLTemplateElement,
  c: ClientCatalog,
  it: Item,
  cfg: CardCfg,
  pressed: { fav: ReadonlySet<string>; cmp: ReadonlySet<string> },
  fm = cfg.fm ?? 0,
): HTMLLIElement {
  const { slots, badges: all } = rowCard(c, it, cfg, fm);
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
