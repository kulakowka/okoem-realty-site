// Общее у эндпоинтов фидов (только сборка Astro): адрес сайта, кадры ЖК (JPEG ≈ 1440w через <Img>-конвейер core),
// реестр опубликованного и первые даты URL (D93), самопроверка структуры — ошибка формата роняет build (50 §50.10, 60 §60.15).
import { INDEXING_MODE } from 'astro:env/server';
import { PUBLIC_SITE_URL } from 'astro:env/client';
import { SITE_DEMO } from '../../../components/layout/chrome-data.ts';
import { zhkView } from '../../../lib/catalog/indexes.ts';
import { getCatalog } from '../../../lib/catalog/load.ts';
import { isPublicState } from '../../../lib/catalog/status.ts';
import { manifest, render, type ImgPreset } from '../../../lib/images.ts';
import { firstSeen, isPublished } from '../../../lib/published.ts';
import { PROJECT_IDS, type ProjectId } from '../../../types/catalog.ts';
import { FEED_FRAMES, type FeedCtx } from './feeds.ts';

/** Один кандидат 1440w без кропа: мастер кадра целиком (рендеры — без надписей, 06 §6) */
const FEED_PRESET: ImgPreset = { name: 'feed', sizes: '1440px', sources: [{ widths: [1440] }] };

/** Кадры ЖК фидов: только ЖК с очередью sale/built (presale и concept в фидах нет) */
async function pictures(): Promise<FeedCtx['pictures']> {
  const out: Partial<Record<ProjectId, string[]>> = {};
  for (const zk of PROJECT_IDS.filter((z) => isPublicState(zhkView(z).saleState))) {
    const ids = FEED_FRAMES.map((k) => `${zk}-${k}`).filter((id) => manifest[id]);
    out[zk] = await Promise.all(ids.map(async (id) => (await render(id, FEED_PRESET)).img.src));
  }
  return out;
}

export async function feedCtx(): Promise<FeedCtx> {
  const site = (PUBLIC_SITE_URL ?? import.meta.env.SITE ?? '').replace(/\/+$/, '');
  if (!/^https:\/\//.test(site)) throw new Error(`[feeds] PUBLIC_SITE_URL не https: «${site}»`);
  return { cat: getCatalog(), site, demo: SITE_DEMO, pictures: await pictures(), isPublished, firstSeen };
}

/** Ответ фида: XML без ошибок структуры и полноты, иначе — ошибка сборки со списком (первые 20) */
export function feedResponse(xml: string, errors: string[], name: string): Response {
  if (errors.length) throw new Error(`[feeds] ${name}: ${errors.length} ошибок структуры\n${errors.slice(0, 20).join('\n')}`);
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}

/**
 * Рабочий prod (не демо): координаты разрешены (50 §50.6), ID Яндекса обязаны быть ненулевыми (10 §10.25).
 * Демо в любом режиме — нет (D64: координат в демо нет). Параметры — для теста матрицы режим × демо
 */
export const feedProd = (mode: string | undefined = INDEXING_MODE, demo: boolean = SITE_DEMO): boolean => mode === 'prod' && !demo;
/** Координаты — только prod вне демо (50 §50.6, D64) */
export const coordsAllowed = (mode: string | undefined = INDEXING_MODE, demo: boolean = SITE_DEMO): boolean => feedProd(mode, demo);
