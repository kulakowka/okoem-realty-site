import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { existsExact, resolveFile } from './h2-resolve.mjs';

function dist() {
  const d = mkdtempSync(join(tmpdir(), 'okoem-h2-'));
  mkdirSync(join(d, 'karta-sayta'));
  writeFileSync(join(d, 'karta-sayta', 'index.html'), '<p>');
  writeFileSync(join(d, 'index.html'), '<p>');
  writeFileSync(join(d, 'robots.txt'), '');
  mkdirSync(join(d, 'pusto'));
  return d;
}

describe('qa/h2-resolve: путь запроса → файл (как Firebase Hosting)', () => {
  it('каталог со слэшем → index.html, без слэша → 301, файл → 200', () => {
    const d = dist();
    expect(resolveFile(d, '/')).toEqual({ status: 200, file: join(d, 'index.html') });
    expect(resolveFile(d, '/karta-sayta/')).toEqual({ status: 200, file: join(d, 'karta-sayta', 'index.html') });
    expect(resolveFile(d, '/karta-sayta')).toEqual({ status: 301, location: '/karta-sayta/' });
    expect(resolveFile(d, '/robots.txt')).toEqual({ status: 200, file: join(d, 'robots.txt') });
  });
  it('другой регистр — 404 и на APFS (просьба ревью core r1, [redirect-chain])', () => {
    const d = dist();
    expect(resolveFile(d, '/KARTA-SAYTA/')).toEqual({ status: 404 });
    expect(resolveFile(d, '/Karta-sayta')).toEqual({ status: 404 });
    expect(resolveFile(d, '/ROBOTS.TXT')).toEqual({ status: 404 });
    expect(resolveFile(d, '/karta-sayta/INDEX.html')).toEqual({ status: 404 });
  });
  it('dot-сегменты, выход из dist, каталог без index.html — 404', () => {
    const d = dist();
    expect(resolveFile(d, '/.git/config')).toEqual({ status: 404 });
    expect(resolveFile(d, '/../etc/passwd')).toEqual({ status: 404 });
    expect(resolveFile(d, '/pusto/')).toEqual({ status: 404 });
    expect(resolveFile(d, '/net/')).toEqual({ status: 404 });
  });
  it('симлинк внутри сборки (video → main) разрешается по своему имени', () => {
    const d = dist();
    const ext = mkdtempSync(join(tmpdir(), 'okoem-h2-ext-'));
    writeFileSync(join(ext, 'v1.mp4'), 'x');
    symlinkSync(ext, join(d, 'video'));
    expect(resolveFile(d, '/video/v1.mp4')).toEqual({ status: 200, file: join(d, 'video', 'v1.mp4') });
    expect(existsExact(d, '/VIDEO/v1.mp4')).toBe(false);
  });
});
