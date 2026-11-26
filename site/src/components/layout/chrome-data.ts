// Данные каркаса — адаптер над lib/catalog (data, §7.3 А2–А3): компания, ЖК (ZhkView), очереди (QueueLegal), дата
// рынка, гейт галереи. Шапка, мега-меню, #menu, подменю ЖК, бар, футер, оговорки и published() читают только отсюда.
// Даты легенды в проекциях уже сдвинуты на эпоху сборки (lib/legend.ts, D7) — здесь их не сдвигаем.
// Голый Node (published() читают скрипты гейтов): относительные импорты с .ts, без алиасов и astro:*.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, getCatalog } from '../../lib/catalog/load.ts';
import { getQueueLegal, queuesOf, zhkView } from '../../lib/catalog/indexes.ts';
import type { ProjectId, QueueLegal, ZhkView } from '../../types/catalog.ts';

/** Компания (D96, §7.3 А3); при site.demo все channels.*.url — /o-proekte/#messendzhery (D84) */
export const company = getCatalog().company;

/** Сайт в демо-режиме (§8 п. 1): DemoBar, «(демо…)», «Демо-проект.» */
export const SITE_DEMO = true;

/** Рынок: дата снимка market.json (не сдвигается, D7) */
export const MARKET_FETCHED_AT = getCatalog().market.fetchedAt;

/** Порядок ЖК в каркасе и портфеле (20 §20.6): строящиеся, старт продаж, сданные */
export const ZHK_ORDER: readonly ProjectId[] = ['tz', 'oy', 'vl', 'sl', 'sg'];

/** ЖК каркаса — проекция ZhkView (D82: ВЛ — только vl-1); concept-only ЖК нет */
export const ZHK: readonly ZhkView[] = ZHK_ORDER.map((id) => zhkView(id)).filter((z) => z.saleState !== 'concept');
export const zhkBySlug = (slug: string) => ZHK.find((z) => z.slug === slug);
export const zhkById = (id: ProjectId) => ZHK.find((z) => z.id === id);

export { getQueueLegal, queuesOf, type QueueLegal };

// ── Гейт галереи T13 (50 §50.3): ≥ 6 кадров ЖК в манифесте media (src/data/media-manifest.json) ──

/** Виды кадров галереи по порядку T13 (90 §90.15.6); стройка и рамы не входят */
export const GALLERY_KINDS = ['ext', 'aer', 'yard', 'lobby', 'amen', 'th', 'roof', 'det', 'int', 'fin', 'view'] as const;
export const GALLERY_MIN = 6;

interface ManifestFrame {
  zhk?: string | null;
  kind?: string;
  alt?: string;
}
let frames: Record<string, ManifestFrame> | undefined;
function manifest(): Record<string, ManifestFrame> {
  if (frames) return frames;
  frames = JSON.parse(readFileSync(join(DATA_DIR, 'media-manifest.json'), 'utf8')) as Record<string, ManifestFrame>;
  return frames;
}
/** Пары почти одинаковых видов (media `same-as.json`: кадр → его двойник): в галерее — одна плита на пару */
let sameAs: Record<string, string> | undefined;
function twins(): Record<string, string> {
  const file = join(DATA_DIR, '..', 'assets', 'media', 'same-as.json');
  return (sameAs ??= existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>) : {});
}
/**
 * Кадры галереи ЖК: мастера (без кропов `~`) с zhk и видом галереи, в порядке T13; кадр-двойник из `same-as.json` — без
 * своей плиты, если его пара в галерее (просьба complex r1 п. 5: счётчик подменю и «Все N» = T13 и лента)
 */
export function galleryFrames(zhk: ProjectId): string[] {
  const order = new Map<string, number>(GALLERY_KINDS.map((k, i) => [k, i]));
  const m = manifest();
  const same = twins();
  return Object.entries(m)
    .filter(([id, f]) => !id.includes('~') && f.zhk === zhk && order.has(f.kind ?? ''))
    .filter(([id]) => !(same[id] && m[same[id]]?.zhk === zhk))
    .sort(([a, x], [b, y]) => (order.get(x.kind ?? '') ?? 0) - (order.get(y.kind ?? '') ?? 0) || (a < b ? -1 : 1))
    .map(([id]) => id);
}
export const galleryCount = (zhk: ProjectId): number => galleryFrames(zhk).length;
/** Виды кадров галереи ЖК (рубрики T13 в title и description — только те, где есть кадры; ревью complex final spec) */
export const galleryKinds = (zhk: ProjectId): ReadonlySet<string> => new Set(galleryFrames(zhk).map((id) => manifest()[id]?.kind ?? ''));
/** alt кадра манифеста («ИИ-визуализация: …», D80) — og:image:alt (90 §90.15.6) */
export const frameAlt = (id: string): string | undefined => manifest()[id]?.alt;
