// Мета витрин complex (50 §50.8, D97, D120): форма PageMeta = пропсы <Head>. Страницы зовут meta() core с первого дня;
// TODO(core): нормативные TITLES/DESCS/H1S T01, T02 (50 §50.8) — в lib/seo.ts meta() (фаза 1, D79), тогда здесь
// остаётся только meta(t); до них — тексты таблицы 50 §50.8 дословно и описание по её формуле.
import { getCatalog } from '~/lib/catalog/load';
import { dateText, fromMln } from '~/lib/format';
import { plural } from '~/lib/plural';
import { meta, type PageMeta } from '~/lib/seo';
import { portfolio } from './data';

export type ShowMeta = PageMeta & { h1: { main: string; rest: string } };

/** Продаётся сейчас по портфелю: свободные sale/built и минимум цены (= «от» карточек) */
function inSale() {
  const zs = portfolio().filter((z) => z.saleState === 'sale' || z.saleState === 'built');
  const count = zs.reduce((s, z) => s + z.counts.free, 0);
  const min = Math.min(...zs.flatMap((z) => (z.priceFrom === null ? [] : [z.priceFrom])));
  return { count, min, n: portfolio().length, asOf: getCatalog().asOf };
}
const what = (n: number) => plural(n, ['квартира или таунхаус', 'квартиры и таунхауса', 'квартир и таунхаусов']);

/** T01: H1 «Дом с горизонтом · Новостройки бизнес- и премиум-класса в Подмосковье — у воды, леса и реки» */
export function homeMeta(): ShowMeta {
  const base = meta('T01');
  const s = inSale();
  return {
    ...base,
    title: ['Окоём — новостройки у леса и воды в Подмосковье', 'Окоём — новостройки у леса и воды'],
    description: `Новостройки бизнес- и премиум-класса в Подмосковье у воды, леса и реки: ${what(s.count)} в продаже ${fromMln(s.min)} на ${dateText(s.asOf)}.`,
    descOptional: ['Планировки, цены и бесплатная бронь.'],
    h1: { main: 'Дом с горизонтом', rest: 'Новостройки бизнес- и премиум-класса в Подмосковье — у воды, леса и реки' },
  };
}

/** T02: H1 «Жилые комплексы «Окоёма» · Новостройки в Подмосковье — сданные и строящиеся» */
export function portfolioMeta(): ShowMeta {
  const base = meta('T02');
  const s = inSale();
  return {
    ...base,
    title: [`Новостройки в Подмосковье от застройщика: ${s.n} ЖК | Окоём`, `Новостройки в Подмосковье: ${s.n} ЖК | Окоём`],
    description: `Жилые комплексы «Окоёма» в Подмосковье — сданные и строящиеся: ${what(s.count)} в продаже ${fromMln(s.min)} на ${dateText(s.asOf)}.`,
    descOptional: ['Планировки, генпланы и ход строительства.', 'Не является офертой.'],
    h1: { main: 'Жилые комплексы «Окоёма»', rest: 'Новостройки в Подмосковье — сданные и строящиеся' },
  };
}
