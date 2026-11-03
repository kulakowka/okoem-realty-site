import { describe, expect, it } from 'vitest';
import { facetForms, isTip, slugPrefix, typeForms } from './morph.ts';

describe('morph: TYPE (50 §50.8, D21)', () => {
  it('префикс слага: площадь и вариант отрезаются', () => {
    expect(slugPrefix('2e-44m')).toBe('2e');
    expect(slugPrefix('dom-na-kryshe-204m')).toBe('dom-na-kryshe');
    expect(slugPrefix('3k-86m-2')).toBe('3k');
  });
  it('{r}k и евроформаты {m}e — по roomsLegal', () => {
    expect(typeForms('3k-86m', 3)).toEqual({ nom: '3-комнатная квартира', gen: '3-комнатной квартиры', short: '3-комнатная' });
    expect(typeForms('2e-44m', 1)).toEqual({
      nom: '1-комнатная квартира (евро-2)',
      gen: '1-комнатной квартиры (евро-2)',
      short: 'Евродвушка',
    });
    expect(typeForms('3e-72m', 2).short).toBe('Евротрёшка');
    expect(typeForms('5e-104m', 4)).toMatchObject({ nom: '4-комнатная квартира (евро-5)', short: 'Евро-5' });
  });
  it('студия и особые форматы', () => {
    expect(typeForms('studiya-36m', null)).toEqual({ nom: 'Квартира-студия', gen: 'квартиры-студии', short: 'Студия' });
    expect(typeForms('penthaus-186m', 4).gen).toBe('пентхауса');
    expect(typeForms('taunhaus-196m', 3).nom).toBe('Таунхаус');
    expect(typeForms('dom-na-kryshe-316m', 5).gen).toBe('дома на крыше');
    expect(typeForms('siti-villa-240m', 4).gen).toBe('сити-виллы');
    expect(() => typeForms('6x-10m', 1)).toThrow(/morph/);
  });
});

describe('morph: FACET (50 §50.8)', () => {
  it('комнатность: евро-хвост только при евроформатах в выдаче (D21)', () => {
    expect(facetForms('1-komnatnye', { euro: true })).toMatchObject({
      h1: '1-комнатные квартиры и евродвушки',
      h1b: '1-комнатные квартиры',
      crumb: '1-комнатные',
    });
    expect(facetForms('2-komnatnye', { euro: true }).h1).toBe('2-комнатные квартиры и евротрёшки');
    expect(facetForms('3-komnatnye', { euro: true }).h1).toBe('3-комнатные квартиры');
    expect(facetForms('1-komnatnye').h1).toBe('1-комнатные квартиры');
  });
  it('крошка — без слова «квартиры», особые «Студии» и «Сдача в {yyyy}»', () => {
    expect(facetForms('studii').crumb).toBe('Студии');
    expect(facetForms('s-terrasoy').crumb).toBe('С террасой');
    expect(facetForms('sdacha-2027')).toMatchObject({ h1: 'Квартиры со сдачей в 2027 году', crumb: 'Сдача в 2027' });
    expect(facetForms('pod-semeynuyu-ipoteku').crumb).toBe('Под семейную ипотеку');
  });
  it('ключ интента находится в H1 подборки', () => {
    for (const f of [
      'studii',
      '1-komnatnye',
      'penthausy',
      's-terrasoy',
      's-otdelkoy',
      's-patio',
      'dvuhurovnevye',
      'gotovye',
      'sdacha-2028',
      'pod-semeynuyu-ipoteku',
      's-vysokimi-potolkami',
      'taunhausy',
    ]) {
      const x = facetForms(f);
      expect(x.kw.test(x.h1), f).toBe(true);
    }
    expect(() => facetForms('5-komnatnye-plus')).toThrow(/morph/);
    expect(isTip('studii')).toBe(true);
    expect(isTip('gotovye')).toBe(false);
  });
});
