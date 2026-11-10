// qa/cli.mjs: хранилище эталона (ревью qa r1 P2-18) — fixtureOf и seed в браузере через h2: фикстура только в своей
// вкладке, следующая вкладка того же контекста — с чистым хранилищем, переходы внутри вкладки ввод не сбрасывают.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FIXTURES } from '../../e2e/fixture-data.ts';
import { context, fixtureOf, launch, seed } from './cli.mjs';
import { fixtureDist } from './fixture-dist.ts';

describe('qa/cli: fixtureOf', () => {
  it('фикстура templates.json → её localStorage; неизвестная и без фикстуры — пусто', () => {
    expect(fixtureOf({ fixture: 'cmp-2' })).toEqual(FIXTURES['cmp-2'].local);
    expect(Object.keys(fixtureOf({ fixture: 'fav-2' })).length).toBeGreaterThan(0);
    expect(fixtureOf({ fixture: 'нет-такой' })).toEqual({});
    expect(fixtureOf({})).toEqual({});
  });
});

describe('qa/cli: seed в браузере', () => {
  let fx: Awaited<ReturnType<typeof fixtureDist>>;
  let browser: Awaited<ReturnType<typeof launch>>;
  beforeAll(async () => {
    fx = await fixtureDist({});
    browser = await launch();
  }, 60_000);
  afterAll(async () => {
    await browser?.close();
    await fx?.stop();
  }, 60_000);

  const keys = (p: import('playwright').Page) => p.evaluate(() => Object.keys(localStorage).sort());

  it('фикстура — в своей вкладке; новая вкладка того же контекста — чистое хранилище; reload ввод не сбрасывает', async () => {
    const ctx = await context(browser, 360, 640, { baseURL: fx.base });
    try {
      const a = await ctx.newPage();
      await seed(a, { fixture: 'cmp-2' });
      await a.goto('/');
      expect(await keys(a)).toEqual(Object.keys(FIXTURES['cmp-2'].local).sort());
      // ввод сценария внутри вкладки переживает переход: сид — один раз на вкладку
      await a.evaluate(() => localStorage.setItem('qa:typed', '1'));
      await a.reload();
      expect(await keys(a)).toContain('qa:typed');
      // следующий эталон без фикстуры в общем контексте ширины — фикстура и ввод не протекают
      const b = await ctx.newPage();
      await seed(b, {});
      await b.goto('/');
      expect(await keys(b)).toEqual([]);
    } finally {
      await ctx.close();
    }
  }, 90_000);
});
