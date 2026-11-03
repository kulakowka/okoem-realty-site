import { describe, expect, it } from 'vitest';
import { IMG, articleCover, clampWidths, coverCrop, frameOf, isSmall, manifest } from './images.ts';

describe('images: пресеты и манифест (90 §90.15.3, §7.3 Г)', () => {
  it('srcset не шире источника: ширины прижимаются к мастеру, не выбрасываются', () => {
    expect(clampWidths([1440, 2560], 2528)).toEqual([1440, 2528]);
    expect(clampWidths([1440, 2560], 2304)).toEqual([1440, 2304]);
    expect(clampWidths([320, 640], 600)).toEqual([320, 600]);
    expect(clampWidths([1080, 1440], 900)).toEqual([900]);
  });
  it('метка ИИ «s» — по месту вывода: coverRow 96 px и zhkMenu; полноширинные места — «m»', () => {
    expect(isSmall(IMG.coverRow)).toBe(true);
    expect(isSmall(IMG.zhkMenu)).toBe(true);
    expect(isSmall({ sizes: '(min-width:64em) 120px, 96px' })).toBe(true);
    for (const p of [IMG.heroHome, IMG.heroZhk, IMG.zhkGrid, IMG.gallery, IMG.cover, IMG.interior]) expect(isSmall(p), p.name).toBe(false);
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
    expect(articleCover('tz-EXT').sources[0]?.widths).toEqual([540, 720, 1080, 1440]); // у кадров манифеста ~16x9 есть
    expect(isSmall(IMG.newsTile)).toBe(true);
    expect(() => frameOf('tz-EXT', 'nope')).toThrow(/\[img-crop\]/);
  });
});
