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
  it('квартал — + round(Δ/91) (D7, 10 §10.3): Δ 45 — на месте, Δ 46 — следующий (посадочные sdacha-* data)', () => {
    expect(legendAt('2026-12-16').q('2027-Q4')).toBe('2027-Q4');
    expect(legendAt('2026-12-17').q('2027-Q4')).toBe('2028-Q1');
    expect(legendAt('2027-01-31').q('2026-Q4')).toBe('2027-Q1'); // Δ 91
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
  it('несуществующая дата — ошибка «нет такой даты», не сдвиг от соседней (ревью data r1)', () => {
    for (const e of ['2026-02-30', '2026-04-31', '2026-13-01', '2026-00-10', '2027-02-29'])
      expect(() => epoch({ LEGEND_EPOCH: e }), e).toThrow(`legend: нет такой даты «${e}»`);
    expect(epoch({ LEGEND_EPOCH: '2028-02-29' })).toBe('2028-02-29');
    expect(() => legendAt('2026-11-31')).toThrow('нет такой даты');
  });
  it('мусор в epoch.lock — ошибка с путём lock', () => {
    const bad = mkdtempSync(join(tmpdir(), 'okoem-legend-bad-'));
    mkdirSync(join(bad, 'seo'));
    try {
      for (const v of ['2026-02-30', 'вчера', '2026-1-01']) {
        writeFileSync(join(bad, 'seo', 'epoch.lock'), `${v}\n`);
        expect(() => epoch({ INDEXING_MODE: 'open', OKOEM_SITE_DIR: bad }), v).toThrow(/legend: .* в .*epoch\.lock$/);
      }
      writeFileSync(join(bad, 'seo', 'epoch.lock'), '\n'); // пустой lock — как его нет (scripts/seo/epoch.mjs --print)
      expect(epoch({ INDEXING_MODE: 'open', OKOEM_SITE_DIR: bad })).toBe(ANCHOR);
    } finally {
      rmSync(bad, { recursive: true, force: true });
    }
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
