import { describe, expect, it } from 'vitest';
import { applyKnown, keyOf } from './known.mjs';

describe('known.json (храповик)', () => {
  it('ключ без номеров строк и колонок', () => {
    expect(keyOf('[css-owner] src/styles/ui.css:338: .chips — x')).toBe('[css-owner] src/styles/ui.css: .chips — x');
    expect(keyOf('[html-validate] index.html:12:5 no-dup-id: dup')).toBe('[html-validate] index.html no-dup-id: dup');
  });
  it('известное — предупреждение с зоной, новое — ошибка, исчезнувшее — stale', () => {
    const known = { lint: { '[prettier] a.json': 'core', '[prettier] gone.json': 'data' } };
    expect(applyKnown('lint', ['[prettier] a.json', '[prettier] b.json'], known)).toEqual({
      errors: ['[prettier] b.json'],
      known: [{ e: '[prettier] a.json', zone: 'core' }],
      stale: ['[prettier] gone.json'],
    });
    expect(applyKnown('budget', ['[html] x'], known).errors).toEqual(['[html] x']);
  });
});
