// Сравнение (20 §20.21): дополнения страницы = LotView SSR, строки и колонки клиента = слоты lotSlots(), «Только
// различия», договор и ввод у сданных, студия и евро.
import { describe, expect, it } from 'vitest';
import raw from '~/.generated/catalog.json';
import { lotView } from '~/lib/catalog/indexes';
import { lotSlots, slotLotOf } from '~/lib/catalog/view';
import { area } from '~/lib/format';
import type { ClientCatalog } from '~/types/catalog';
import { STRIDE, cmpData, columns, outdoorText, rows } from './rows';

const c = raw as unknown as ClientCatalog;
const d = cmpData(c, (id) => lotView(id));
const col = (name: (typeof c.cols)[number]) => c.cols.indexOf(name);
const idOf = (i: number) => `${c.dict.b[c.rows[i]?.[col('b')] ?? -1]?.[0]}-${c.rows[i]?.[col('n')]}`;
const find = (f: (v: ReturnType<typeof lotView>) => boolean) => {
  const i = c.rows.findIndex((_, k) => f(lotView(idOf(k))));
  if (i < 0) throw new Error('нет лота');
  return i;
};
const value = (rs: ReturnType<typeof rows>, label: string) => rs.find((r) => r.label === label)?.cells;

describe('cmpData', () => {
  it('stride 3 на каждую строку JSON, планировки — все dict.fp', () => {
    expect(d.x).toHaveLength(c.rows.length * STRIDE);
    expect(d.fp).toHaveLength(c.dict.fp.length);
    expect(d.fp.every(([baths, out]) => baths >= 1 && out.length > 0)).toBe(true);
  });
  it('открытые пространства: «Терраса 14,2 м² · лоджия 4,1 м²», пусто — «Нет»', () => {
    expect(
      outdoorText([
        { type: 'terrace', area: 14.2, k: 0.3 },
        { type: 'loggia', area: 4.1, k: 0.5 },
      ]),
    ).toBe(`Терраса ${area(14.2)} · лоджия ${area(4.1)}`);
    expect(outdoorText([])).toBe('Нет');
  });
});

describe('rows / columns', () => {
  const studio = find((v) => v.studio && v.status === 'free');
  const built = find((v) => v.queue.saleState === 'built' && v.kind === 'apartment' && !v.euro && !v.studio);
  const euro = find((v) => v.euro && v.queue.saleState === 'sale');
  const idx = [studio, built, euro];

  it('колонки — слоты карточки', () => {
    const cols = columns(c, idx);
    const v = lotView(idOf(euro));
    expect(cols[2]).toMatchObject({ id: v.id, title: lotSlots(slotLotOf(v)).titleShort, href: v.url, plan: v.plan.svg });
  });
  it('значения = LotView SSR', () => {
    const rs = rows(c, d, idx);
    const [s, b, e] = idx.map((i) => lotView(idOf(i)));
    expect(rs.map((r) => r.label)).toEqual([
      'ЖК',
      'Корпус, этаж',
      'Комнат по ДДУ',
      'Спальни',
      'Площадь',
      'Жилая',
      'Кухня',
      'Санузлы',
      'Потолки',
      'Терраса, балкон',
      'Отделка',
      'Вид из окон',
      'Ввод дома',
      'Договор',
      'Цена',
      'Цена за м²',
      'Статус',
    ]);
    expect(value(rs, 'Комнат по ДДУ')).toEqual(['Студия', String(b?.roomsLegal), `${e?.roomsLegal} (евро-${e?.rooms})`]);
    expect(value(rs, 'Жилая')?.[1]).toBe(area(b?.areaLiving ?? 0));
    expect(value(rs, 'Санузлы')?.[2]).toBe(String(e?.bathrooms));
    expect(value(rs, 'Договор')).toEqual([s, b, e].map((v) => (v?.queue.saleState === 'built' ? 'Купля-продажа' : 'ДДУ')));
    expect(value(rs, 'Ввод дома')?.[1]).toBe('Дом сдан');
    expect(rs.find((r) => r.label === 'Цена')?.price).toBe(true);
    expect(value(rs, 'Цена')?.[0]).toBe(lotSlots(slotLotOf(s as NonNullable<typeof s>)).price);
  });
  it('«Только различия»: same — все колонки равны', () => {
    const twin = c.rows.findIndex((r, k) => k !== euro && r[col('fp')] === c.rows[euro]?.[col('fp')]);
    expect(twin).toBeGreaterThanOrEqual(0);
    const rs = rows(c, d, [euro, twin]);
    expect(rs.find((r) => r.label === 'ЖК')?.same).toBe(true);
    expect(rs.find((r) => r.label === 'Спальни')?.same).toBe(true);
    expect(rows(c, d, idx).find((r) => r.label === 'ЖК')?.same).toBe(false);
  });
});
