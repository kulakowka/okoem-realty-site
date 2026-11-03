import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { ANCHOR, epoch, expand, legendAt } from './legend.ts';

const NB = ' ';

describe('legend: сдвиг дат (10 §10.3)', () => {
  it('Δ 0 — тождество', () => {
    const l = legendAt(ANCHOR);
    expect(l.delta).toBe(0);
    expect(l.d('2026-11-14')).toBe('2026-11-14');
    expect(l.m('2026-10')).toBe('2026-10');
    expect(l.q('2027-Q2')).toBe('2027-Q2');
    expect(l.y(2011)).toBe(2011);
    expect(l.asOf()).toBe(ANCHOR);
  });
  it('Δ 92 (2027-02-01): дни, месяц, квартал, год', () => {
    const l = legendAt('2027-02-01');
    expect(l.delta).toBe(92);
    expect(l.d('2026-11-14')).toBe('2027-02-14');
    expect(l.m('2026-10')).toBe('2027-01');
    expect(l.q('2027-Q2')).toBe('2027-Q3');
    expect(l.y(2011)).toBe(2011);
  });
  it('Δ 400 — год сдвигается на 1; квартал переходит через год', () => {
    const l = legendAt('2027-12-06');
    expect(l.delta).toBe(400);
    expect(l.y(2011)).toBe(2012);
    expect(l.q('2028-Q4')).toBe('2029-Q4');
    expect(legendAt('2027-02-01').q('2027-Q4')).toBe('2028-Q1');
  });
  it('квартал идёт вместе с днями: квартал q(qq) = квартал d(середина qq) на сетке Δ 0…365 (ревью data r1)', () => {
    const quarterOf = (iso: string) => `${iso.slice(0, 4)}-Q${Math.ceil(Number(iso.slice(5, 7)) / 3)}`;
    for (let delta = 0; delta <= 365; delta++) {
      const at = new Date(Date.parse(`${ANCHOR}T00:00:00Z`) + delta * 86_400_000).toISOString().slice(0, 10);
      const l = legendAt(at);
      for (const [qq, mid] of [
        ['2026-Q4', '2026-11-15'],
        ['2027-Q2', '2027-05-15'],
      ] as const)
        expect(l.q(qq), `${at} ${qq}`).toBe(quarterOf(l.d(mid)));
    }
    // эпоха 2026-12-17 (Δ 46): отчёт «от 15.12.2026» и его квартал — IV кв. 2026, а не I кв. 2027
    expect(legendAt('2026-12-17').q('2026-Q4')).toBe('2026-Q4');
  });
  it('мусор на входе — ошибка', () => {
    expect(() => legendAt('2026-13')).toThrow();
    expect(() => legendAt(ANCHOR).q('2027-Q5')).toThrow();
    expect(() => legendAt(ANCHOR).m('2026-1')).toThrow();
  });
});

describe('legend: эпоха из env и epoch.lock', () => {
  const dir = mkdtempSync(join(tmpdir(), 'okoem-legend-'));
  mkdirSync(join(dir, 'seo'));
  writeFileSync(join(dir, 'seo', 'epoch.lock'), '2026-12-01\n');
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('LEGEND_EPOCH главнее lock', () => {
    expect(epoch({ LEGEND_EPOCH: '2027-01-10', INDEXING_MODE: 'open', OKOEM_SITE_DIR: dir })).toBe('2027-01-10');
  });
  it('пусто: open/prod — из lock, closed — ANCHOR', () => {
    expect(epoch({ INDEXING_MODE: 'open', OKOEM_SITE_DIR: dir })).toBe('2026-12-01');
    expect(epoch({ INDEXING_MODE: 'prod', OKOEM_SITE_DIR: dir })).toBe('2026-12-01');
    expect(epoch({ INDEXING_MODE: 'closed', OKOEM_SITE_DIR: dir })).toBe(ANCHOR);
    expect(epoch({ LEGEND_EPOCH: ' ', OKOEM_SITE_DIR: join(dir, 'nope') })).toBe(ANCHOR);
  });
  it('кривая LEGEND_EPOCH — ошибка сборки', () => {
    expect(() => epoch({ LEGEND_EPOCH: '01.11.2026' })).toThrow();
  });
});

describe('legend: токены в текстах', () => {
  it('раскрывает {{d}}, {{m}}, {{q}}, {{y}} со сдвигом', () => {
    const l = legendAt('2027-02-01');
    expect(expand('Старт продаж — {{d 2026-11-14}}', l)).toBe(`Старт продаж — 14${NB}февраля 2027`);
    expect(expand('Отчёт за {{m 2026-10}}', l)).toBe('Отчёт за январь 2027');
    expect(expand('Ключи — {{q 2027-Q2}}', l)).toBe(`Ключи — III${NB}кв.${NB}2027`);
    expect(expand('С {{y 2011}} года', l)).toBe('С 2011 года');
    expect(expand('без токенов', l)).toBe('без токенов');
  });
});
