// Морфология заголовков (50 §50.8, D21, D90): тип лота и планировки (`TYPE`) и подборки (`FACET`). Комнаты — по
// roomsLegal, евроформат — по префиксу слага планировки (`2e` → «евро-2»). Голый Node, без данных.
import { TIP, type Tip } from './routes.ts';

/** Формы типа: nom — H1 лота, gen — H1 планировки, short — title и крошка */
export interface TypeForms {
  nom: string;
  gen: string;
  short: string;
}

/** Префикс слага планировки (D20): `studiya`, `2k`, `3e`, `penthaus`… */
export const slugPrefix = (slug: string) => slug.replace(/-\d{2,3}m(?:-[2-9])?$/, '');

const SPECIAL: Readonly<Record<string, TypeForms>> = {
  studiya: { nom: 'Квартира-студия', gen: 'квартиры-студии', short: 'Студия' },
  penthaus: { nom: 'Пентхаус', gen: 'пентхауса', short: 'Пентхаус' },
  taunhaus: { nom: 'Таунхаус', gen: 'таунхауса', short: 'Таунхаус' },
  'dom-na-kryshe': { nom: 'Дом на крыше', gen: 'дома на крыше', short: 'Дом на крыше' },
  'siti-villa': { nom: 'Сити-вилла', gen: 'сити-виллы', short: 'Сити-вилла' },
};
const EURO_SHORT: Readonly<Record<number, string>> = { 2: 'Евродвушка', 3: 'Евротрёшка' };

/**
 * TYPE (50 §50.8): по слагу планировки и roomsLegal. `{r}k` — «{r}-комнатная квартира»; `{m}e` — «{r}-комнатная
 * квартира (евро-{m})», коротко «Евродвушка», «Евротрёшка», «Евро-{m}»; особые форматы — сами по себе.
 */
export function typeForms(slug: string, roomsLegal: number | null): TypeForms {
  const prefix = slugPrefix(slug);
  const special = SPECIAL[prefix];
  if (special) return special;
  const m = /^(\d)([ke])$/.exec(prefix);
  if (!m) throw new Error(`[morph] неизвестный тип планировки «${slug}»`);
  const r = roomsLegal ?? Number(m[1]);
  const base = { nom: `${r}-комнатная квартира`, gen: `${r}-комнатной квартиры`, short: `${r}-комнатная` };
  if (m[2] === 'k') return base;
  const euro = Number(m[1]);
  return {
    nom: `${base.nom} (евро-${euro})`,
    gen: `${base.gen} (евро-${euro})`,
    short: EURO_SHORT[euro] ?? `Евро-${euro}`,
  };
}

/** Формы подборки: h1 (с евро-хвостом при `euro`), h1b — без хвоста, crumb — крошка, kw — ключ интента */
export interface FacetForms {
  h1: string;
  h1b: string;
  crumb: string;
  kw: RegExp;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Основа: h1b · crumb · kw */
const BASE: Readonly<Record<string, [h1b: string, crumb: string, kw: string]>> = {
  studii: ['Квартиры-студии', 'Студии', 'студи'],
  penthausy: ['Пентхаусы', 'Пентхаусы', 'пентхаус'],
  's-terrasoy': ['Квартиры с террасой', 'С террасой', 'террас'],
  's-otdelkoy': ['Квартиры с отделкой', 'С отделкой', 'отделк'],
  's-patio': ['Квартиры с патио', 'С патио', 'патио'],
  dvuhurovnevye: ['Двухуровневые квартиры', 'Двухуровневые', 'двухуровнев'],
  gotovye: ['Готовые квартиры', 'Готовые', 'готов'],
  'pod-semeynuyu-ipoteku': ['Квартиры под семейную ипотеку', 'Под семейную ипотеку', 'семейн\\p{L}* ипотек'],
  's-vysokimi-potolkami': ['Квартиры с высокими потолками', 'С высокими потолками', 'потолк'],
  taunhausy: ['Таунхаусы', 'Таунхаусы', 'таунхаус'],
};
/** Евро-хвост H1 (D21): в выдаче 1-комнатных есть евродвушки, 2-комнатных — евротрёшки */
const EURO_TAIL: Readonly<Record<string, string>> = { '1-komnatnye': ' и евродвушки', '2-komnatnye': ' и евротрёшки' };

/** FACET (50 §50.8): `{n}-komnatnye` — «{n}-комнатные квартиры», `sdacha-{yyyy}` — «Квартиры со сдачей в {yyyy} году» */
export function facetForms(facet: string, o: { euro?: boolean } = {}): FacetForms {
  const rooms = /^(\d)-komnatnye$/.exec(facet)?.[1];
  const year = /^sdacha-(20\d{2})$/.exec(facet)?.[1];
  let base: [string, string, string] | undefined;
  if (rooms) base = [`${rooms}-комнатные квартиры`, `${rooms}-комнатные`, `${rooms}-комнатн`];
  else if (year) base = [`Квартиры со сдачей в ${year} году`, `Сдача в ${year}`, 'сдач\\p{L}* в 20\\d{2}'];
  else base = BASE[facet];
  if (!base) throw new Error(`[morph] неизвестная подборка «${facet}»`);
  const [h1b, crumb, kw] = base;
  const tail = o.euro ? (EURO_TAIL[facet] ?? '') : '';
  return { h1: `${h1b}${tail}`, h1b, crumb: cap(crumb), kw: new RegExp(kw, 'iu') };
}

/** Типы T05 — подборки из TIP */
export const isTip = (facet: string): facet is Tip => (TIP as readonly string[]).includes(facet);
