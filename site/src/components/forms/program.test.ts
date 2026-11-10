import { describe, expect, it } from 'vitest';
import { programOf } from './program';

describe('programOf — «Программа» формы mortgage по контексту (80 §80.4; ревью r1 spec P2-3)', () => {
  it('семейная — из калькулятора или способа покупки; иная программа калькулятора — рыночная; иначе — «Пока не знаю»', () => {
    expect(programOf({ calc: { program: 'family' } })).toBe('family');
    expect(programOf({ purchase: 'family' })).toBe('family');
    expect(programOf({ calc: { program: 'market' }, purchase: 'family' })).toBe('family');
    expect(programOf({ calc: { program: 'combo' } })).toBe('market');
    expect(programOf({ purchase: 'mortgage' })).toBe('unknown');
    expect(programOf({})).toBe('unknown');
  });
});
