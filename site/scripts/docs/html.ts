// Вёрстка образца (D63, 30 §30.9 «Документ», print 30 §30.12): A4 210 × 297 мм, страница = <section class="page">
// фиксированной высоты — колонтитул 70 §70.15.4 на каждой, «стр. N из M». Текст документа — антиква SS4, метаданные
// (поля, шапки таблиц, колонтитул) — Onest 500; шрифты — data: URI, цвета — tokens.json, вордмарк — brand/wordmark.svg.
// Капса нет (`[caps]`): только обычный регистр.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tp } from '../../src/lib/typograf.ts';
import type { ProjectId } from '../../src/types/catalog.ts';
import { STAMP, type Block, type Sample } from './sample.ts';

export interface Assets {
  /**
   * base64 статических TTF (build-fonts.sh): Onest 500 и 600, SS4 opsz 48 400. Вариативный woff2 сайта Chrome кладёт в PDF
   * шрифтом Type 3 — поток на каждый глиф, ×2,5 к размеру; статические TTF встраиваются подмножеством CID.
   */
  fonts: { onest500: string; onest600: string; ss4: string };
  wordmark: string;
  color: Readonly<Record<string, string>>;
  /** акцент ЖК: [фон, текст, линия] — имена цветов tokens.json */
  zhk: Readonly<Record<ProjectId, readonly [string, string, string]>>;
}

/** Шрифты, вордмарк и токены из site/ (только чтение: файлы core) */
export function loadAssets(site: string): Assets {
  const b64 = (p: string) => readFileSync(join(site, p)).toString('base64');
  const tokens = JSON.parse(readFileSync(join(site, 'src/data/tokens.json'), 'utf8')) as {
    color: Record<string, string>;
    zhk: Assets['zhk'];
  };
  return {
    fonts: {
      onest500: b64('src/assets/fonts/onest-500.ttf'),
      onest600: b64('src/assets/fonts/onest-600.ttf'),
      ss4: b64('src/assets/fonts/ss4-48-400.ttf'),
    },
    wordmark: readFileSync(join(site, 'src/components/ui/brand/wordmark.svg'), 'utf8').trim(),
    color: tokens.color,
    zhk: tokens.zhk,
  };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Домен ЕИСЖС типограф режет как сокращение («наш. дом.рф») — прячем словом-заглушкой на время tp() */
const DOMAIN_RF = /наш\.дом\.рф/g;
const HOLD = 'нашдомрфзаглушка';
/** Типограф + экранирование: неразрывные пробелы, «ёлочки», U+2011 в «214-ФЗ» */
const t = (s: string) => esc(tp(s.replace(DOMAIN_RF, HOLD)).replaceAll(HOLD, 'наш.дом.рф'));

function block(b: Block): string {
  switch (b.t) {
    case 'rows':
      return `<table class="rows"><tbody>${b.rows.map((r) => `<tr><th scope="row">${t(r.k)}</th><td>${t(r.v)}</td></tr>`).join('')}</tbody></table>`;
    case 'table': {
      const cls = (i: number) => (b.num?.includes(i) ? ' class="r"' : '');
      const cells = (row: string[], tag: 'td' | 'th') => row.map((c, i) => `<${tag}${cls(i)}>${c ? t(c) : ''}</${tag}>`).join('');
      const cols = b.cols ? `<colgroup>${b.cols.map((w) => `<col style="width:${w}%">`).join('')}</colgroup>` : '';
      return (
        `<table class="tbl${b.form ? ' form' : ''}">${cols}<thead><tr>${b.head.map((h, i) => `<th scope="col"${cls(i)}>${t(h)}</th>`).join('')}</tr></thead>` +
        `<tbody>${b.rows.map((r) => `<tr>${cells(r, 'td')}</tr>`).join('')}</tbody>` +
        (b.foot ? `<tfoot><tr>${cells(b.foot, 'td')}</tr></tfoot>` : '') +
        '</table>'
      );
    }
    case 'p':
      return `<p>${t(b.text)}</p>`;
    case 'note':
      return `<p class="note">${t(b.text)}</p>`;
    case 'h':
      return `<h3>${t(b.text)}</h3>`;
    case 'ol':
    case 'ul':
      return `<${b.t}>${b.items.map((x) => `<li>${t(x)}</li>`).join('')}</${b.t}>`;
  }
}

function css(a: Assets, accent: readonly [string, string, string]): string {
  const c = a.color;
  const [bg, fg, line] = accent.map((k) => c[k] ?? k);
  const font = (fam: string, b64: string, fmt: string, w: number) =>
    `@font-face{font-family:${fam};src:url(data:font/${fmt};base64,${b64}) format("${fmt === 'ttf' ? 'truetype' : fmt}");font-weight:${w};font-style:normal}`;
  return [
    font('Onest', a.fonts.onest500, 'ttf', 500),
    font('Onest', a.fonts.onest600, 'ttf', 600),
    font('SS4', a.fonts.ss4, 'ttf', 400),
    `@page{size:A4;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{background:${c['chalk-0']};color:${c['ink-900']};font:400 10pt/14.5pt SS4,serif;font-synthesis:none;font-kerning:normal;font-variant-numeric:lining-nums}
.page{width:210mm;height:297mm;padding:13mm 18mm 0 20mm;display:grid;grid-template-rows:auto minmax(0,1fr) auto;break-after:page;overflow:hidden}
.page:last-child{break-after:auto}
.top{display:flex;align-items:center;gap:4mm;padding-bottom:3.2mm;border-bottom:.5pt solid ${c['chalk-300']}}
.mark{display:block;width:21mm;height:auto;color:${c['pine-700']}}
.run{flex:1;font:500 7pt/10pt Onest;color:${c['stone-600']};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.stamp{font:500 7.5pt/9pt Onest;color:${c['pine-700']};border:.75pt solid ${c['pine-700']};border-radius:2pt;padding:1.2pt 5pt 1.4pt;white-space:nowrap}
.body{padding-top:9mm;overflow:hidden}
.head{margin-bottom:7mm}
.zhk{display:flex;align-items:center;gap:2mm;font:500 8pt/10pt Onest;color:${fg}}
.zhk i{display:block;width:3mm;height:3mm;border-radius:.6mm;background:${bg};box-shadow:inset 0 0 0 .75pt ${line}}
.issuer{margin-top:3mm;font:500 8pt/11pt Onest;color:${c['stone-700']}}
h1{margin-top:2mm;max-width:160mm;font:400 25pt/29pt SS4,serif;letter-spacing:-.006em;text-wrap:balance}
.meta{display:flex;gap:5mm;margin-top:4mm;font:500 9pt/12pt Onest;font-variant-numeric:tabular-nums lining-nums}
.meta span+span{color:${c['stone-700']}}
.rule{width:18mm;height:1.5pt;margin-top:6mm;background:${fg}}
h2{margin-bottom:5.5mm;font:400 16pt/20pt SS4,serif;letter-spacing:-.004em}
h3{margin:6mm 0 2.5mm;font:400 12pt/16pt SS4,serif}
p{margin-bottom:2.6mm;max-width:165mm;hyphens:manual}
.rows+p,.tbl+p,.tbl+.note,.rows+.note,ol+p,ul+p{margin-top:5mm}
.note{font:500 7.5pt/11pt Onest;color:${c['stone-700']}}
p+.note,ol+.note,ul+.note{margin-top:4mm}
.rows{width:100%;border-collapse:collapse;margin-bottom:1mm}
.tbl+.rows{margin-top:7mm}
.rows th{width:34%;padding:2.5mm 6mm 2.3mm 0;border-top:.5pt solid ${c['chalk-300']};text-align:left;vertical-align:top;font:500 7.5pt/11pt Onest;color:${c['stone-700']}}
.rows td{padding:1.9mm 0;border-top:.5pt solid ${c['chalk-300']};vertical-align:top}
.rows tr:last-child>*{border-bottom:.5pt solid ${c['chalk-300']}}
.tbl{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums lining-nums}
.tbl th{padding:0 3mm 2mm 0;border-bottom:.75pt solid ${c['ink-900']};text-align:left;vertical-align:bottom;font:500 7.5pt/10pt Onest;color:${c['stone-700']}}
.tbl td{padding:1.8mm 3mm 1.8mm 0;border-bottom:.5pt solid ${c['chalk-300']};font-size:9.5pt;line-height:13pt;vertical-align:top}
.tbl tfoot td{border-bottom:0;border-top:.75pt solid ${c['ink-900']};font:500 8.5pt/13pt Onest}
.tbl.form{table-layout:fixed}
.tbl.form td{height:10.5mm}
.tbl.form td:empty{border-left:.5pt solid ${c['chalk-300']}}
.tbl .r{text-align:right}
.tbl .r+:not(.r){padding-left:5mm}
.tbl :is(th,td):last-child{padding-right:0}
ol,ul{margin:0 0 2mm;padding-left:6mm}
li{margin-bottom:1.8mm;padding-left:1mm}
ol li::marker{font:500 8pt Onest;color:${c['stone-700']}}
ul li::marker{color:${fg}}
.toc{margin-top:9mm}
.toc h2{margin-bottom:3mm;font-size:12pt;line-height:16pt}
.toc ol{list-style:none;padding:0;columns:1}
.toc li{display:flex;gap:4mm;margin:0;padding:1.3mm 0;border-bottom:.5pt dotted ${c['chalk-300']}}
.toc li span{flex:1}
.toc li b{font:500 7.5pt/14.5pt Onest;color:${c['stone-700']};font-variant-numeric:tabular-nums}
.foot{display:grid;grid-template-columns:1fr auto;gap:10mm;align-items:end;padding:3.2mm 0 10mm;border-top:.5pt solid ${c['chalk-300']};font:500 7pt/9.5pt Onest;color:${c['stone-600']}}
.foot b{font-weight:600;color:${c['ink-900']}}
.foot a{color:inherit;text-decoration:none;white-space:nowrap}
.pg{white-space:nowrap;font-variant-numeric:tabular-nums}`,
  ].join('\n');
}

/** HTML образца: страницы с шапкой, разделами и колонтитулом; при переполнении make-pdf падает (overflow-проверка) */
export function renderHtml(x: Sample, a: Assets): string {
  const accent = x.zhk ? a.zhk[x.zhk.id] : (['pine-50', 'pine-700', 'pine-300'] as const);
  const total = x.pages.length;
  const mark = a.wordmark.replace('<svg ', '<svg class="mark" aria-hidden="true" ');
  if (!x.footer.startsWith(STAMP)) throw new Error(`[docs] ${x.id}: колонтитул начинается не с «${STAMP}»`);
  const footer = `<b>${esc(STAMP)}</b>${t(x.footer.slice(STAMP.length))} <a href="${esc(x.url)}">${esc(x.url)}</a>`;
  const pages = x.pages.map((p, i) => {
    const head =
      i === 0
        ? `<header class="head">${x.zhk ? `<p class="zhk"><i></i>${t(`ЖК «${x.zhk.name}»`)}</p>` : ''}` +
          `<p class="issuer">${t(x.issuer)}</p><h1>${t(x.title)}</h1>` +
          `<p class="meta"><span>${t(`№ ${x.number}`)}</span><span>${t(`от ${x.date}`)}</span></p><div class="rule" aria-hidden="true"></div></header>`
        : `<h2>${t(p.h ?? '')}</h2>`;
    const toc =
      i === 0 && total > 2
        ? `<nav class="toc" aria-label="Содержание"><h2>Содержание</h2><ol>${x.pages
            .slice(1)
            .flatMap((q, k) =>
              [q.h ?? '', ...q.blocks.flatMap((b) => (b.t === 'h' ? [b.text] : []))].map(
                (h) => `<li><span>${t(h)}</span><b>${t(`стр. ${k + 2}`)}</b></li>`,
              ),
            )
            .join('')}</ol></nav>`
        : '';
    return (
      `<section class="page"><div class="top" aria-hidden="true">${mark}<span class="run">${i ? t(`${x.title} · № ${x.number}`) : ''}</span>` +
      `<span class="stamp">${esc(STAMP)}</span></div>` +
      `<div class="body">${head}${p.blocks.map(block).join('')}${toc}</div>` +
      `<footer class="foot"><p>${footer}</p><p class="pg" aria-hidden="true">${t(`стр. ${i + 1} из ${total}`)}</p></footer></section>`
    );
  });
  return (
    `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="robots" content="noindex">` +
    `<title>${esc(x.pdfTitle)}</title><style>${css(a, accent)}</style></head><body>${pages.join('')}</body></html>`
  );
}
