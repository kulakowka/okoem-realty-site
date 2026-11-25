// Выдача из catalog.<hash>.json = проекции SSR (D18): Item ↔ LotView, бейджи строки = badgesFor(), слоты = lotSlots().
import { describe, expect, it } from 'vitest';
import { ANCHOR, legendAt } from '../legend.ts';
import { clientCatalog } from '../../../scripts/catalog/client-json.ts';
import { lotView, zhkView } from './indexes.ts';
import { loadCatalog } from './load.ts';
import { badgesFor, lotSlots, slotLotOf } from './status.ts';
import { FINISH_OPTION, rowBadges, rowCard, type CardCfg } from '../../components/catalog/cards.ts';
import { cardOf } from '../../components/catalog/card.ts';
import { HREFS } from '../../components/catalog/page.ts';
import type { FinishId } from '../../types/catalog.ts';
import * as data from '../../types/catalog.ts';
import { FEATURES, FINISH_IDS, PROJECT_IDS, VIEW_IDS, FEATURE_BIT, VIEW_BIT, decode, finishMask, glue } from './view.ts';
import { fixHyphens } from '../../../scripts/postbuild.mjs';

const cat = loadCatalog(legendAt(ANCHOR));
const c = clientCatalog(cat);
const items = decode(c);
const fb: CardCfg['fb'] = Object.fromEntries(c.dict.zk.map((z) => [z[0], FINISH_IDS.indexOf(zhkView(z[0], cat).finish)]));

describe('словари без zod', () => {
  it('= словари data и dict клиентского JSON (порядок — биты)', () => {
    expect([PROJECT_IDS, VIEW_IDS, FINISH_IDS, FEATURES]).toEqual([data.PROJECT_IDS, data.VIEW_IDS, data.FINISH_IDS, data.FEATURES]);
    expect([c.dict.vw, c.dict.fin, c.dict.ft]).toEqual([VIEW_IDS, FINISH_IDS, FEATURES]);
  });
});

describe('decode', () => {
  it('670 строк, id = LotView.id, порядок seq', () => {
    expect(items).toHaveLength(670);
    expect(items.map((it) => it.i)).toEqual(items.map((_, i) => i));
    for (const it of items) expect(lotView(it.id, cat).id).toBe(it.id);
  });
  it('поля фильтра = LotView', () => {
    for (const it of items) {
      const v = lotView(it.id, cat);
      expect([it.zhk, it.korpus, it.kind, it.price, it.area, it.floor, it.floors]).toEqual([
        v.zhk.id,
        v.building.n,
        v.kind === 'townhouse' ? 'townhouse' : 'flat',
        v.price,
        v.area,
        v.floor,
        v.floors,
      ]);
      expect(it.rooms).toBe(v.roomsLegal ?? 0);
      expect(it.euro).toBe(v.euro);
      expect(it.levels).toBe(v.levels);
      expect(it.top).toBe(v.floorTo ?? v.floor);
      expect(it.reserved).toBe(v.status === 'reserved');
      expect(it.built).toBe(v.queue.saleState === 'built');
      expect(it.ready).toBe(v.readyQuarter);
      expect(FINISH_IDS[it.fin]).toBe(v.finish);
      expect(it.hz).toBe(Math.round(v.view.horizonKm * 10));
      // колонки vw и ft читают фильтр и B19 (texts.ts): мутация клиентского JSON не проходит (ящик data r1 adversary)
      expect(it.vw, `${it.id} vw`).toBe(v.views.reduce((m, x) => m | (1 << VIEW_BIT[x]), 0));
      expect(it.ft, `${it.id} ft`).toBe(v.features.reduce((m, x) => m | (1 << FEATURE_BIT[x]), 0));
      // pm — бит акции лота в dict.pm (чип и фильтр «Акция»)
      const pm = c.dict.pm.findIndex((p) => p[0] === v.promo?.slug);
      expect(it.pm, `${it.id} pm`).toBe(pm < 0 ? 0 : 1 << pm);
    }
  });
});

describe('карточка строки = SSR', () => {
  it('бейджи rowBadges = badgesFor() на всех 670', () => {
    for (const it of items) {
      const v = lotView(it.id, cat);
      const ssr = badgesFor({ lot: v }, { baseFinish: zhkView(v.zhk.id, cat).finish }).map(({ kind, text }) => ({ kind, text }));
      expect(rowBadges(c, it, fb), it.id).toEqual(ssr);
    }
  });
  it('«Отделка — опция» при фильтре отделки (20 §20.4, §20.8.2): клиент = cardOf SSR, текст = слот finish', () => {
    let n = 0;
    for (const finish of [['final'], ['final', 'design'], ['prefinish']] as FinishId[][]) {
      const fm = finishMask(finish);
      for (const it of items) {
        const v = lotView(it.id, cat);
        const ssr = cardOf(v, finish).badges.map(({ kind, text }) => ({ kind, text }));
        expect(rowBadges(c, it, fb, fm), `${it.id} ${finish}`).toEqual(ssr);
        if (ssr.some((b) => b.text === FINISH_OPTION)) {
          n++;
          expect(lotSlots(slotLotOf(v)).finish).toBe(FINISH_OPTION);
          expect(finish).not.toContain(v.finish);
        }
      }
    }
    expect(n).toBeGreaterThan(200); // ТЗ с предчистовой и СЛ без отделки при finish=final (ревью r3 spec P1-3)
  });
  it('слоты rowCard = lotSlots(slotLotOf(LotView))', () => {
    for (const it of items) expect(rowCard(c, it, { fb, h: HREFS }).slots, it.id).toEqual(lotSlots(slotLotOf(lotView(it.id, cat))));
  });
});

describe('glue (строка карточки)', () => {
  it('«·» не начинает строку; неразрывный дефис — обычный + U+2060, postbuild не добавляет узлов в заголовок-ссылку', () => {
    const t = glue('2\u2011комнатная (евро\u20113) · 64,8 м²');
    expect(t).toBe('2-\u2060комнатная (евро-\u20603)\u00a0· 64,8 м²');
    const h = `<html><body><h3><a href="/">${t}</a></h3></body></html>`;
    expect(fixHyphens(h)).toBe(h);
  });
});
