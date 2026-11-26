#!/usr/bin/env node
// PDF-образцы в dist (SPEC §6.5, 70 §70.15.4, D63, 10 §10.20) — один гейт PDF: lint-ads зовёт run() отсюда, verify
// отдельно его не запускает. pdftotext каждой страницы — через правила обоих линтеров. usage:
//   node scripts/qa/pdf-check.mjs [--dist dist-audit] [--mode open|closed|prod] [--root <site/>] [--json f] [--quiet]
// Правила: [pdf-size] ≤ 150 КБ · [pdf-footer] колонтитул «Образец · демо. Документ вымышлен: номера, даты и реквизиты —
//   заглушки. {issuer}. Действующие документы — на наш.дом.рф. {url}» на каждой странице обычным регистром (у документов
//   компании — без наш.дом.рф) · [pdf-meta] Title (не about:blank), /Lang (ru) — из словаря каталога · [pdf-noindex]
//   X-Robots-Tag: noindex по hosting() · [pdf-docs] каждый documents.json → файл в dist · текст страниц — [ad] [one-price]
//   и правила lint-content (полная и узкая области).
// Нужны pdftotext и pdfinfo (poppler): без них — ✗ [pdf-tools].
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { hosting } from '../../hosting.config.mjs';
import {
  Report,
  SITE_DIR,
  adHits,
  around,
  cliArgs,
  distMissing,
  finish,
  gateOptions,
  headersFor,
  normalize,
  oneHits,
  onlyGuard,
  walkDist,
} from '../seo-assert.mjs';

export const PDF_MAX = 150 * 1024;
/** Коды pdf-check; плюс [ad], [one-price] и правила lint-content по тексту страниц */
export const PDF_CODES = ['pdf-size', 'pdf-footer', 'pdf-meta', 'pdf-noindex', 'pdf-docs', 'pdf-tools'];
export const FOOTER = 'Образец · демо. Документ вымышлен: номера, даты и реквизиты — заглушки.';
export const FOOTER_EISGS = 'Действующие документы — на наш.дом.рф.';

const tool = (name) => {
  try {
    execFileSync(name, ['-v'], { stdio: 'ignore' });
    return true;
  } catch (e) {
    return /** @type {NodeJS.ErrnoException} */ (e).code !== 'ENOENT'; // есть, но -v вышел не с 0 (старый poppler)
  }
};
let tools;
/** Есть ли pdftotext и pdfinfo */
export const hasPdfTools = () => (tools ??= tool('pdftotext') && tool('pdfinfo'));

/** Текст страниц PDF (pdftotext, UTF-8; страницы — по \f); null — нет pdftotext */
export function pdfPages(file) {
  if (!hasPdfTools()) return null;
  const out = execFileSync('pdftotext', ['-enc', 'UTF-8', file, '-'], { encoding: 'utf8', maxBuffer: 32 << 20 });
  const pages = out.split('\f');
  if (pages.length > 1 && !pages.at(-1)?.trim()) pages.pop();
  return pages;
}

/** Метаданные: Title и страницы (pdfinfo), Lang — из словаря каталога (`pdfLang`) */
export function pdfMeta(file) {
  const info = execFileSync('pdfinfo', ['-enc', 'UTF-8', file], { encoding: 'utf8' });
  const field = (k) => new RegExp(`^${k}:\\s*(.*)$`, 'm').exec(info)?.[1].trim() ?? '';
  return { title: field('Title'), pages: Number(field('Pages')) || 0, lang: pdfLang(readFileSync(file)) };
}

const ESC = { n: 10, r: 13, t: 9, b: 8, f: 12, '(': 40, ')': 41, '\\': 92 };
/** Строка PDF: литерал `(…)` с escape-последовательностями или `<hex>`; UTF-16BE — по BOM FE FF */
export function pdfString(src) {
  let bytes;
  if (src.startsWith('<')) {
    const hex = src.slice(1, -1).replace(/\s+/g, '');
    bytes = Buffer.from(hex.length % 2 ? `${hex}0` : hex, 'hex');
  } else {
    const out = [];
    const body = src.slice(1, -1);
    for (let i = 0; i < body.length; i++) {
      const c = body[i];
      if (c !== '\\') {
        out.push(c.charCodeAt(0) & 255);
        continue;
      }
      const n = body[++i] ?? '';
      const oct = /^[0-7]{1,3}/.exec(body.slice(i))?.[0];
      if (n in ESC) out.push(ESC[n]);
      else if (oct) {
        out.push(parseInt(oct, 8) & 255);
        i += oct.length - 1;
      } else if (n !== '\n' && n !== '\r') out.push(n.charCodeAt(0) & 255); // \⏎ — перенос строки литерала
    }
    bytes = Buffer.from(out);
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    const sw = Buffer.from(bytes.subarray(2));
    sw.swap16();
    return sw.toString('utf16le');
  }
  return bytes.toString('latin1');
}

/** Значение /Lang словаря объекта или null */
const langIn = (dict) => {
  const m = /\/Lang\s*(\((?:\\.|[^\\)])*\)|<[0-9a-fA-F\s]*>)/s.exec(dict);
  return m ? pdfString(m[1]) : null;
};

/**
 * /Lang каталога PDF (/Root): объект каталога — в теле или в потоке объектов (/ObjStm, Flate); null — нет. Без qpdf:
 * номер /Root из trailer или xref-потока → объект → его словарь (регэксп по всем байтам принял бы чужой /Lang)
 * @param {Buffer} buf
 */
export function pdfLang(buf) {
  const s = buf.toString('latin1');
  const root = [...s.matchAll(/\/Root\s+(\d+)\s+(\d+)\s+R/g)].at(-1);
  if (!root) return null;
  const [, num, gen] = root;
  const direct = new RegExp(`(?:^|\\s)${num}\\s+${gen}\\s+obj\\b([\\s\\S]*?)endobj`).exec(s);
  if (direct) return langIn(direct[1]);
  // каталог в потоке объектов: заголовок «номер смещение …» до /First, затем тела объектов
  for (const m of s.matchAll(/obj\s*(<<[\s\S]*?>>)\s*stream\r?\n/g)) {
    const dict = m[1];
    if (!/\/Type\s*\/ObjStm/.test(dict)) continue;
    const len = Number(/\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(dict)?.[1] ?? NaN);
    const first = Number(/\/First\s+(\d+)/.exec(dict)?.[1] ?? NaN);
    const at = (m.index ?? 0) + m[0].length;
    const end = Number.isFinite(len) ? at + len : s.indexOf('endstream', at);
    let data;
    try {
      data = (/\/FlateDecode/.test(dict) ? inflateSync(buf.subarray(at, end)) : buf.subarray(at, end)).toString('latin1');
    } catch {
      continue;
    }
    const head = data.slice(0, first).trim().split(/\s+/).map(Number);
    for (let k = 0; k + 1 < head.length; k += 2)
      if (head[k] === Number(num)) {
        const from = first + head[k + 1];
        const to = k + 3 < head.length ? first + head[k + 3] : data.length;
        return langIn(data.slice(from, to));
      }
  }
  return null;
}

/** Пробелы и переносы строк pdftotext — одним пробелом, кавычки типографа — как есть */
const flat = (s) => String(s).replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Проверка одного PDF без линтеров
 * @param {{ size: number, pages: string[], meta: { title: string, lang: string | null }, issuer?: string, company?: boolean }} d
 * @returns {{ rule: string, msg: string }[]}
 */
export function pdfIssues(d) {
  const out = [];
  if (d.size > PDF_MAX) out.push({ rule: 'pdf-size', msg: `${(d.size / 1024).toFixed(1)} КБ > 150 КБ (D63)` });
  const t = d.meta.title.trim();
  if (!t || t === 'about:blank' || /^(?:https?|file|data):/.test(t))
    out.push({ rule: 'pdf-meta', msg: `Title «${t}» — нужен заголовок документа` });
  if (d.meta.lang !== 'ru') out.push({ rule: 'pdf-meta', msg: `/Lang ${d.meta.lang ?? '—'} ≠ ru` });
  d.pages.forEach((raw, i) => {
    const p = flat(raw);
    const at = `стр. ${i + 1}`;
    if (!p.includes(FOOTER)) {
      const caps = p.toLocaleLowerCase('ru').includes(FOOTER.toLocaleLowerCase('ru'));
      out.push({ rule: 'pdf-footer', msg: `${at}: ${caps ? 'колонтитул не обычным регистром' : `нет колонтитула «${FOOTER}»`}` });
    }
    if (d.issuer && !p.includes(flat(d.issuer))) out.push({ rule: 'pdf-footer', msg: `${at}: в колонтитуле нет издателя «${d.issuer}»` });
    if (d.company && p.includes(FOOTER_EISGS))
      out.push({ rule: 'pdf-footer', msg: `${at}: у документа компании «наш.дом.рф» в колонтитуле лишний` });
    if (!d.company && !p.includes(FOOTER_EISGS)) out.push({ rule: 'pdf-footer', msg: `${at}: нет «${FOOTER_EISGS}»` });
    if (!/https?:\/\/\S+/.test(p)) out.push({ rule: 'pdf-footer', msg: `${at}: в колонтитуле нет адреса {url}` });
  });
  if (!d.pages.length) out.push({ rule: 'pdf-footer', msg: 'pdftotext: страниц с текстом нет' });
  return out;
}

/** Документы data (10 §10.20): file → {issuer, company} */
export function loadDocuments(dir = SITE_DIR) {
  const f = join(dir, 'src/data/documents.json');
  if (!existsSync(f)) return [];
  const j = JSON.parse(readFileSync(f, 'utf8'));
  return (Array.isArray(j) ? j : (j.items ?? j.documents ?? [])).map((d) => ({
    file: d.file,
    issuer: d.issuer,
    company: d.projectId == null,
  }));
}

/**
 * Гейт: все PDF сборки + сверка с documents.json рабочей копии ctx.root
 * @param {{ tools?: boolean }} [o] — есть ли poppler (по умолчанию — hasPdfTools(); тест подставляет «нет»)
 */
export async function run(ctx, only = [], o = {}) {
  const r = new Report(only);
  const root = ctx.root ?? SITE_DIR;
  const files = walkDist(ctx.dist).filter((f) => f.endsWith('.pdf'));
  const docs = loadDocuments(root);
  const delivered = existsSync(join(root, 'scripts/docs/make-pdf.mjs'));
  // [pdf-docs] — без poppler тоже: файл есть или нет
  for (const d of docs)
    if (!files.includes(d.file.replace(/^\//, ''))) {
      if (delivered) r.add('pdf-docs', d.file, 'documents.json: файла нет в сборке');
      else r.warn('pdf-docs', d.file, 'data ещё не сдала PDF (scripts/docs/make-pdf.mjs)');
    }
  if (!(o.tools ?? hasPdfTools())) {
    if (files.length) r.add('pdf-tools', '/', 'нет pdftotext/pdfinfo (brew install poppler) — PDF не проверены');
    return { pdfs: files.length, errors: r.errors, warnings: r.warnings };
  }
  const { contentHits } = await import('../lint-content.mjs');
  const conf = hosting({ mode: ctx.mode ?? 'open', local: true });
  for (const f of files) {
    const path = `/${f}`;
    const file = join(ctx.dist, f);
    const doc = docs.find((d) => d.file === path);
    const pages = pdfPages(file) ?? [];
    const d = {
      size: statSync(file).size,
      pages,
      meta: pdfMeta(file),
      issuer: doc?.issuer,
      company: doc ? doc.company : /\/company\//.test(path),
    };
    for (const i of pdfIssues(d)) r.add(i.rule, path, i.msg);
    if (!/noindex/.test(headersFor(conf, path)['x-robots-tag'] ?? ''))
      r.add('pdf-noindex', path, 'нет X-Robots-Tag: noindex (D63, FILES /files/**)');
    pages.forEach((raw, k) => {
      const text = normalize(raw);
      for (const h of adHits(text)) r.add('ad', path, `стр. ${k + 1}: «${h.m}» ${around(text, h.at, h.m.length)}`);
      for (const h of oneHits(text)) r.add('one-price', path, `стр. ${k + 1}: «${h.m}»`);
      for (const h of contentHits(text, { narrow: true, full: true }))
        if (h.warn) r.warn(h.rule, path, `стр. ${k + 1}: ${h.msg}`);
        else r.add(h.rule, path, `стр. ${k + 1}: ${h.msg}`);
    });
  }
  return { pdfs: files.length, errors: r.errors, warnings: r.warnings };
}

/** CLI: без top-level await — иначе динамический import() модулей гейтов ждёт сам себя */
async function main() {
  const args = cliArgs(process.argv.slice(2));
  const o = gateOptions(args);
  const { CODES } = await import('../lint-content.mjs');
  onlyGuard('pdf-check', o.only, [...PDF_CODES, 'ad', 'one-price', ...CODES]);
  if (distMissing('pdf-check', o.dist)) return 1;
  const res = await run({ dist: o.dist, mode: o.mode, root: o.root }, o.only);
  return finish('pdf-check', res, args, `PDF ${res.pdfs}`);
}

if (import.meta.main) main().then((code) => process.exit(code));
