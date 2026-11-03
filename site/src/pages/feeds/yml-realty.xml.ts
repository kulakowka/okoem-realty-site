// /feeds/yml-realty.xml — YML «Квартиры в ЖК» Вебмастера (50 §50.10, D92): ЖК, строки-группы по комнатным T05,
// строки-планировки; URL лотов (T08 — c) и признаковых T05 нет. Строим всегда, не отправляем.
import type { APIRoute } from 'astro';
import { feedCtx, feedResponse } from './_lib/endpoint.ts';
import { forbiddenInYml, yml } from './_lib/feeds.ts';
import { checkYml } from './_lib/spec.ts';

export const GET: APIRoute = async () => {
  const ctx = await feedCtx();
  const xml = yml(ctx);
  return feedResponse(xml, checkYml(xml, { forbid: forbiddenInYml(ctx.site) }), 'yml-realty.xml');
};
