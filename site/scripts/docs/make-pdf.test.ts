// PDF-образцы по-настоящему (10 §10.20, 70 §70.15.4): make-pdf.mjs (из кеша — без Chrome) → 29 PDF ≤ 150 КБ,
// страниц = doc.pages, «Образец · демо» в pdftotext каждой страницы, Title и Lang=ru, tagged, шрифты — встроенные
// подмножества CID без Type 3, лексика 70 §70.8–70.9 по тексту PDF, манифест = файлы. Без poppler — пропуск.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { getCatalog } from '../../src/lib/catalog/load.ts';
import { docFiles, docPage, docView } from '../../src/lib/catalog/indexes.ts';
import { lexicon, normalize } from './lexicon.ts';
import { MAX_BYTES, pdfPages } from './pdf.ts';

const SITE = process.cwd();
const has = (bin: string) => spawnSync(bin, ['-v']).error === undefined;
const poppler = has('pdftotext') && has('pdfinfo') && has('pdffonts');
const cat = getCatalog();
const pub = (file: string) => join(SITE, 'public', file);
const run = (bin: string, ...args: string[]) => execFileSync(bin, args, { encoding: 'utf8' });

describe.skipIf(!poppler)('make-pdf: 29 PDF-образцов', () => {
  beforeAll(() => {
    execFileSync(process.execPath, ['scripts/docs/make-pdf.mjs'], { cwd: SITE, stdio: 'pipe', timeout: 240_000 });
  }, 240_000);

  it('29 файлов по documents.json, каждый ≤ 150 КБ, страниц = doc.pages', () => {
    expect(cat.documents).toHaveLength(29);
    for (const d of cat.documents) {
      const f = pub(d.file);
      expect(existsSync(f), d.file).toBe(true);
      expect(statSync(f).size, d.id).toBeLessThanOrEqual(MAX_BYTES);
      expect(pdfPages(readFileSync(f)), d.id).toBe(d.pages);
    }
  });

  it('«Образец · демо» и URL страницы — в тексте каждой страницы (70 §70.15.4)', () => {
    for (const d of cat.documents)
      for (let p = 1; p <= d.pages; p++) {
        const text = normalize(run('pdftotext', '-f', String(p), '-l', String(p), '-layout', pub(d.file), '-')).replace(/\s+/g, ' ');
        expect(text, `${d.id} стр. ${p}`).toContain('Образец · демо. Документ вымышлен: номера, даты и реквизиты — заглушки.');
        expect(text, `${d.id} стр. ${p}`).toContain(`${docPage(d, cat)} `);
        expect(text.includes('Действующие документы — на наш.дом.рф.'), `${d.id} стр. ${p}`).toBe(d.projectId !== null);
      }
  });

  it('Title, Lang=ru, tagged; шрифты встроены подмножеством, без Type 3', () => {
    for (const d of cat.documents) {
      const f = pub(d.file);
      const info = run('pdfinfo', f);
      expect(info, d.id).toMatch(/Title:\s+.+ · Образец · демо/);
      expect(info, d.id).toMatch(/Tagged:\s+yes/);
      expect(readFileSync(f).toString('latin1'), d.id).toContain('/Lang (ru)');
      const fonts = run('pdffonts', f).split('\n').slice(2).filter(Boolean);
      expect(fonts.length, d.id).toBeGreaterThan(0);
      for (const row of fonts) {
        expect(row, d.id).toMatch(/^[A-Z]{6}\+(?:Onest|SourceSerif4)\S*\s+CID TrueType\s+Identity-H\s+yes yes yes/);
      }
    }
  });

  it('лексика по тексту PDF: lint-ads и lint-content — 0 (70 §70.8–70.9)', () => {
    const bad = cat.documents.flatMap((d) => lexicon(run('pdftotext', pub(d.file), '-')).map((e) => `${d.id}: ${e}`));
    expect(bad).toEqual([]);
  });

  it('манифест src/.generated/documents.json = файлы; docView отдаёт размер', () => {
    const m = docFiles();
    expect(m?.epoch).toBe(cat.asOf);
    expect(Object.keys(m!.files).sort()).toEqual(cat.documents.map((d) => d.id).sort());
    for (const d of cat.documents) {
      const buf = readFileSync(pub(d.file));
      const f = m!.files[d.id]!;
      expect(f, d.id).toEqual({
        file: d.file,
        bytes: buf.byteLength,
        pages: d.pages,
        sha256: createHash('sha256').update(buf).digest('hex'),
      });
      expect(docView(d, cat).size, d.id).toMatch(/^\d+\sКБ$/u);
    }
  });
});
