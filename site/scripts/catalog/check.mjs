#!/usr/bin/env node
// Шаг prebuild 3 (60 §60.6): sha256 повторной генерации = src/data/catalog/** (иначе сборка падает)
process.argv.push('--check');
await import('./generate.mjs');
