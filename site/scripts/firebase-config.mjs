#!/usr/bin/env node
// firebase.json из hosting.config.mjs (60 §60.11): node scripts/firebase-config.mjs --mode closed|open|prod --public dist --out firebase.json
import { writeFileSync } from 'node:fs';
import { hosting } from '../hosting.config.mjs';

const arg = (name, def) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : def;
};
const mode = arg('--mode', 'closed');
if (!['closed', 'open', 'prod'].includes(mode)) throw new Error(`--mode: ${mode}`);
const out = arg('--out', 'firebase.json');
writeFileSync(out, `${JSON.stringify({ hosting: hosting({ mode, publicDir: arg('--public', 'dist') }) }, null, 2)}\n`);
console.log(`${out}: hosting, режим ${mode}`);
