// PDF-образцы по-настоящему (10 §10.20, 70 §70.15.4): makePdfs() во временный каталог (public/ и манифест сборки тест
// не трогает; кеш .cache/pdf общий — папка версии браузера, ключ по sha256 HTML) → 29 PDF ≤ 150 КБ, страниц = doc.pages,
// «Образец · демо» в pdftotext каждой страницы, Title и Lang=ru, tagged, шрифты — встроенные подмножества CID без Type 3,
// лексика 70 §70.8–70.9 по тексту PDF, манифест = файлы; детерминизм (даты = эпоха, Creator без ОС, кеш той же версии
// Chrome) и checkPdfs(). Без poppler — пропуск.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getCatalog } from '../../src/lib/catalog/load.ts';
import { docFiles, docPage, docView } from '../../src/lib/catalog/indexes.ts';
import { lexicon, normalize } from './lexicon.ts';
import {
  MAX_BYTES,
  RENDER_VERSION,
  checkPdfs,
  chromeVersion,
  engineTag,
  makePdfs,
  pdfPages,
  pruneCache,
  renderEngine,
  renderPdfs,
  sampleHtml,
  stampPdf,
  type MakeResult,
} from './pdf.ts';

const ROOT = process.cwd();
const SITE = 'https://okoem.demo.antonkulakov.com';
const has = (bin: string) => spawnSync(bin, ['-v']).error === undefined;
const poppler = has('pdftotext') && has('pdfinfo') && has('pdffonts');
const cat = getCatalog();
const run = (bin: string, ...args: string[]) => execFileSync(bin, args, { encoding: 'utf8' });
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

describe('stampPdf: метаданные без часов и ОС машины (SPEC §3 п. 4, D7)', () => {
  const info = (date: string, creator: string) =>
    Buffer.from(`%PDF-1.4\n1 0 obj\n<</Creator (${creator})\n/CreationDate (${date})\n/ModDate (${date})>>\nendobj\n`, 'latin1');
  it('даты → эпоха 00:00 МСК, Creator → «Okoem make-pdf», длина файла та же', () => {
    const src = info("D:20261103205611+04'00'", 'Mozilla/5.0 \\(Macintosh; Intel Mac OS X 10_15_7\\) HeadlessChrome/156.0.0.0');
    const out = stampPdf(src, '2026-11-01').toString('latin1');
    expect(out).toContain("/CreationDate (D:20261101000000+03'00')");
    expect(out).toContain("/ModDate (D:20261101000000+03'00')");
    expect(out).toMatch(/\/Creator \(Okoem make-pdf +\)/);
    expect(out).not.toMatch(/Mac OS|HeadlessChrome/);
    expect(out.length).toBe(src.length);
    // часовой пояс машины не важен: +00'00' и −05'00' дают тот же файл
    expect(stampPdf(info("D:20261103162003+00'00'", 'x'.repeat(40)), '2026-11-01')).toEqual(
      stampPdf(info("D:20261102110003-05'00'", 'x'.repeat(40)), '2026-11-01'),
    );
  });
  it('нет полей Skia — ошибка, а не молча недетерминированный файл', () => {
    expect(() => stampPdf(Buffer.from('%PDF-1.4\n', 'latin1'), '2026-11-01')).toThrow(/CreationDate/);
  });
});

describe('ключ кеша: версия браузера (Chrome m156 → m158 дал другие байты при том же HTML)', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'okoem-pdf-engine-'));
  afterAll(() => rmSync(tmp, { recursive: true, force: true }));

  it('chromeVersion(): версия из файлов браузера без запуска; нет файла или версии — null', () => {
    let bin: string;
    if (process.platform === 'darwin') {
      const app = join(tmp, 'Google Chrome.app', 'Contents');
      mkdirSync(join(app, 'MacOS'), { recursive: true });
      bin = join(app, 'MacOS', 'Google Chrome');
      writeFileSync(bin, '');
      writeFileSync(
        join(app, 'Info.plist'),
        '<plist><dict><key>CFBundleName</key><string>Chrome</string>\n\t<key>CFBundleShortVersionString</key>\n\t<string>158.0.8127.38</string></dict></plist>',
      );
    } else if (process.platform === 'win32') {
      mkdirSync(join(tmp, '156.0.8078.1'), { recursive: true });
      mkdirSync(join(tmp, '158.0.8127.38'), { recursive: true });
      bin = join(tmp, 'chrome.exe');
      writeFileSync(bin, '');
    } else {
      bin = join(tmp, 'chrome');
      writeFileSync(bin, '#!/bin/sh\necho "Google Chrome 158.0.8127.38 "\n');
      chmodSync(bin, 0o755);
    }
    expect(chromeVersion(bin)).toBe('158.0.8127.38');
    expect(chromeVersion(join(tmp, 'нет'))).toBeNull();
  });

  it('engineTag — полная версия; renderEngine() — та же версия, что запущенный браузер', async () => {
    expect(engineTag({ name: 'chrome', version: '158.0.8127.38' })).toBe('chrome-158.0.8127.38');
    const e = await renderEngine();
    expect(e.version).toMatch(/^\d+\.\d+\.\d+\.\d+$/);
    if (e.name === 'chrome') expect(chromeVersion()).toBe(e.version);
  });

  it('pruneCache: папки других версий и плоские <sha>.pdf прежней раскладки — прочь, своя папка и чужие файлы — на месте', () => {
    const cache = join(tmp, 'cache');
    const sha = 'a'.repeat(64);
    for (const d of ['chrome-156.0.8078.1', 'chrome-158.0.8127.38', 'chromium-140.0.1.2']) {
      mkdirSync(join(cache, d), { recursive: true });
      writeFileSync(join(cache, d, `${sha}.pdf`), '%PDF');
    }
    writeFileSync(join(cache, `${sha}.pdf`), '%PDF');
    writeFileSync(join(cache, 'README'), 'x');
    expect(pruneCache(cache, 'chrome-158.0.8127.38')).toBe(3);
    expect(existsSync(join(cache, 'chrome-158.0.8127.38', `${sha}.pdf`))).toBe(true);
    expect(existsSync(join(cache, 'chrome-156.0.8078.1'))).toBe(false);
    expect(existsSync(join(cache, 'chromium-140.0.1.2'))).toBe(false);
    expect(existsSync(join(cache, `${sha}.pdf`))).toBe(false);
    expect(existsSync(join(cache, 'README'))).toBe(true);
    expect(pruneCache(join(tmp, 'нет'), 'x')).toBe(0);
  });
});

describe.skipIf(!poppler)('make-pdf: 29 PDF-образцов', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'okoem-pdf-'));
  const out = join(tmp, 'public');
  const manifest = join(tmp, 'documents.json');
  const pub = (file: string) => join(out, file);
  let made: MakeResult;
  beforeAll(async () => {
    made = await makePdfs({ root: ROOT, site: SITE, out, manifest });
  }, 240_000);
  afterAll(() => rmSync(tmp, { recursive: true, force: true }));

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

  it('Title, Lang=ru, tagged; даты = эпоха, Creator без ОС; шрифты встроены подмножеством, без Type 3', () => {
    for (const d of cat.documents) {
      const f = pub(d.file);
      const info = run('pdfinfo', '-isodates', f);
      expect(info, d.id).toMatch(/Title:\s+.+ · Образец · демо/);
      expect(info, d.id).toMatch(/Tagged:\s+yes/);
      expect(info, d.id).toMatch(/CreationDate:\s+2026-11-01T00:00:00\+03(?::00)?/);
      expect(info, d.id).toMatch(/Creator:\s+Okoem make-pdf/);
      expect(info, d.id).not.toMatch(/Mac OS|Windows|Linux|HeadlessChrome/);
      expect(readFileSync(f).toString('latin1'), d.id).toContain('/Lang (ru)');
      const fonts = run('pdffonts', f).split('\n').slice(2).filter(Boolean);
      expect(fonts.length, d.id).toBeGreaterThan(0);
      for (const row of fonts) {
        expect(row, d.id).toMatch(/^[A-Z]{6}\+(?:Onest|SourceSerif4)\S*\s+CID TrueType\s+Identity-H\s+yes yes yes/);
      }
    }
  });

  it('лексика по тексту PDF: lint-ads и lint-content — 0 (70 §70.8–70.9); ИНН — только с пометкой «(демо)»', () => {
    const bad = cat.documents.flatMap((d) => {
      const text = run('pdftotext', pub(d.file), '-');
      const inn = [
        ...normalize(text)
          .replace(/\s+/g, ' ')
          .matchAll(/ИНН \d+(?!\d|, ОГРН \d+ \(демо\)| \(демо\))/gu),
      ].map((m) => `ИНН без «(демо)»: ${m[0]}`);
      return [...lexicon(text), ...inn].map((e) => `${d.id}: ${e}`);
    });
    expect(bad).toEqual([]);
  });

  it('манифест = файлы и HTML; checkPdfs() — чисто, ловит чужую эпоху, правку файла и HTML', () => {
    const m = made.manifest;
    expect(m.epoch).toBe(cat.asOf);
    expect(Object.keys(m.files).sort()).toEqual(cat.documents.map((d) => d.id).sort());
    for (const d of cat.documents) {
      const buf = readFileSync(pub(d.file));
      expect(m.files[d.id], d.id).toMatchObject({ file: d.file, bytes: buf.byteLength, pages: d.pages, sha256: sha(buf) });
      expect(m.files[d.id]!.html, d.id).toBe(sha(Buffer.from(`${RENDER_VERSION}\n${sampleHtml(d.id, { root: ROOT, site: SITE })!.html}`)));
    }
    const opts = { root: ROOT, site: SITE, out, manifest };
    expect(checkPdfs(opts)).toEqual([]);
    // чужая эпоха манифеста
    const json = readFileSync(manifest, 'utf8');
    writeFileSync(manifest, json.replace(`"epoch": "${cat.asOf}"`, '"epoch": "2027-02-01"'));
    expect(checkPdfs(opts)).toContainEqual(expect.stringMatching(/эпоха манифеста 2027-02-01 ≠ эпохе каталога 2026-11-01/));
    // HTML изменился (данные или шаблон) после сборки PDF
    writeFileSync(manifest, json.replace(m.files['tz-rns']!.html, '0'.repeat(64)));
    expect(checkPdfs(opts)).toEqual(['tz-rns: HTML изменился после сборки PDF']);
    writeFileSync(manifest, json);
    // файл подменён или удалён
    const f = pub(cat.documents[0]!.file);
    const keep = join(tmp, 'keep.pdf');
    cpSync(f, keep);
    writeFileSync(f, Buffer.concat([readFileSync(keep), Buffer.from('%')]));
    expect(checkPdfs(opts)).toEqual([`${cat.documents[0]!.id}: sha256 файла ≠ манифесту`]);
    rmSync(f);
    expect(checkPdfs(opts)[0]).toMatch(/: нет /);
    cpSync(keep, f);
    expect(checkPdfs(opts)).toEqual([]);
    expect(checkPdfs({ ...opts, manifest: join(tmp, 'none.json') })[0]).toMatch(/нет манифеста/);
  });

  it('детерминизм: два рендера одного HTML в Chrome — один sha256 (= кеш)', async () => {
    const d = cat.documents.find((x) => x.id === 'booking-sample')!;
    const { html } = sampleHtml(d.id, { root: ROOT, site: SITE })!;
    const [a, b] = await renderPdfs(
      [
        { id: d.id, html, pages: d.pages },
        { id: d.id, html, pages: d.pages },
      ],
      cat.asOf,
    );
    expect(sha(a!)).toBe(sha(b!));
    // кеш — той же версии браузера: манифест пишет её, PDF лежит в её папке
    const e = await renderEngine();
    expect(made.manifest.browser).toBe(`${e.name} ${e.version}`);
    expect(existsSync(join(ROOT, '.cache', 'pdf', engineTag(e), `${made.manifest.files[d.id]!.html}.pdf`))).toBe(true);
    expect(sha(a!)).toBe(made.manifest.files[d.id]!.sha256);
  }, 120_000);

  it('браузер другой версии, чем ключ кеша, — ошибка, а не PDF в чужой папке', async () => {
    const d = cat.documents.find((x) => x.id === 'booking-sample')!;
    const { html } = sampleHtml(d.id, { root: ROOT, site: SITE })!;
    const e = await renderEngine();
    await expect(renderPdfs([{ id: d.id, html, pages: d.pages }], cat.asOf, { ...e, version: '0.0.0.0' })).rejects.toThrow(
      /ключ кеша — 0\.0\.0\.0/,
    );
  }, 60_000);

  it('docView: размер — только из манифеста той же эпохи (сборочный манифест тест не меняет)', () => {
    const real = docFiles();
    for (const d of cat.documents) {
      const f = real?.epoch === cat.asOf ? real.files[d.id] : undefined;
      const size = docView(d, cat).size;
      if (f && f.file === d.file) expect(size, d.id).toMatch(/^\d+\sКБ$/u);
      else expect(size, d.id).toBeNull();
    }
  });
});
