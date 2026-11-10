// Документы complex: карточка = docView() data, сводка без ИНН и ОГРН (D32), группы по очередям, B10, образцы компании.
import { describe, expect, test } from 'vitest';
import { docViews, zhkView } from '~/lib/catalog/indexes';
import { getQueueLegal } from '~/lib/catalog/indexes';
import { companyDocs, docCard, docGroups, docNo, eisgsHref, escrowBank, keyDocs } from './docs';

const IDS = ['tz', 'oy', 'vl', 'sg', 'sl'] as const;

describe('DocCard', () => {
  test('«№ … от …» — хвост line data; заголовок — title', () => {
    for (const d of docViews({})) {
      const c = docCard(d);
      expect(c.no).toMatch(/^№ \S+ от \d{2}\.\d{2}\.20\d{2}$/u);
      expect(`${c.title} ${c.no}`).toBe(d.line);
    }
    expect(() => docNo({ title: 'Б', line: 'А № 1 от 01.01.2026' })).toThrow();
  });
  test('сводка — 3–5 строк brief без ИНН и ОГРН', () => {
    for (const d of docViews({})) {
      const s = docCard(d).summary;
      expect(s.length).toBeGreaterThanOrEqual(3);
      expect(s.length).toBeLessThanOrEqual(5);
      expect(s.some((r) => /ИНН|ОГРН/u.test(r.v))).toBe(false);
      expect(s.every((r) => d.summary.includes(r))).toBe(true);
    }
  });
  test('PDF — ссылкой только при собранном файле; документы компании — без наш.дом.рф', () => {
    for (const d of docViews({})) {
      const c = docCard(d);
      expect(c.pdf === null).toBe(d.size === null);
      // разделитель — SEP (U+00A0 перед «·»): PDF собирается в prebuild (make-pdf, синк core)
      expect(c.meta).toMatch(d.size ? /^PDF\s·\s.+\s·\s\d+\sстр\.$/u : /^\d+\sстр\.$/u);
      expect(c.ext === null).toBe(d.zhk === null);
    }
  });
});

describe('группы T14', () => {
  test('каждый документ очередей сайта — ровно в одной группе', () => {
    for (const id of IDS) {
      const z = zhkView(id);
      const site = new Set(z.queues);
      const want = docViews({ projectId: id })
        .filter((d) => d.phaseIds.some((p) => site.has(p)))
        .map((d) => d.id)
        .sort();
      expect(
        docGroups(z)
          .flatMap((g) => g.docs.map((d) => d.id))
          .sort(),
      ).toEqual(want);
    }
  });
  test('ТЗ — одна группа двух очередей; СГ — по очереди + общие; ВЛ — только vl-1 (D82)', () => {
    const nb = (x: string) => x.replaceAll('\u00A0', ' ');
    expect(docGroups(zhkView('tz')).map((g) => nb(g.title))).toEqual(['1-я и 2-я очереди · корпуса 1–6 · строятся']);
    const sg = docGroups(zhkView('sg'));
    expect(sg.map((g) => g.status)).toEqual(['built', 'built', 'built']);
    expect(nb(sg[0]!.title)).toMatch(/^1-я очередь · .+ · сдана в 20\d{2}$/u);
    expect(sg.at(-1)!.title).toBe('Общие для обеих очередей');
    const vl = docGroups(zhkView('vl'));
    expect(vl.flatMap((g) => g.queues)).toEqual(['vl-1']);
    expect(nb(vl[0]!.title)).toMatch(/^1-я очередь · .+ · ввод — /u);
  });
  test('сданные — без эскроу и проектной декларации в заголовках и сводке (гейт [built])', () => {
    for (const id of ['sg', 'sl'] as const) {
      const text = docGroups(zhkView(id))
        .flatMap((g) => [g.title, ...g.docs.flatMap((d) => [d.title, ...d.summary.map((r) => `${r.k} ${r.v}`)])])
        .join(' ');
      expect(text).not.toMatch(/эскроу|проектн\p{L}* деклараци|срок\p{L}* ввода/iu);
    }
  });
  test('банк эскроу — у строящихся и presale, у сданных нет', () => {
    expect(escrowBank(zhkView('tz'))).toBeTruthy();
    expect(escrowBank(zhkView('vl'))).toBeTruthy();
    expect(escrowBank(zhkView('sl'))).toBeNull();
  });
});

describe('B10 и образцы компании', () => {
  test('B10: 4 документа, разрешение первым; у сданных — разрешение на ввод', () => {
    expect(keyDocs(zhkView('tz')).map((d) => d.type)).toEqual(['rns', 'declaration', 'zos', 'land']);
    expect(keyDocs(zhkView('sl'))[0]!.type).toBe('rve');
  });
  test('/dokumenty/: 4 образца компании — бронь, приёмка, передача, договор с УК', () => {
    expect(companyDocs().map((d) => d.type)).toEqual(['booking-sample', 'acceptance', 'transfer-act', 'uk-contract']);
  });
});

describe('наш.дом.рф — из данных (70 §70.3.3)', () => {
  test('строящиеся и presale — URL декларации очереди сайта; сданные — карточка ЕИСЖС документа', () => {
    for (const id of ['tz', 'oy', 'vl'] as const) {
      const z = zhkView(id);
      expect(eisgsHref([z])).toBe(getQueueLegal(z.queues[0]!).declaration?.url);
    }
    expect(eisgsHref([zhkView('sl')])).toMatch(/^https:\/\//u);
    expect(eisgsHref(IDS.map((id) => zhkView(id)))).toBe(eisgsHref([zhkView('tz')]));
  });
});
