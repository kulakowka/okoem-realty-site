// Модель бара страницы — barModel() по пути, профилю и данным каркаса: MobileBar её рисует, Base по ней добирает
// шаблоны #lead для Primary (pageLeadForms, 80 §80.1).
import type { BarProfile } from '~/types/contracts';
import { match } from '~/lib/routes';
import { pubOf } from '~/lib/published';
import { lotView } from '~/lib/catalog/indexes';
import { company, zhkBySlug } from './chrome-data';
import { barModel, type BarModel } from './bar';
import type { ViewingTo } from './cta';

export function pageBar(o: { profile: BarProfile; path: string; quiz?: boolean; viewing?: ViewingTo }): BarModel {
  const m = match(o.path);
  const lotId = o.profile === 'lot' ? pubOf(o.path)?.ctx.lot : undefined;
  return barModel({
    profile: o.profile,
    t: m?.route.t,
    way: m?.route.t === 'T18' ? m.params.way : undefined,
    zhk: m?.params.zhk ? zhkBySlug(m.params.zhk) : undefined,
    phone: company.phone,
    quiz: o.quiz,
    lotStatus: lotId ? lotView(lotId).status : undefined,
    viewing: o.viewing,
  });
}
