// Кадры витрин complex (D95, 40 §40.9.5): вертикаль object-position по focus манифеста (класс `*--fy{0…100}`, inline
// style запрещён) и запись видео V1. Манифест — lib/images (core): до media — фикстура с плейсхолдерами.

export type FocusStep = 0 | 25 | 50 | 75 | 100;

/** Фокус манифеста: доли `[x, y]` media (90 §90.15.2) или строка `«68% 55%»` фикстуры core */
export type Focus = string | readonly [number, number];
/**
 * Координата фокуса (0 — x, 1 — y) шагом 25 %: `[0.68, 0.55]` · «68% 55%»; нет или не разобрать — 50. `floor` — вниз:
 * кадр в боксе шире кропа режется сверху и снизу, и вниз — верх объёма (кровля) остаётся в боксе (просьба media r1)
 */
function focusStep(focus: Focus | undefined, axis: 0 | 1, floor = false): FocusStep {
  const v = Array.isArray(focus)
    ? Number(focus[axis]) * 100
    : Number(/^\s*([\d.]+)%\s+([\d.]+)%\s*$/.exec(typeof focus === 'string' ? focus : '')?.[axis + 1] ?? 50);
  const k = (Number.isFinite(v) ? v : 50) / 25;
  return (Math.min(4, Math.max(0, floor ? Math.floor(k + 1e-9) : Math.round(k))) * 25) as FocusStep;
}
/** Вертикаль фокуса шагом 25 % (30 §30.9.4): `[0.68, 0.55]` · «68% 55%» → 50; `floor` — вниз (0,45 → 25) */
export const focusY = (focus?: Focus, floor = false): FocusStep => focusStep(focus, 1, floor);
/** Горизонталь фокуса шагом 25 %: hero ≥ 64em, где бокс не совпадает с пропорцией кропа (ревью media r2) */
export const focusX = (focus?: Focus): FocusStep => focusStep(focus, 0);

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

/**
 * Кадр месяца стройки (B08, T11): кроп `{id}~16x9` со сдвигом (`.x563y101.` в имени файла — media кадрирует корпуса у
 * месяцев «как соседний»: tz-BUILD-4, oy-BUILD-3), иначе мастер — месяцы не повторяют друг друга (просьба media r2 п. 3)
 */
export const buildFrame = (m: Readonly<Record<string, { src?: string } | undefined>>, id: string): string =>
  /\.x\d+y\d+\./.test(m[`${id}~16x9`]?.src ?? '') ? `${id}~16x9` : id;
