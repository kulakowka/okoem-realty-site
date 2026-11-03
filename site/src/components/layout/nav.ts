// Состав навигации (20 §20.2.2–20.2.8): мега-меню, #menu, футер, подменю ЖК, бар. Пункт есть, только если
// страница опубликована (`published()`, D79): «нет опубликованной страницы — нет пункта». Без цен и счётчиков (D89 п. 6).
import { COMPANY_LABELS, LABELS, WAY_LABELS, ZHK_SECTION_LABELS, isPublished, published } from '~/lib/published';
import { WAYS, match, url, type CompanyPage } from '~/lib/routes';
import { zhkStage, type BadgeView } from '~/lib/catalog/status';
import type { ZhkView } from '~/types/catalog';
import { ZHK } from './chrome-data';

export interface NavLink {
  href: string;
  label: string;
  /** Пункт «при нехватке» (D88 п. 1): в «О компании ▾», пока шапке не хватает места */
  narrow?: boolean;
  /** С какой ширины пункт — в верхнем уровне шапки (D116): «Акции» — 80em, «Стройка» — 100em */
  wide?: 80 | 100;
}
export interface NavGroup {
  key: 'proekty' | 'kvartiry' | 'pokupka' | 'o-kompanii';
  label: string;
  links: NavLink[];
}

const pub = (links: (NavLink | undefined | false)[]): NavLink[] => links.filter((l): l is NavLink => !!l && isPublished(l.href));
const company = (s: CompanyPage, label = COMPANY_LABELS[s]): NavLink => ({ href: url.company(s), label });

/** Стадия ЖК для бейджа и строки #menu — zhkStage() data (30 §30.10); даты ZhkView уже со сдвигом эпохи */
export function stage(z: Pick<ZhkView, 'saleState' | 'salesStart' | 'keysQuarter'>): BadgeView {
  const s = zhkStage(z);
  if (!s) throw new Error('[nav] concept-ЖК в каркасе (D10)');
  return s;
}

/** ЖК, у которых есть страница */
export const zhkList = () => ZHK.filter((z) => isPublished(url.zhk(z)));

export function groups(): NavGroup[] {
  const sale = ZHK.filter((z) => z.saleState === 'sale' || z.saleState === 'built');
  return [
    {
      key: 'proekty',
      label: 'Проекты',
      links: pub([
        { href: url.zhkList(), label: 'Все проекты' },
        { href: url.commercial(), label: LABELS.T25 },
        { href: url.parking(), label: LABELS.T26 },
      ]),
    },
    {
      key: 'kvartiry',
      label: 'Квартиры',
      links: pub([
        { href: url.kvartiry(), label: 'Все квартиры' },
        ...published()
          .filter((p) => p.t === 'T16')
          .slice(0, 6)
          .map((p) => ({ href: p.path, label: p.label })),
        ...sale.map((z) => ({ href: url.catalog(z), label: `Квартиры в ЖК «${z.name}»` })),
        ...ZHK.filter((z) => z.gates.chess).map((z) => ({ href: url.chess(z), label: `Шахматка «${z.name}»` })),
      ]),
    },
    {
      key: 'pokupka',
      label: 'Покупка',
      links: pub([{ href: url.kakKupit(), label: LABELS.T17 }, ...WAYS.map((w) => ({ href: url.way(w), label: WAY_LABELS[w] }))]),
    },
    {
      key: 'o-kompanii',
      label: 'О компании',
      links: pub([
        company('o-kompanii'),
        { href: url.news(), label: LABELS.T21 },
        { href: url.journal(), label: LABELS.T23 },
        company('dokumenty'),
        company('vladelcam'),
        company('partneram'),
        company('faq'),
        company('kontakty'),
        company('o-proekte', 'О проекте (демо)'),
        { href: url.hodHub(), label: 'Стройка', narrow: true, wide: 100 },
        { href: url.akcii(), label: LABELS.T19, narrow: true, wide: 80 },
      ]),
    },
  ];
}

/** Пункты шапки без раскрытия (D116): «Акции» — с 80em, «Стройка» — с 100em; уже — в «О компании ▾» */
export const topLinks = (): NavLink[] =>
  pub([
    { href: url.hodHub(), label: 'Стройка', wide: 100 },
    { href: url.akcii(), label: LABELS.T19, wide: 80 },
  ]);

export interface SubnavItem {
  href?: string;
  label: string;
  current: boolean;
  /** «Демонстрационный зал» — кнопка формы viewing (showroom), §1.2 Б */
  showroom?: boolean;
}
/** Цепочка canonical → раздел (20 §20.2.5): T04, T05 → Квартиры; T06–T08t → Планировки; T09 → Шахматка */
const SECTION_OF: Record<string, keyof typeof ZHK_SECTION_LABELS> = {
  T03: 'T03',
  T04: 'T04',
  T05: 'T04',
  T05t: 'T04',
  T06: 'T06',
  T07: 'T06',
  T08: 'T06',
  T08t: 'T06',
  T09: 'T09',
  T09k: 'T09',
  T10: 'T10',
  T11: 'T11',
  T12: 'T12',
  T13: 'T13',
  T14: 'T14',
};
export function subnav(z: ZhkView, path: string): SubnavItem[] {
  const cur = SECTION_OF[match(path)?.route.t ?? ''];
  const L = ZHK_SECTION_LABELS;
  const rows: [keyof typeof L, string][] = [
    ['T03', url.zhk(z)],
    ['T04', url.catalog(z)],
    ['T06', url.plans(z)],
    ['T09', url.chess(z)],
    ['T10', url.genplan(z)],
    ['T11', url.hod(z)],
    ['T12', url.location(z)],
    ['T13', url.gallery(z)],
    ['T14', url.docs(z)],
  ];
  const items: SubnavItem[] = rows.filter(([, href]) => isPublished(href)).map(([t, href]) => ({ href, label: L[t], current: cur === t }));
  if (z.saleState === 'presale') items.push({ label: 'Демонстрационный зал', current: false, showroom: true });
  return items;
}
