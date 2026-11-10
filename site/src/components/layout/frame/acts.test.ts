// Снимок ♡ (80 §80.12): {id, t, p, fp} по карточке — как favSnapshot catalog (без DOM: заглушки closest/querySelector)
import { describe, expect, it } from 'vitest';
import { snap } from './acts';

const attr = (v: Record<string, string>) => ({ getAttribute: (a: string) => v[a] ?? null });
function card(price: string, plan?: { src?: string; href?: string }) {
  const c = {
    querySelector: (sel: string) =>
      sel === '[data-price]' ? (price ? { textContent: price } : null) : plan ? attr(plan as Record<string, string>) : null,
  };
  return { closest: () => c } as unknown as Element;
}

describe('actions: снимок ♡', () => {
  it('цена из [data-price], планировка из src плана (зеркальная -m — та же)', () => {
    expect(snap(card('24 512 000 ₽', { src: '/plans/tz-2e-64m-m.svg' }), 'tz-k4-118', 7)).toEqual({
      id: 'tz-k4-118',
      t: 7,
      p: 24_512_000,
      fp: 'tz-2e-64m',
    });
    expect(snap(card('9 900 000 ₽', { href: '/plans/oy-1k-38m.svg#plan' }), 'oy-k2-15', 1)).toMatchObject({
      p: 9_900_000,
      fp: 'oy-1k-38m',
    });
  });
  it('нет цены, плана или карточки — только id и t', () => {
    expect(snap(card(''), 'x', 1)).toEqual({ id: 'x', t: 1 });
    expect(snap({ closest: () => null } as unknown as Element, 'y', 2)).toEqual({ id: 'y', t: 2 });
  });
});
