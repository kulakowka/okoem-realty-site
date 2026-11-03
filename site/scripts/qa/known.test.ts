import { describe, expect, it } from 'vitest';
import { applyKnown, keyOf, knownCount } from './known.mjs';

describe('known.json (храповик)', () => {
  it('ключ без номеров строк и колонок, файлы _astro — по кадру без хешей', () => {
    expect(keyOf('[css-owner] src/styles/ui.css:338: .chips — x')).toBe('[css-owner] src/styles/ui.css: .chips — x');
    expect(keyOf('[html-validate] index.html:12:5 no-dup-id: dup')).toBe('[html-validate] index.html no-dup-id: dup');
    expect(keyOf('[iptc] /_astro/olhovyy-yar-fasad-4x3.3a3dcd0c.BQO72H8O_1cj5o0.avif: нет XMP')).toBe(
      '[iptc] /_astro/olhovyy-yar-fasad-4x3…avif: нет XMP',
    );
    expect(keyOf('[iptc] /_astro/vl-EXT~m115.zqsO-sjf_Z6jQFg.avif: нет XMP')).toBe('[iptc] /_astro/vl-EXT…avif: нет XMP');
    expect(keyOf('[frame] /_astro/frame.BsaXXVES.js')).toBe('[frame] /_astro/frame…js');
  });
  it('известное — предупреждение с зоной, новое — ошибка, исчезнувшее — stale', () => {
    const known = { lint: { '[prettier] a.json': 'core', '[prettier] gone.json': { zone: 'data', n: 1 } } };
    expect(applyKnown('lint', ['[prettier] a.json', '[prettier] b.json'], known)).toEqual({
      errors: ['[prettier] b.json'],
      known: [{ e: '[prettier] a.json', zone: 'core' }],
      stale: ['[prettier] gone.json'],
    });
    expect(applyKnown('budget', ['[html] x'], known).errors).toEqual(['[html] x']);
  });
  it('счётчик: сверх n — ошибка (одна запись не глушит 25 нарушений), меньше n — «уменьшить»', () => {
    const known = { 'html-validate': { '[html-validate] a.html no-inline-style: x': { zone: 'core', n: 2 } } };
    const e = (l: number) => `[html-validate] a.html:${l}:1 no-inline-style: x`;
    const r = applyKnown('html-validate', [e(1), e(2), e(3)], known);
    expect(r.known).toHaveLength(2);
    expect(r.errors).toEqual(['[html-validate] a.html:3:1 no-inline-style: x (сверх known.json: известно 2, core)']);
    expect(applyKnown('html-validate', [e(1)], known).stale).toEqual(['[html-validate] a.html no-inline-style: x (n 2 → 1)']);
    expect(knownCount({ a: { x: 'core', y: { zone: 'data', n: 3 } } })).toBe(4);
  });
});
