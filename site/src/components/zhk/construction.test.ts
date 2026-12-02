// Стройка complex: месяцы T11 из progress (D47), кадр только из манифеста, группы «корпус · этап · %», очереди и ввод,
// табло T24.
import { describe, expect, test } from 'vitest';
import { constructionOf, zhkView } from '~/lib/catalog/indexes';
import { STAGE_TEXT } from '~/lib/catalog/status';
import { NBSP } from '~/lib/format';
import { groupLine, groupRows, hubRow, lastBuild, monthsOf, pctRange, queuesBuild, readyLine, type BuildRow } from './construction';
import { SEP } from './data';

const all = () => true;

describe('месяцы стройки', () => {
  test('ТЗ: 4 месяца, новые сверху, заголовок «Октябрь 2026», проценты — ровно progress', () => {
    const ms = monthsOf('tz', all);
    const src = constructionOf('tz');
    expect(ms).toHaveLength(4);
    expect(ms.map((m) => m.date)).toEqual(src.map((c) => c.date));
    expect(ms[0]!.title).toMatch(/^[А-ЯЁ][а-яё]+ 20\d{2}$/u);
    for (const [i, m] of ms.entries()) expect(m.rows.map((r) => r.pct)).toEqual(src[i]!.progress.map((p) => p.pct));
  });
  test('этапы — словарь data STAGE_TEXT, у каркаса — этажи «9/9»', () => {
    const b = lastBuild('tz', all)!;
    expect(b.rows).toHaveLength(6);
    expect(b.rows.find((r) => r.short === 'К4')?.stage).toBe(`${STAGE_TEXT.frame} 9/9`);
    expect(b.rows.find((r) => r.short === 'К1')?.stage).toBe(STAGE_TEXT.engineering);
  });
  test('кадра нет в манифесте — media null (секция месяца только с процентами, 90 §90.15.6)', () => {
    const ms = monthsOf('tz', (id) => id !== 'tz-BUILD-1');
    expect(ms.find((m) => m.media === null)).toBeDefined();
    expect(ms.filter((m) => m.media !== null).every((m) => /^tz-BUILD-\d$/.test(m.media!))).toBe(true);
  });
  test('у сданных и presale стройки нет', () => {
    for (const z of ['sg', 'sl', 'vl'] as const) expect(lastBuild(z, all)).toBeNull();
  });
});

describe('группы «корпус · этап · %»', () => {
  const row = (n: number, stage: string, p: number): BuildRow => ({ short: `К${n}`, name: `Корпус ${n}`, pct: p, stage, queue: 'q' });
  test('подряд одинаковые — диапазоном корпусов, разные — отдельно', () => {
    const g = groupRows([
      row(1, 'фасад', 66),
      row(2, 'фасад', 66),
      row(3, 'фасад', 66),
      row(4, 'каркас 8/9', 43),
      row(5, 'каркас 7/8', 43),
    ]);
    expect(g.map(groupLine).map((x) => x.replaceAll(SEP, ' · '))).toEqual([
      `Корпуса 1–3 · фасад · 66${NBSP}%`,
      `Корпус 4 · каркас 8/9 · 43${NBSP}%`,
      `Корпус 5 · каркас 7/8 · 43${NBSP}%`,
    ]);
  });
  test('один этап, разный процент — одной строкой с диапазоном; другая очередь — своей строкой (ревью сайта r1 P2-16)', () => {
    const q2 = (n: number, stage: string, p: number): BuildRow => ({ ...row(n, stage, p), queue: 'q2' });
    const g = groupRows([
      row(1, 'инженерные системы', 75),
      row(2, 'инженерные системы', 78),
      row(3, 'инженерные системы', 71),
      q2(4, 'инженерные системы', 51),
    ]);
    expect(g.map(groupLine).map((x) => x.replaceAll(SEP, ' · '))).toEqual([
      `Корпуса 1–3 · инженерные системы · 71–78${NBSP}%`,
      `Корпус 4 · инженерные системы · 51${NBSP}%`,
    ]);
  });
  test('ТЗ, последний месяц: 6 корпусов → ≤ 4 строки', () => {
    expect(groupRows(lastBuild('tz', all)!.rows).length).toBeLessThanOrEqual(4);
  });
});

describe('очереди и ввод', () => {
  test('ТЗ: две очереди по 3 корпуса, срок ввода — квартал декларации', () => {
    const qs = queuesBuild('tz', lastBuild('tz', all)!);
    expect(qs.map((q) => q.title.replaceAll(NBSP, ' '))).toEqual(['1-я очередь · корпуса 1–3', '2-я очередь · корпуса 4–6']);
    expect(qs.every((q) => /^(I|II|III|IV) кв\. 20\d{2}$/u.test(q.ready.replaceAll(NBSP, ' ')))).toBe(true);
    expect(readyLine(qs)).toMatch(/^ввод по декларации: 1-я очередь — .+, 2-я — .+$/u);
    expect(readyLine(qs.slice(0, 1))).toMatch(/^ввод по декларации — /u);
  });
  test('диапазон готовности', () => {
    expect(pctRange([{ pct: 74 }, { pct: 74 }])).toBe(`74${NBSP}%`);
    expect(pctRange([{ pct: 53 }, { pct: 74 }])).toBe(`53–74${NBSP}%`);
  });
});

describe('табло T24', () => {
  test('строятся — готовность и ввод, ВЛ — ввод по декларации, сданные — годы ввода', () => {
    expect(hubRow(zhkView('tz'), all)).toMatchObject({ state: 'building', line: expect.stringMatching(/^готовность \d/u) });
    expect(hubRow(zhkView('vl'), all)).toMatchObject({ state: 'presale', line: expect.stringMatching(/^ввод — .+ по декларации$/u) });
    expect(hubRow(zhkView('sg'), all)).toMatchObject({ state: 'built', line: expect.stringMatching(/^ввод — 20\d{2} и 20\d{2}$/u) });
  });
});
