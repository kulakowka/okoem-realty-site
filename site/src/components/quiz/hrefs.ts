// Шаблоны ссылок для карточек квиза (только SSR и тесты): `HREFS` выдачи catalog — url.* core с метками {z}, {k}, {n}.
// Квизу нужны лот и таунхаус (a, t): акции и планировки карточка не показывает — пустые, в конфиг страницы не едут.
import { HREFS } from '~/components/catalog/page';
import type { Hrefs } from './card';

export const lotHrefs = (): Hrefs => ({ a: HREFS.a, t: HREFS.t, o: '', p: '', ps: '' });
