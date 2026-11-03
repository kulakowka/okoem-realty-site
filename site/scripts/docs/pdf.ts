// Сборка PDF-образцов (10 §10.20, D63): documents.json → HTML (sample.ts + html.ts) → Chrome `page.pdf()` A4, tagged
// (Lang=ru, Title) → public/files/dokumenty/** + манифест src/.generated/documents.json. Кеш — .cache/pdf/<sha256 HTML>.pdf:
// без изменений данных, шаблона и эпохи Chrome не запускается. Проверки: страниц = doc.pages, ≤ 150 КБ, без переполнения.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, sep } from 'node:path';
import { getCatalog, type Catalog } from '../../src/lib/catalog/load.ts';
import type { DocFiles } from '../../src/types/catalog.ts';
import { loadAssets, renderHtml } from './html.ts';
import { sampleOf } from './sample.ts';

/** Потолок файла (D63, SPEC §5 «Документов ≈ 29 · ≤ 150 КБ») */
export const MAX_BYTES = 150 * 1024;
/** Версия рендера в ключе кеша: поднять при смене опций page.pdf() или Chrome-зависимой вёрстки */
export const RENDER_VERSION = 1;
const DIR = 'files/dokumenty';

/** Число страниц PDF: объекты `/Type /Page` (без `/Pages`); Skia пишет словари страниц без потоков объектов */
export function pdfPages(buf: Uint8Array): number {
  return (
    Buffer.from(buf)
      .toString('latin1')
      .match(/\/Type\s*\/Page(?![A-Za-z])/g)?.length ?? 0
  );
}

const sha256 = (x: string | Uint8Array) => createHash('sha256').update(x).digest('hex');
/** Запись через временный файл: параллельная сборка не увидит половину PDF */
function writeAtomic(path: string, data: string | Uint8Array): void {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, data);
  renameSync(tmp, path);
}
const walk = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]))
    : [];

export interface MakeOptions {
  /** каталог site/ */
  root: string;
  /** origin сайта для URL в колонтитуле */
  site: string;
  force?: boolean;
  catalog?: Catalog;
  log?: (s: string) => void;
}
export interface MakeResult {
  manifest: DocFiles;
  rendered: string[];
  cached: string[];
  removed: string[];
}

type Browser = { newPage(): Promise<Page>; close(): Promise<void> };
type Page = {
  setContent(html: string, o: { waitUntil: 'load' }): Promise<void>;
  evaluate<T>(f: () => T | Promise<T>): Promise<T>;
  pdf(o: Record<string, unknown>): Promise<Uint8Array>;
};
async function launch(): Promise<Browser> {
  const { chromium } = createRequire(import.meta.url)('playwright') as {
    chromium: { launch(o: Record<string, unknown>): Promise<Browser> };
  };
  try {
    return await chromium.launch({ channel: 'chrome', headless: true });
  } catch {
    return chromium.launch({ headless: true }); // CI без системного Chrome — chromium Playwright
  }
}

/** HTML → PDF: шрифты загружены, тело страниц не переполнено (иначе Chrome добавил бы страницу) */
async function render(page: Page, id: string, html: string): Promise<Uint8Array> {
  await page.setContent(html, { waitUntil: 'load' });
  const state = await page.evaluate(async () => {
    await document.fonts.ready;
    const failed = [...document.fonts].filter((f) => f.status === 'error').map((f) => `${f.family} ${f.weight}`);
    const over = [...document.querySelectorAll('.body')].flatMap((b, i) => (b.scrollHeight - b.clientHeight > 1 ? [i + 1] : []));
    return { failed, over };
  });
  if (state.failed.length) throw new Error(`[docs] ${id}: шрифты не загрузились — ${state.failed.join(', ')}`);
  if (state.over.length) throw new Error(`[docs] ${id}: текст не помещается на страницах ${state.over.join(', ')}`);
  return page.pdf({
    format: 'A4',
    printBackground: true,
    preferCSSPageSize: true,
    margin: { top: 0, right: 0, bottom: 0, left: 0 },
    tagged: true,
    outline: false,
  });
}

/** Собрать недостающие PDF, разложить по public/, убрать лишние, записать манифест */
export async function makePdfs(o: MakeOptions): Promise<MakeResult> {
  const cat = o.catalog ?? getCatalog();
  const assets = loadAssets(o.root);
  const cacheDir = join(o.root, '.cache', 'pdf');
  const pub = join(o.root, 'public');
  const jobs = cat.documents.map((doc) => {
    const html = renderHtml(sampleOf(doc, cat, { site: o.site }), assets);
    const key = sha256(`${RENDER_VERSION}\n${html}`);
    return { doc, html, cache: join(cacheDir, `${key}.pdf`) };
  });
  const todo = jobs.filter((j) => o.force || !existsSync(j.cache));
  const rendered: string[] = [];
  if (todo.length) {
    const browser = await launch();
    try {
      const page = await browser.newPage();
      for (const j of todo) {
        const pdf = await render(page, j.doc.id, j.html);
        const pages = pdfPages(pdf);
        if (pages !== j.doc.pages) throw new Error(`[docs] ${j.doc.id}: в PDF ${pages} стр., в documents.json — ${j.doc.pages}`);
        if (pdf.byteLength > MAX_BYTES) throw new Error(`[docs] ${j.doc.id}: ${pdf.byteLength} Б > 150 КБ (D63)`);
        writeAtomic(j.cache, pdf);
        rendered.push(j.doc.id);
      }
    } finally {
      await browser.close();
    }
  }
  const files: DocFiles['files'] = {};
  const keep = new Set<string>();
  for (const j of jobs) {
    const pdf = readFileSync(j.cache);
    const out = join(pub, j.doc.file);
    keep.add(out);
    if (!existsSync(out) || sha256(readFileSync(out)) !== sha256(pdf)) writeAtomic(out, pdf);
    files[j.doc.id] = { file: j.doc.file, bytes: pdf.byteLength, pages: pdfPages(pdf), sha256: sha256(pdf) };
  }
  const removed = walk(join(pub, DIR))
    .filter((f) => !keep.has(f))
    .map((f) => {
      rmSync(f);
      return relative(pub, f).split(sep).join('/');
    });
  const manifest: DocFiles = { version: 1, epoch: cat.asOf, files };
  writeAtomic(join(o.root, 'src', '.generated', 'documents.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  const cached = jobs.map((j) => j.doc.id).filter((id) => !rendered.includes(id));
  return { manifest, rendered, cached, removed };
}
