import { describe, expect, it } from 'vitest';
import { CODE_ABC, CODE_RE, leadCode } from './code';

describe('leadCode (80 §80.6.2)', () => {
  it('10 000 кодов — по регэкспу, без похожих символов', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 10_000; i++) {
      const c = leadCode();
      expect(c).toMatch(CODE_RE);
      seen.add(c);
    }
    expect(seen.size).toBeGreaterThan(9_990);
    expect(CODE_ABC).toHaveLength(31);
    expect(CODE_ABC).not.toMatch(/[01ILO]/);
  });
  it('байты ≥ 248 отбрасываются: распределение ровное', () => {
    let n = 0;
    const fill = (a: Uint8Array) => a.map(() => (n++ % 2 ? 255 : 0));
    expect(leadCode(fill)).toBe('AAAAAA');
  });
});
