import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkTemplates, delivered, distFile, loadTemplates, pendingAt, selectTemplates, STATE_IDS } from './templates.mjs';

const all = loadTemplates();

describe('templates.json (D98, §7.3 А6)', () => {
  it('схема, match(url).t = t и уникальные URL — без сборки', () => {
    expect(checkTemplates(all, null).errors).toEqual([]);
  });
  it('покрытие ядра §6.1', () => {
    const keys = all.map((e) => e.key);
    for (const k of [
      'T01',
      'T02',
      'T03:tz',
      'T03:sl',
      'T03:vl',
      'T04:tz',
      'T04:sl',
      'T05',
      'T06',
      'T07:sale',
      'T07:presale',
      'T08:free',
      'T08:reserved',
    ])
      expect(keys).toContain(k);
    for (const t of [
      'T08t',
      'T09k',
      'T10',
      'T11',
      'T12',
      'T13',
      'T14',
      'T15',
      'T15q',
      'T16',
      'T17',
      'T19',
      'T20',
      'T22',
      'T23a',
      'T24',
      'T25',
      'T26',
      'T28d',
      'T29e',
    ])
      expect(all.some((e) => e.t === t)).toBe(true);
    for (const v of ['o-kompanii', 'kontakty', 'zapis-na-prosmotr', 'faq']) expect(keys).toContain(`T27:${v}`);
    expect(keys).toEqual(expect.arrayContaining(['T18:semeynaya-ipoteka', 'T18:rassrochka', 'T29:izbrannoe', 'T29:sravnenie']));
    expect(all.find((e) => e.key === 'T29:sravnenie')?.fixture).toBe('cmp-2');
  });
  it('ключ: t у единственной записи, t:variant у нескольких', () => {
    expect(all.find((e) => e.url === '/')?.key).toBe('T01');
    expect(all.find((e) => e.url === '/zhk/vysokiy-lug/')?.key).toBe('T03:vl');
  });
  it('выборка по t, ключу и all; неизвестный — ошибка', () => {
    expect(selectTemplates(all, ['T03']).map((e) => e.key)).toEqual(['T03:tz', 'T03:sl', 'T03:vl']);
    expect(selectTemplates(all, ['T08:free']).map((e) => e.url)).toEqual(['/zhk/tihiy-zaton/kvartira/k4-118/']);
    expect(selectTemplates(all, ['all'])).toHaveLength(all.length);
    // у зоны без эталонов (qa, data, plans) — пусто, а не все (ревью qa r1 P2-11)
    expect(selectTemplates(all, [])).toEqual([]);
    expect(() => selectTemplates(all, ['T99'])).toThrow(/нет эталона/);
  });
});

describe('сдача и pending (D112)', () => {
  const list = loadTemplates([
    { t: 'T27', url: '/karta-sayta/', variant: 'karta-sayta', lcp: 'h1' },
    { t: 'T27', url: '/faq/', variant: 'faq', lcp: 'h1', pending: true },
    { t: 'T15', url: '/kvartiry/', variant: 'main', lcp: 'h1', pending: true },
    { t: 'T15q', url: '/kvartiry/?zhk=tz', variant: 'query', lcp: 'h1', pending: true },
    { t: 'T08', url: '/zhk/tihiy-zaton/kvartira/k4-118/', variant: 'free', lcp: 'h1' },
  ]);
  it('QA_DELIVERED снимает pending у ключа и шаблона', () => {
    const d = delivered(list, { QA_DELIVERED: 'T27:faq, T15' });
    expect(d.filter((e) => e.pending).map((e) => e.key)).toEqual(['T15q']);
    expect(delivered(list, {})).toBe(list);
  });
  it('pendingAt: по URL эталона (вариант), иначе по шаблону', () => {
    expect(pendingAt(list, '/karta-sayta/')).toBe(false);
    expect(pendingAt(list, '/faq/#q1')).toBe(true);
    expect(pendingAt(list, '/kvartiry/?zhk=tz')).toBe(true);
    // T27 без своей записи — шаблон ждёт, пока pending хоть один вариант
    expect(pendingAt(list, '/o-kompanii/')).toBe(true);
    // лот без записи: T08 сдан — пропуск запрещён
    expect(pendingAt(list, '/zhk/tihiy-zaton/kvartira/k4-9/')).toBe(false);
  });
  it('states — из STATE_IDS', () => {
    const bad = loadTemplates([{ t: 'T15', url: '/kvartiry/', variant: 'main', lcp: 'h1', states: ['filters-open', 'nope'] }]);
    expect(checkTemplates(bad, null).errors).toEqual([`[templates] T15 /kvartiry/: состояние «nope» вне ${STATE_IDS.join(' · ')}`]);
  });
});

describe('checkTemplates по dist', () => {
  const dist = mkdtempSync(join(tmpdir(), 'okoem-tpl-'));
  writeFileSync(join(dist, '404.html'), '<!doctype html>');
  mkdirSync(join(dist, 'kvartiry'));
  writeFileSync(join(dist, 'kvartiry', 'index.html'), '<!doctype html>');
  const list = loadTemplates([
    { t: 'T29e', url: '/404.html', variant: '404', lcp: 'h1' },
    { t: 'T15q', url: '/kvartiry/?zhk=tz', variant: 'query', lcp: 'h1', pending: true },
    { t: 'T15', url: '/kvartiry/studii/', variant: 'bad', lcp: 'h2' },
    { t: 'T02', url: '/zhk/', variant: 'main', lcp: 'h1' },
    { t: 'T04', url: '/zhk/tihiy-zaton/kvartiry/', variant: 'tz', lcp: 'h1, [data-disclaimer]', pending: true },
  ]);
  it('нет в dist, неверный t и lcp — ошибки; pending с файлом — предупреждение', () => {
    const r = checkTemplates(list, dist);
    expect(r.errors).toEqual([
      '[templates] T15 /kvartiry/studii/: lcp «h2» вне img[data-lcp] · h1 · [data-price] · [data-disclaimer] · .lede',
      '[templates] T15 /kvartiry/studii/: match(url).t = T16',
      '[templates] T15 /kvartiry/studii/: сдан, нет в dist',
      '[templates] T02 /zhk/: сдан, нет в dist',
    ]);
    expect(r.warnings).toEqual(['[templates] T15q /kvartiry/?zhk=tz: страница есть — снять pending после сдачи зоны']);
  });
  it('distFile: каталог → index.html, query отбрасывается', () => {
    expect(distFile('/d', '/kvartiry/?zhk=tz')).toBe('/d/kvartiry/index.html');
    expect(distFile('/d', '/404.html')).toBe('/d/404.html');
  });
});
