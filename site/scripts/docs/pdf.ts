// Сборка PDF-образцов (10 §10.20, D63): documents.json → HTML (sample.ts + html.ts) → Chrome `page.pdf()` A4, tagged
// (Lang=ru, Title) → public/files/dokumenty/** + манифест src/.generated/documents.json. Кеш — .cache/pdf/<sha256 HTML>.pdf:
// без изменений данных, шаблона и эпохи Chrome не запускается. Проверки: страниц = doc.pages, ≤ 150 КБ, без переполнения.
// Файл детерминирован: даты PDF — эпоха легенды (SPEC §3 п. 4, D7), Creator без ОС машины; checkPdfs() — для --check.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, sep } from 'node:path';
import { getCatalog, type Catalog } from '../../src/lib/catalog/load.ts';
import { DocFiles } from '../../src/types/catalog.ts';
import { loadAssets, renderHtml } from './html.ts';
import { sampleOf } from './sample.ts';

/** Потолок файла (D63, SPEC §5 «Документов ≈ 29 · ≤ 150 КБ») */
export const MAX_BYTES = 150 * 1024;
/** Версия рендера в ключе кеша: поднять при смене опций page.pdf(), правки метаданных или Chrome-зависимой вёрстки */
export const RENDER_VERSION = 3;
const DIR = 'files/dokumenty';
/** Creator вместо строки браузера с ОС машины (та же длина байт — смещения xref не меняются) */
const CREATOR = 'Okoem make-pdf';

/** Число страниц PDF: объекты `/Type /Page` (без `/Pages`); Skia пишет словари страниц без потоков объектов */
export function pdfPages(buf: Uint8Array): number {
  return (
    Buffer.from(buf)
      .toString('latin1')
      .match(/\/Type\s*\/Page(?![A-Za-z])/g)?.length ?? 0
  );
}

/**
 * Метаданные PDF без часов и ОС машины: CreationDate и ModDate = эпоха 00:00 МСК, Creator — CREATOR. Замены — той же
 * длины в байтах (Skia пишет `D:YYYYMMDDHHmmSS±HH'mm'`), поэтому таблица xref остаётся верной; нет полей — ошибка.
 */
export function stampPdf(buf: Uint8Array, asOf: string): Buffer {
  let s = Buffer.from(buf).toString('latin1');
  const date = `D:${asOf.replace(/-/g, '')}000000+03'00'`;
  let dates = 0;
  s = s.replace(/\/(CreationDate|ModDate) \(D:\d{14}[+-]\d{2}'\d{2}'\)/g, (_, k: string) => {
    dates++;
    return `/${k} (${date})`;
  });
  if (dates !== 2) throw new Error(`[docs] PDF: CreationDate и ModDate в формате Skia не найдены (${dates})`);
  const at = s.indexOf('/Creator (');
  if (at < 0) throw new Error('[docs] PDF: нет /Creator');
  // конец строки PDF: закрывающая скобка без «\» перед ней (скобки UA экранированы)
  let end = at + '/Creator ('.length;
  while (end < s.length && !(s[end] === ')' && s[end - 1] !== '\\')) end++;
  const len = end - (at + '/Creator ('.length);
  if (len < CREATOR.length) throw new Error('[docs] PDF: /Creator короче замены');
  s = `${s.slice(0, at)}/Creator (${CREATOR.padEnd(len, ' ')}${s.slice(end)}`;
  // id элементов структуры — счётчик DOM-узлов процесса Chrome (растёт от рендера к рендеру): ранги по возрастанию,
  // та же ширина — порядок ключей в дереве имён /Names сохраняется
  const ids = [...new Set(s.match(/\(node\d{8}\)/g) ?? [])].sort();
  const rank = new Map(ids.map((id, i) => [id, `(node${String(i + 1).padStart(8, '0')})`]));
  s = s.replace(/\(node\d{8}\)/g, (m) => rank.get(m) ?? m);
  const out = Buffer.from(s, 'latin1');
  if (out.byteLength !== buf.byteLength) throw new Error('[docs] PDF: длина изменилась после замены метаданных');
  return out;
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
  /** каталог site/ (шрифты, токены) */
  root: string;
  /** origin сайта для URL в колонтитуле */
  site: string;
  force?: boolean;
  catalog?: Catalog;
  /** куда класть files/dokumenty/** — по умолчанию {root}/public */
  out?: string;
  /** манифест — по умолчанию {root}/src/.generated/documents.json */
  manifest?: string;
  /** кеш — по умолчанию {root}/.cache/pdf */
  cache?: string;
  /** только эти документы (тесты); без — все из documents.json, лишние файлы удаляются */
  only?: readonly string[];
}
export interface MakeResult {
  manifest: DocFiles;
  rendered: string[];
  cached: string[];
  removed: string[];
}

const paths = (o: Pick<MakeOptions, 'root' | 'out' | 'manifest' | 'cache'>) => ({
  out: o.out ?? join(o.root, 'public'),
  manifest: o.manifest ?? join(o.root, 'src', '.generated', 'documents.json'),
  cache: o.cache ?? join(o.root, '.cache', 'pdf'),
});

/** HTML документов и ключ кеша = sha256(версия рендера + HTML) — его же пишет манифест (`html`) */
function jobsOf(cat: Catalog, o: Pick<MakeOptions, 'root' | 'site' | 'only'>) {
  const assets = loadAssets(o.root);
  return cat.documents
    .filter((doc) => !o.only || o.only.includes(doc.id))
    .map((doc) => {
      const html = renderHtml(sampleOf(doc, cat, { site: o.site }), assets);
      return { doc, html, key: sha256(`${RENDER_VERSION}\n${html}`) };
    });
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

/** Отрисовать HTML документов в PDF (без кеша и раскладки): тест детерминизма и make-pdf */
export async function renderPdfs(jobs: readonly { id: string; html: string; pages: number }[], asOf: string): Promise<Buffer[]> {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    const out: Buffer[] = [];
    for (const j of jobs) {
      const pdf = stampPdf(await render(page, j.id, j.html), asOf);
      const pages = pdfPages(pdf);
      if (pages !== j.pages) throw new Error(`[docs] ${j.id}: в PDF ${pages} стр., в documents.json — ${j.pages}`);
      if (pdf.byteLength > MAX_BYTES) throw new Error(`[docs] ${j.id}: ${pdf.byteLength} Б > 150 КБ (D63)`);
      out.push(pdf);
    }
    return out;
  } finally {
    await browser.close();
  }
}

/** HTML одного документа (тесты) */
export const sampleHtml = (id: string, o: Pick<MakeOptions, 'root' | 'site'> & { catalog?: Catalog }) =>
  jobsOf(o.catalog ?? getCatalog(), { ...o, only: [id] })[0];

/** Собрать недостающие PDF, разложить по public/, убрать лишние, записать манифест */
export async function makePdfs(o: MakeOptions): Promise<MakeResult> {
  const cat = o.catalog ?? getCatalog();
  const p = paths(o);
  const jobs = jobsOf(cat, o).map((j) => ({ ...j, cache: join(p.cache, `${j.key}.pdf`) }));
  const todo = jobs.filter((j) => o.force || !existsSync(j.cache));
  if (todo.length) {
    const pdfs = await renderPdfs(
      todo.map((j) => ({ id: j.doc.id, html: j.html, pages: j.doc.pages })),
      cat.asOf,
    );
    todo.forEach((j, i) => writeAtomic(j.cache, pdfs[i]!));
  }
  const rendered = todo.map((j) => j.doc.id);
  const files: DocFiles['files'] = {};
  const keep = new Set<string>();
  for (const j of jobs) {
    const pdf = readFileSync(j.cache);
    const out = join(p.out, j.doc.file);
    keep.add(out);
    if (!existsSync(out) || sha256(readFileSync(out)) !== sha256(pdf)) writeAtomic(out, pdf);
    files[j.doc.id] = { file: j.doc.file, bytes: pdf.byteLength, pages: pdfPages(pdf), sha256: sha256(pdf), html: j.key };
  }
  const removed = o.only
    ? []
    : walk(join(p.out, DIR))
        .filter((f) => !keep.has(f))
        .map((f) => {
          rmSync(f);
          return relative(p.out, f).split(sep).join('/');
        });
  const manifest: DocFiles = { version: 2, epoch: cat.asOf, files };
  writeAtomic(p.manifest, `${JSON.stringify(manifest, null, 2)}\n`);
  const cached = jobs.map((j) => j.doc.id).filter((id) => !rendered.includes(id));
  return { manifest, rendered, cached, removed };
}

/**
 * Сверка без Chrome (`make-pdf.mjs --check`): манифест есть, той же версии и эпохи, что каталог; у каждого документа
 * HTML не менялся (ключ = `html`), файл на месте и его sha256 = манифест. Пустой список — PDF годятся в сборку.
 */
export function checkPdfs(o: Omit<MakeOptions, 'force' | 'cache'>): string[] {
  const cat = o.catalog ?? getCatalog();
  const p = paths(o);
  if (!existsSync(p.manifest)) return [`нет манифеста ${relative(o.root, p.manifest)} — запустите make-pdf.mjs`];
  const parsed = DocFiles.safeParse(JSON.parse(readFileSync(p.manifest, 'utf8')));
  if (!parsed.success) return [`манифест другой версии или формата: ${parsed.error.issues[0]?.message ?? ''}`];
  const m = parsed.data;
  const e: string[] = [];
  if (m.epoch !== cat.asOf) e.push(`эпоха манифеста ${m.epoch} ≠ эпохе каталога ${cat.asOf}: в PDF другие даты`);
  const jobs = jobsOf(cat, o);
  const ids = new Set(jobs.map((j) => j.doc.id));
  for (const id of Object.keys(m.files)) if (!ids.has(id)) e.push(`${id}: в манифесте, но нет в documents.json`);
  for (const j of jobs) {
    const f = m.files[j.doc.id];
    if (!f) {
      e.push(`${j.doc.id}: нет в манифесте`);
      continue;
    }
    if (f.file !== j.doc.file) e.push(`${j.doc.id}: файл ${f.file} ≠ ${j.doc.file}`);
    if (f.html !== j.key) e.push(`${j.doc.id}: HTML изменился после сборки PDF`);
    const file = join(p.out, j.doc.file);
    if (!existsSync(file)) e.push(`${j.doc.id}: нет ${relative(o.root, file)}`);
    else if (sha256(readFileSync(file)) !== f.sha256) e.push(`${j.doc.id}: sha256 файла ≠ манифесту`);
  }
  return e;
}
