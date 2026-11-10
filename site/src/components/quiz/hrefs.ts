// Шаблоны ссылок на лот для карточек квиза (только SSR и тесты): url.lot() с метками → {zhk}, {k}, {n}. В клиент
// таблица маршрутов не идёт (card.ts подставляет значения в шаблон).
import { url } from '~/lib/routes';
import type { LotHrefs } from './card';

const Z = 'zzzz';
const K = 97;
const N = 4321;
const tpl = (kind: 'apartment' | 'townhouse') =>
  url.lot({ zhk: Z, kind, korpus: K, number: N }).replace(Z, '{zhk}').replace(String(N), '{n}').replace(String(K), '{k}');

export const lotHrefs = (): LotHrefs => ({ apartment: tpl('apartment'), townhouse: tpl('townhouse') });
