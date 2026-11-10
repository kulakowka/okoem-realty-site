#!/usr/bin/env node
// Шаг prebuild 4 (60 §60.6, D18): каталог на эпохе сборки → src/.generated/catalog.json (gitignore) →
// `~/.generated/catalog.json?url` → /_astro/catalog.<hash>.json. Бюджет ≤ 16 КБ br (ориентир ≈ 8,5).
// Сначала — самопроверка корзин квиза на эпохе сборки (80 §80.10.2, D52): нарушение — исключение, сборка падает
// до записи файла (тест — client-script.test.ts).
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';
import { quizBuckets } from '../../src/lib/catalog/indexes.ts';
import { getCatalog } from '../../src/lib/catalog/load.ts';
import { clientCatalog } from './client-json.ts';

const out = fileURLToPath(new URL('../../src/.generated/', import.meta.url));
const cat = getCatalog();
const quiz = quizBuckets(cat);
const json = JSON.stringify(clientCatalog(cat));
const br = brotliCompressSync(json, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
if (br > 16 * 1024) throw new Error(`[catalog] catalog.json ${br} Б br > 16 КБ (D18)`);
mkdirSync(out, { recursive: true });
writeFileSync(`${out}catalog.json`, json);
console.log(`[catalog] src/.generated/catalog.json: ${json.length} Б, ${(br / 1024).toFixed(1)} КБ br, эпоха ${cat.asOf}`);
console.log(
  `[catalog] квиз: ${quiz.buckets.length} корзин, границы ${quiz.edges.map((e) => e / 1e6).join(' · ')} млн, VIP с ${quiz.vipFrom / 1e6}`,
);
