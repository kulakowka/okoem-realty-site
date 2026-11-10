import { describe, expect, it } from 'vitest';
import { FORM_IDS } from '../types/contracts';
import { COMPOSITE, GOALS, leadGoal } from './goals';

describe('goals (80 §80.14, D58)', () => {
  it('leadGoal × 12 — в словаре и в «Лид (все)»', () => {
    for (const f of FORM_IDS) {
      const g = leadGoal(f, f === 'lot' ? 'book' : undefined);
      expect(GOALS).toHaveProperty(g);
      expect(g).toMatch(COMPOSITE.all);
    }
    expect(leadGoal('lot', 'book')).toBe('lead_booking');
    expect(leadGoal('lot', 'notify')).toBe('lead_lot');
    expect(leadGoal('viewing')).toBe('lead_viewing');
  });
  it('20 целей MVP; горячие — показ, бронь, без визита', () => {
    expect(Object.keys(GOALS)).toHaveLength(20);
    expect(['lead_viewing', 'lead_booking', 'lead_remote'].every((g) => COMPOSITE.hot.test(g))).toBe(true);
    expect(COMPOSITE.hot.test('lead_callback')).toBe(false);
  });
});
