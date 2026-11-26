#!/usr/bin/env node
// Шаг prebuild (10 §10.20, D63): PDF-образцы documents.json → public/files/dokumenty/** (gitignore) и манифест
// src/.generated/documents.json (размер для DocCard, docView()). Кеш по sha256 HTML — .cache/pdf/<браузер-версия>/; без
// изменений данных, шаблона, эпохи и версии Chrome браузер не запускается; Chrome обновился — PDF собираются заново, кеш
// прежней версии удаляется. URL в колонтитуле — PUBLIC_SITE_URL или основной домен (D101).
//   node scripts/docs/make-pdf.mjs [--force]
//   node scripts/docs/make-pdf.mjs --check   — без Chrome: манифест той же эпохи, HTML не менялся, файлы = sha; иначе exit 1
import { fileURLToPath } from 'node:url';
import { DOMAIN } from '../../hosting.config.mjs';
import { MAX_BYTES, checkPdfs, makePdfs } from './pdf.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const site = process.env.PUBLIC_SITE_URL || `https://${DOMAIN}`;
const t0 = performance.now();

if (process.argv.includes('--check')) {
  const errors = checkPdfs({ root, site });
  if (errors.length) {
    console.error(`[docs] --check: ${errors.length} расхождений\n${errors.slice(0, 30).join('\n')}`);
    process.exit(1);
  }
  console.log(`[docs] --check: PDF и манифест = каталог и HTML · ${((performance.now() - t0) / 1000).toFixed(1)} с`);
} else {
  const { manifest, rendered, cached, removed, pruned } = await makePdfs({ root, site, force: process.argv.includes('--force') });
  const files = Object.entries(manifest.files);
  const total = files.reduce((s, [, f]) => s + f.bytes, 0);
  const [maxId, max] = files.reduce((a, [id, f]) => (f.bytes > a[1].bytes ? [id, f] : a), files[0]);
  const kb = (b) => (b / 1024).toFixed(1).replace('.', ',');
  console.log(
    `[docs] ${files.length} PDF (эпоха ${manifest.epoch}, ${manifest.browser}): собрано ${rendered.length}, из кеша ${cached.length}` +
      `${removed.length ? `, удалено ${removed.length}` : ''}${pruned ? `, кеш других версий −${pruned}` : ''}` +
      `; Σ ${kb(total)} КБ, max ${kb(max.bytes)} КБ (${maxId}) ≤ ${MAX_BYTES / 1024}` +
      ` · ${((performance.now() - t0) / 1000).toFixed(1)} с`,
  );
}
