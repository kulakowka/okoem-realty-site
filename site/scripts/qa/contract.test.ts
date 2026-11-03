import { describe, expect, it } from 'vitest';
import { checkFile, contractIssues, stripComments } from './contract.mjs';

describe('qa/contract: канон §7.3 по src', () => {
  it('data-* — только из §7.3 Е (и data-nosnippet); комментарии не считаются', () => {
    expect(checkFile('src/a.astro', '<p data-price data-nosnippet>1</p>')).toEqual([]);
    expect(checkFile('src/a.astro', '<p data-track>1</p>')).toEqual(['[contract] src/a.astro:1: data-track вне §7.3 Е']);
    expect(checkFile('src/a.ts', '// data-track — нельзя\nel.dataset.lot')).toEqual([]);
    expect(checkFile('src/a.ts', 'el.dataset.surface')).toEqual(['[contract] src/a.ts:1: dataset.surface (data-surface) вне §7.3 Е']);
  });
  it('commandfor — только диалоги §7.3 Д; якоря <a> — канон и локальные', () => {
    expect(checkFile('src/a.astro', '<button commandfor="lead" command="show-modal">')).toEqual([]);
    expect(checkFile('src/a.astro', '<button commandfor="write">')).toEqual([
      '[contract] src/a.astro:1: commandfor="write" — не диалог §7.3 Д',
    ]);
    expect(checkFile('src/a.astro', '<a href="#raschet">x</a><a href="#k2-e7">y</a><a href="#q12">z</a>')).toEqual([]);
    expect(checkFile('src/a.astro', '<a class="x" href="#calc">x</a>')).toEqual(['[contract] src/a.astro:1: якорь #calc вне §7.3 Д']);
  });
  it('остров: тег и папка — по ISLANDS, define с тем же тегом', () => {
    const ok = "customElements.define('fav-list', class extends HTMLElement {});";
    expect(checkFile('src/components/catalog/islands/fav-list.ts', ok)).toEqual([]);
    expect(checkFile('src/components/lot/islands/fav-list.ts', ok)).toEqual([
      '[contract] src/components/lot/islands/fav-list.ts: остров <fav-list> — папка catalog, не lot',
    ]);
    expect(checkFile('src/components/catalog/islands/engine.ts', 'export {}')).toEqual([
      '[contract] src/components/catalog/islands/engine.ts: остров <engine> вне §7.3 Ж (новый остров — только через ядро)',
      "[contract] src/components/catalog/islands/engine.ts: нет customElements.define('engine')",
    ]);
  });
  it('stripComments не трогает URL в строках', () => {
    expect(stripComments("const u = 'https://x.ru/'; // data-zzz")).toBe("const u = 'https://x.ru/'; ");
  });
  it('репозиторий: src соответствует канону', () => expect(contractIssues()).toEqual([]));
});
