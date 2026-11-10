import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { longestLots } from './h1-lib.mjs';
import { templateOf } from './templates.mjs';

describe('qa/h1-lib: лоты с самым длинным H1 (§6.7 «на лоте — по самым длинным nom», ревью qa r2 P2-4)', () => {
  it('по N на T08 и T08t — по длине текста H1 без тегов и .vh; прочие шаблоны — нет', () => {
    const dir = mkdtempSync(join(tmpdir(), 'okoem-h1-'));
    const lot = (url: string, h1: string) => {
      mkdirSync(join(dir, url), { recursive: true });
      writeFileSync(join(dir, url, 'index.html'), `<html><body><main><h1 class="lot__h">${h1}</h1></main></body></html>`);
    };
    try {
      const urls = {
        short: '/zhk/tihiy-zaton/kvartira/k4-9/',
        euro: '/zhk/tihiy-zaton/kvartira/k4-118/',
        studio: '/zhk/tihiy-zaton/kvartira/k1-2/',
      };
      expect(Object.values(urls).map(templateOf)).toEqual(['T08', 'T08', 'T08']);
      lot(urls.short, 'Пентхаус № 9');
      lot(urls.euro, '4-комнатная квартира (евро-5)<span class="vh">, корпус 4</span> № 118');
      lot(urls.studio, 'Квартира-студия&nbsp;№ 2');
      lot('/zhk/tihiy-zaton/', 'ЖК «Тихий затон» — самый длинный заголовок страницы комплекса');
      expect(longestLots(dir, 2)).toEqual([
        { key: 'T08:h1-1', url: urls.euro, h1: '4-комнатная квартира (евро-5) № 118' },
        { key: 'T08:h1-2', url: urls.studio, h1: 'Квартира-студия № 2' },
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
