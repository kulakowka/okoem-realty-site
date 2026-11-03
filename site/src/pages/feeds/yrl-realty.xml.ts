// /feeds/yrl-realty.xml — «Яндекс Недвижимость», профиль realty (50 §50.10, D92): строим всегда, не отправляем.
// Заголовки (noindex, application/xml) — FILES в lib/routes.ts.
import type { APIRoute } from 'astro';
import { coordsAllowed, feedCtx, feedProd, feedResponse } from './_lib/endpoint.ts';
import { yrl } from './_lib/feeds.ts';
import { checkYrl } from './_lib/spec.ts';

export const GET: APIRoute = async () => {
  const xml = yrl(await feedCtx());
  return feedResponse(xml, checkYrl(xml, { coords: coordsAllowed(), prod: feedProd() }), 'yrl-realty.xml');
};
