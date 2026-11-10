import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { longestLots, lotFacts, riskLots } from './h1-lib.mjs';
import { templateOf } from './templates.mjs';

/** H1 лота как в сборке: `.main` (nom + №) и `.rest` (площадь, этаж, корпус) */
const h1 = (main: string, rest: string) =>
  `<h1> <span class="main"><span>${main}</span></span> <span class="rest"><span>${rest}</span></span> </h1>`;
const page = (head: string, price: string) =>
  `<html><body><header><span data-price>1 ₽</span></header><main>${head}<p class="lot-price"><span data-price> ${price} </span></p></main></body></html>`;

const U = {
  euro5: '/zhk/tihiy-zaton/kvartira/k4-118/',
  euro5b: '/zhk/tihiy-zaton/kvartira/k4-9/',
  euro3long: '/zhk/sosnovaya-gryada/kvartira/k11-14/',
  studio: '/zhk/tihiy-zaton/kvartira/k1-2/',
  th: '/zhk/sosnovaya-gryada/taunhaus/t3-1/',
  zhk: '/zhk/tihiy-zaton/',
};

describe('qa/h1-lib: лоты по риску раскладки (§6.7; ревью qa r1 P2-4, P2-16, P2-18)', () => {
  let dir = '';
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'okoem-h1-'));
    const lot = (url: string, html: string) => {
      mkdirSync(join(dir, url), { recursive: true });
      writeFileSync(join(dir, url, 'index.html'), html);
    };
    lot(U.euro5, page(h1('4-комнатная квартира (евро-5) № 118', '120 м² · 3-й этаж · корпус 4, ЖК «Тихий затон»'), '41 200 000 ₽'));
    lot(U.euro5b, page(h1('4-комнатная квартира (евро-5) № 9', '120 м² · 1-й этаж · корпус 4, ЖК «Тихий затон»'), '9 900 000 ₽'));
    // самый длинный H1 целиком — за счёт .rest; по .main он короче евро-5
    lot(
      U.euro3long,
      page(h1('2-комнатная (евро-3) № 14', '64,2 м² · 11-й этаж · корпус 11, ЖК «Сосновая гряда» — очень длинная строка'), '18 000 000 ₽'),
    );
    lot(U.studio, page('<h1 class="lot__h">Квартира-студия<span class="vh">, корпус 1</span>&nbsp;№ 2</h1>', '7 100 000 ₽'));
    lot(U.th, page(h1('Таунхаус № 1', '236,1 м² · участок 3,2 сот. · блок 3, ЖК «Сосновая гряда»'), '116 589 780 ₽'));
    lot(U.zhk, page('<h1>ЖК «Тихий затон» — самый длинный заголовок страницы комплекса</h1>', '—'));
    expect([U.euro5, U.euro5b, U.euro3long, U.studio, U.th, U.zhk].map(templateOf)).toEqual(['T08', 'T08', 'T08', 'T08', 'T08t', 'T03']);
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('lotFacts: .main без .rest и .vh, nom без «№ …», цена — из .lot-price в main, а не из шапки', () => {
    expect(lotFacts(page(h1('Пентхаус № 46', '210 м²'), '90 000 000 ₽'))).toEqual({
      h1: 'Пентхаус № 46 210 м²',
      main: 'Пентхаус № 46',
      rest: '210 м²',
      nom: 'Пентхаус',
      price: '90 000 000 ₽',
    });
    expect(lotFacts('<main>нет заголовка</main>')).toBeNull();
  });

  it('longestLots: по лоту на nom (самый длинный .main), длинные первыми; .rest не в счёт; T08t — свой шаблон', () => {
    expect(longestLots(dir, 10)).toEqual([
      { key: 'T08:h1-1', url: U.euro5, h1: '4-комнатная квартира (евро-5) № 118' },
      { key: 'T08:h1-2', url: U.euro3long, h1: '2-комнатная (евро-3) № 14' },
      { key: 'T08:h1-3', url: U.studio, h1: 'Квартира-студия № 2' },
      { key: 'T08t:h1-1', url: U.th, h1: 'Таунхаус № 1' },
    ]);
    // n — предел на шаблон: самые длинные nom
    expect(longestLots(dir, 1).map((x) => x.url)).toEqual([U.euro5, U.th]);
  });

  it('riskLots: топ по .main, .rest и цене на каждый шаблон — без повторов, страница ЖК не лот', () => {
    expect(riskLots(dir, 1)).toEqual([U.th, U.euro3long, U.euro5].sort());
    expect(riskLots(dir, 9)).toEqual([U.th, U.euro3long, U.euro5, U.euro5b, U.studio].sort());
  });
  it('riskLots: лот с самой длинной ценой при коротких .main и .rest — в выборке (мутант «без цены», ревью qa r2 P2-18)', () => {
    const d = mkdtempSync(join(tmpdir(), 'okoem-h1p-'));
    try {
      const lot = (url: string, html: string) => {
        mkdirSync(join(d, url), { recursive: true });
        writeFileSync(join(d, url, 'index.html'), html);
      };
      lot(U.euro5, page(h1('4-комнатная квартира (евро-5) № 118', '120 м² · 3-й этаж · корпус 4, ЖК «Тихий затон»'), '41 200 000 ₽'));
      lot(U.studio, page(h1('Студия № 2', '25 м²'), '120 450 000 ₽'));
      expect(riskLots(d, 1)).toEqual([U.euro5, U.studio].sort());
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  });
});
