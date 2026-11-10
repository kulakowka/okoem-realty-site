// «Записаться на показ» каркаса (80 §80.1): ◇ при форме viewing на странице, #zayavka на странице записи, иначе ссылка
import { describe, expect, it } from 'vitest';
import { hasInlineViewing, viewingCta, viewingTo } from './cta';

describe('viewingTo (80 §80.1)', () => {
  it('форма viewing шаблоном или inline (сегмент B14) — диалог; на /zapis-na-prosmotr/ — якорь; иначе — ссылка', () => {
    expect(viewingTo({ path: '/zhk/', leadForms: ['viewing'] })).toBe('dialog');
    expect(viewingTo({ path: '/zhk/tihiy-zaton/', html: '<input type="radio" name="seg" value="viewing">' })).toBe('dialog');
    expect(viewingTo({ path: '/zapis-na-prosmotr/', leadForms: ['viewing'] })).toBe('anchor');
    expect(viewingTo({ path: '/karta-sayta/' })).toBe('link');
  });
  it('главная — диалог всегда (B14 T01 с сегментом viewing; до него — шаблон #lead)', () => {
    expect(viewingTo({ path: '/' })).toBe('dialog');
    expect(hasInlineViewing('<lead-form id="zayavka" class="lead lead--viewing">')).toBe(true);
    expect(hasInlineViewing('<lead-form class="lead lead--callback">')).toBe(false);
  });
  it('кнопка диалога — commandfor="lead" value="viewing"; ссылка — без data-ctx', () => {
    expect(viewingCta('dialog', 'header').attrs).toMatchObject({ commandfor: 'lead', command: 'show-modal', value: 'viewing' });
    expect(viewingCta('link', 'bar').attrs).toEqual({ href: '/zapis-na-prosmotr/', 'data-place': 'bar' });
  });
});
