// Строки OG (30 §30.16.3, D62): тексты — 70 (§70.15) и 50 (§50.8); имя, локация и слоган ЖК — из projects.yaml
// (как у ZhkCard: «{шоссе} · {км} км» и первая «фишка» usp). Сверка с core — scripts/media/og.test.ts.

/** Dz `og` (70 §70.15.2) = DEMO_OG_TEXT в components/ui/disclaimer.ts */
export const DEMO_OG = 'Демо · Визуализация · ИИ';
/** razdel-* (30 §30.16.3) = DemoBar < 64em без ссылки (70 §70.15.1) */
export const RAZDEL_NOTE = 'Демо-проект · компания вымышленная';
/**
 * Вторая строка под Dz у кадров: ИИ уже назван в Dz `og` («… · ИИ»), второе «ИИ» подряд — повтор (ревью r1 P2-7);
 * строка говорит о вымышленной компании, как у razdel
 */
export const DEMO_LINE = RAZDEL_NOTE;
/** D82: на кадрах vl дома 2-й очереди — условно (подпись vl-EXT, коротко для OG) */
export const VL2_LINE = 'Дома 2-й очереди показаны условно';

/** Заголовки razdel-* = og:image:alt (OG_ALT в lib/seo.ts): alt называет то, что написано на картинке */
export const RAZDEL = {
  'razdel-kvartiry': 'Квартиры в жилых комплексах «Окоёма»',
  'razdel-kak-kupit': 'Как купить квартиру в «Окоёме»',
  'razdel-novosti': 'Новости и журнал «Окоёма»',
  'razdel-o-kompanii': 'О компании «Окоём»',
};

/** default (T01, T02, T24, T28, T29): бренд-идея и H1 главной (50 §50.8), кадр vl-EXT */
export const DEFAULT_OG = {
  frame: 'vl-EXT',
  title: 'Дом с горизонтом',
  /** n — число ЖК в projects.yaml */
  sub: (n) => `${n} жилых комплексов в Подмосковье`,
};

/** zhk-{slug}: кадр {z}-EXT, оговорки снизу; vl — с D82 */
export const zhkNotes = (zhk) => [DEMO_OG, DEMO_LINE, ...(zhk === 'vl' ? [VL2_LINE] : [])];
