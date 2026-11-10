import { describe, expect, it } from 'vitest';
import {
  ARTICLE_FRAME,
  IMG,
  NEWS_LEAD,
  NEWS_TILE,
  SIZES_3,
  articleCover,
  clampWidths,
  coverCrop,
  frameOf,
  aiBadgeSize,
  focusClass,
  manifest,
} from './images.ts';

describe('images: пресеты и манифест (90 §90.15.3, §7.3 Г)', () => {
  it('srcset не шире источника: ширины прижимаются к мастеру, не выбрасываются', () => {
    expect(clampWidths([1440, 2560], 2528)).toEqual([1440, 2528]);
    expect(clampWidths([1440, 2560], 2304)).toEqual([1440, 2304]);
    expect(clampWidths([320, 640], 600)).toEqual([320, 600]);
    expect(clampWidths([1080, 1440], 900)).toEqual([900]);
  });
  it('метка ИИ по месту вывода: «s» < 160 px везде, «auto» — через порог (меню, плитка ленты), иначе «m»', () => {
    expect(aiBadgeSize(IMG.coverRow)).toBe('s');
    expect(aiBadgeSize({ sizes: '(min-width:64em) 120px, 96px' })).toBe('s');
    expect(aiBadgeSize(IMG.zhkMenu)).toBe('m'); // ≥ 211 px на всех ширинах меню (ревью r2: «ИИ» был на 170–243)
    // плитка ленты content (NEWS_TILE): 96 px строкой < 37.5em, шире — SIZES_3
    expect(aiBadgeSize(NEWS_TILE)).toBe('auto');
    expect(NEWS_TILE.sizes).toBe(SIZES_3.replace(/calc\(100vw - 32px\)$/, '96px'));
    expect(aiBadgeSize({ sizes: '(min-width:64em) 320px, 96px' })).toBe('auto');
    expect(aiBadgeSize({ sizes: '160px' })).toBe('m');
    expect(aiBadgeSize(IMG.gallery)).toBe('auto'); // плитка сетки T13 158 px на 360 (ревью media r1 design)
    for (const p of [IMG.heroHome, IMG.heroZhk, IMG.zhkGrid, IMG.cover, IMG.interior, NEWS_LEAD, ARTICLE_FRAME])
      expect(aiBadgeSize(p), p.name).toBe('m');
  });
  it('фокус кадра: .img--fx-* .fy-* шагом 25 %, центр без класса (30 §30.9.4)', () => {
    expect(focusClass([0.5, 0.5])).toEqual([]);
    expect(focusClass([0.68, 0.4])).toEqual(['img--fx-75']);
    expect(focusClass([0.1, 0.9])).toEqual(['img--fx-0', 'fy-100']);
    expect(focusClass([1.2, -0.1])).toEqual(['img--fx-100', 'fy-0']);
  });
  it('манифест media: 13 полей у каждой записи, focus — доли, кропы пресетов есть', () => {
    for (const [id, f] of Object.entries(manifest)) {
      expect(Object.keys(f).sort(), id).toEqual(
        ['ai', 'alt', 'caption', 'dominant', 'focus', 'h', 'horizonY', 'kind', 'placeholder', 'sha256', 'src', 'w', 'zhk'].sort(),
      );
      expect(
        f.focus.every((x) => x >= 0 && x <= 1),
        id,
      ).toBe(true);
    }
    expect(frameOf('tz-EXT', '4x3').src).toMatch(/\.jpg$/);
    // обложка статьи 16:9: кроп ~16x9 у мастера 3:2, сам мастер 16:9 — без кропа; иначе [img-crop]
    expect(coverCrop('x', { 'x~16x9': { w: 1600, h: 900 }, x: { w: 1500, h: 1000 } })).toBe('16x9');
    expect(coverCrop('y', { y: { w: 1920, h: 1080 } })).toBeUndefined();
    expect(() => coverCrop('z', { z: { w: 1500, h: 1000 } })).toThrow(/\[img-crop\]/);
    // у кадров манифеста ~16x9 есть; 768w — кандидат LH mobile (721 px, 60 §60.9)
    expect(articleCover('tz-EXT').sources[0]?.widths).toEqual([540, 720, 768, 1080, 1440]);
    expect(() => frameOf('tz-EXT', 'nope')).toThrow(/\[img-crop\]/);
  });
});
