// Кадры витрин complex (D95, 40 §40.9.5): вертикаль object-position по focus манифеста (класс `*--fy{0…100}`, inline
// style запрещён) и запись видео V1. Манифест — lib/images (core): до media — фикстура с плейсхолдерами.

export type FocusStep = 0 | 25 | 50 | 75 | 100;

/** Фокус манифеста: доли `[x, y]` media (90 §90.15.2) или строка `«68% 55%»` фикстуры core */
export type Focus = string | readonly [number, number];
/** Вертикаль фокуса шагом 25 % (30 §30.9.4): `[0.68, 0.55]` · «68% 55%» → 50; нет или не разобрать — 50 */
export function focusY(focus?: Focus): FocusStep {
  const y = Array.isArray(focus)
    ? Number(focus[1]) * 100
    : Number(/^\s*[\d.]+%\s+([\d.]+)%\s*$/.exec(typeof focus === 'string' ? focus : '')?.[1] ?? 50);
  return (Math.min(4, Math.max(0, Math.round((Number.isFinite(y) ? y : 50) / 25))) * 25) as FocusStep;
}

/** Запись V1 манифеста (§7.3 А5): kind video, постер, размеры, два файла */
export interface VideoRecord {
  kind: 'video';
  poster: string;
  w: number;
  h: number;
  av1: string;
  h264: string;
}
const isVideo = (x: unknown): x is VideoRecord => {
  const v = x as Partial<VideoRecord> | null;
  return !!v && v.kind === 'video' && typeof v.av1 === 'string' && typeof v.h264 === 'string' && !!v.w && !!v.h;
};
/** V1 из манифеста; нет записи (до media) — undefined: hero без острова и кнопки */
export const videoOf = (m: Record<string, unknown>, id = 'V1'): VideoRecord | undefined => (isVideo(m[id]) ? m[id] : undefined);
