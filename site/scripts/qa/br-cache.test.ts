import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { brCache } from './br-cache.mjs';

const body = Buffer.from('<!doctype html><p>Окоём</p>'.repeat(2000));

describe('qa/br-cache: кеш brotli h2.mjs', () => {
  it('20 параллельных запросов одного файла на пустом кеше — один .br, без tmp и ошибок', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'okoem-br-'));
    const get = brCache(dir);
    const out = await Promise.all(Array.from({ length: 20 }, () => get(body)));
    expect(new Set(out).size).toBe(1); // одно обещание на всех
    expect(brotliDecompressSync(out[0]!).equals(body)).toBe(true);
    expect(readdirSync(dir)).toEqual([expect.stringMatching(/^[0-9a-f]{64}\.br$/)]);
  });
  it('два кеша (два процесса h2) на одном каталоге параллельно — без ENOENT', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'okoem-br-'));
    const [a, b] = [brCache(dir), brCache(dir)];
    const files = Array.from({ length: 5 }, (_, i) => Buffer.from(`${i}`.repeat(50_000)));
    const out = await Promise.all(files.flatMap((f) => [a(f), b(f), a(f), b(f)]));
    expect(out).toHaveLength(20);
    expect(readdirSync(dir).filter((f) => f.endsWith('.tmp'))).toEqual([]);
    expect(readdirSync(dir)).toHaveLength(5);
  });
  it('повторный старт читает кеш', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'okoem-br-'));
    const first = await brCache(dir)(body);
    const again = await brCache(dir)(body);
    expect(again.equals(first)).toBe(true);
  });
});
