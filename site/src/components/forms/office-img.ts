// Кадр офиса продаж G-OFFICE (90 §90.8.2, тир A; ревью r1 design P1-1) — пресеты мест зоны для <Img>: все ниже первого
// экрана и lazy (LCP T27 — h1). /kontakty/ — полоса 21:9 во всю ширину контейнера; /zapis-na-prosmotr/ — 4:5 колонкой
// 4/12 в «Перед показом» (< 64em — 3:2 во всю ширину); карточка офиса B14 — 3:2 над именем (5/12). Метка
// «Визуализация · ИИ» и alt «ИИ-визуализация: …» — <Img> по manifest.ai (70 §70.15.3).
import type { ImgPreset } from '~/lib/images';

const MOB = '(width < 64em)';
const DESK = '(width >= 64em)';

export const OFFICE_IMG = {
  band: {
    name: 'officeBand',
    sizes: '(min-width:100em) 1440px, (min-width:64em) calc(100vw - 128px), calc(100vw - 32px)',
    sources: [
      { media: MOB, crop: '3x2', widths: [540, 720, 1080] },
      { media: DESK, crop: '21x9', widths: [1080, 1440, 1920, 2528] },
    ],
  },
  tips: {
    name: 'officeTips',
    sizes: '(min-width:100em) 459px, (min-width:64em) calc((100vw - 128px) / 3), calc(100vw - 32px)',
    sources: [
      { media: MOB, crop: '3x2', widths: [540, 720, 1080] },
      { media: DESK, crop: '4x5', widths: [360, 540, 720, 1080] },
    ],
  },
  card: {
    name: 'officeCard',
    sizes: '(min-width:100em) 570px, (min-width:64em) 36vw, calc(100vw - 32px)',
    sources: [{ crop: '3x2', widths: [360, 540, 720, 1080] }],
  },
} as const satisfies Record<string, ImgPreset>;
