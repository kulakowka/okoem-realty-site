#!/usr/bin/env node
// PDF-образцы в dist (SPEC §6.5, 70 §70.15.4, D63, 10 §10.20): pdftotext каждой страницы — через оба линтера. usage:
//   node scripts/qa/pdf-check.mjs [--dist dist-audit] [--mode open|closed|prod] [--json f] [--quiet]
// Правила: [pdf-size] ≤ 150 КБ · [pdf-footer] колонтитул «Образец · демо. Документ вымышлен: номера, даты и реквизиты —
//   заглушки. {issuer}. Действующие документы — на наш.дом.рф. {url}» на каждой странице обычным регистром (у документов
//   компании — без наш.дом.рф) · [pdf-meta] Title (не about:blank), /Lang (ru) · [pdf-noindex] X-Robots-Tag: noindex по
//   hosting() · [pdf-docs] каждый documents.json → файл в dist · текст страниц — [ad] [one-price] (lint-ads) и правила
//   lint-content (полная и узкая области).
// Нужны pdftotext и pdfinfo (poppler): без них — ✗ [pdf-tools].
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { hosting } from '../../hosting.config.mjs';
import { Report, SITE_DIR, cliArgs, distMissing, finish, gateOptions, headersFor, walkDist } from '../seo-assert.mjs';

export const PDF_MAX = 150 * 1024;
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

/** Метаданные: Title (pdfinfo), Lang (словарь каталога), страниц */
export function pdfMeta(file) {
  const info = execFileSync('pdfinfo', ['-enc', 'UTF-8', file], { encoding: 'utf8' });
  const field = (k) => new RegExp(`^${k}:\\s*(.*)$`, 'm').exec(info)?.[1].trim() ?? '';
  const raw = readFileSync(file, 'latin1');
  return { title: field('Title'), pages: Number(field('Pages')) || 0, lang: /\/Lang\s*\(([^)]*)\)/.exec(raw)?.[1] ?? null };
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

/** Гейт: все PDF сборки + сверка с documents.json */
export async function run(ctx, only = []) {
  const r = new Report(only);
  const files = walkDist(ctx.dist).filter((f) => f.endsWith('.pdf'));
  const docs = loadDocuments();
  const delivered = existsSync(join(SITE_DIR, 'scripts/docs/make-pdf.mjs'));
  if (!hasPdfTools()) {
    if (files.length) r.add('pdf-tools', '/', 'нет pdftotext/pdfinfo (brew install poppler) — PDF не проверены');
    return { pdfs: files.length, errors: r.errors, warnings: r.warnings };
  }
  const { adHits, oneHits, around, normalize } = await import('../lint-ads.mjs');
  const { contentHits } = await import('../lint-content.mjs');
  const conf = hosting({ mode: ctx.mode, local: true });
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
  for (const d of docs)
    if (!files.includes(d.file.replace(/^\//, ''))) {
      if (delivered) r.add('pdf-docs', d.file, 'documents.json: файла нет в сборке');
      else r.warn('pdf-docs', d.file, 'data ещё не сдала PDF (scripts/docs/make-pdf.mjs)');
    }
  return { pdfs: files.length, errors: r.errors, warnings: r.warnings };
}

if (import.meta.main) {
  const args = cliArgs(process.argv.slice(2));
  const o = gateOptions(args);
  if (distMissing('pdf-check', o.dist)) process.exit(1);
  const res = await run({ dist: o.dist, mode: o.mode }, o.only);
  process.exit(finish('pdf-check', res, args, `PDF ${res.pdfs}`));
}
