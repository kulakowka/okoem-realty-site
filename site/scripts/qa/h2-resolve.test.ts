import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodePath, existsExact, parseRange, redirector, resolveFile } from './h2-resolve.mjs';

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

describe('qa/h2-resolve: края запросов (ревью qa r1 P2-26)', () => {
  it('файл со слэшем — 404 (было ENOTDIR → 500); битый %-код — null (400)', () => {
    const d = dist();
    writeFileSync(join(d, '404.html'), '<p>');
    expect(resolveFile(d, '/404.html/')).toEqual({ status: 404 });
    expect(resolveFile(d, '/404.html')).toEqual({ status: 200, file: join(d, '404.html') });
    expect(decodePath('/%')).toBeNull();
    expect(decodePath('/%zz/')).toBeNull();
    expect(decodePath('/karta-sayta/%D0%B0')).toBe('/karta-sayta/а');
  });
  it('Range: 206 по диапазону и суффиксу; за концом, bytes=-0 и обратный — 416; нераспознанный — целиком', () => {
    expect(parseRange('bytes=0-1023', 5000)).toEqual({ start: 0, end: 1023 });
    expect(parseRange('bytes=4000-', 5000)).toEqual({ start: 4000, end: 4999 });
    expect(parseRange('bytes=-500', 5000)).toEqual({ start: 4500, end: 4999 });
    expect(parseRange('bytes=0-99999', 5000)).toEqual({ start: 0, end: 4999 });
    expect(parseRange('bytes=-0', 5000)).toBe('unsatisfiable');
    expect(parseRange('bytes=500-100', 5000)).toBe('unsatisfiable');
    expect(parseRange('bytes=5000-', 5000)).toBe('unsatisfiable');
    expect(parseRange('bytes=-', 5000)).toBeNull();
    expect(parseRange('items=0-1', 5000)).toBeNull();
    expect(parseRange(undefined, 5000)).toBeNull();
  });
});

describe('qa/h2-resolve: редиректы hosting() раньше файлов (ревью r1 seo P2-7)', () => {
  const go = redirector([
    { source: '/index.html', destination: '/', type: 301 },
    { regex: '^/(?P<p>.+)/index\\.html$', destination: '/:p/', type: 301 },
    { source: '/zhk/:zk/staroe/', destination: '/zhk/:zk/', type: 301 },
    { source: '/arhiv/**', destination: '/novosti/', type: 302 },
  ]);
  it('/index.html → /, /{путь}/index.html → /{путь}/ (RE2 (?P<p>) → :p)', () => {
    expect(go('/index.html')).toEqual({ status: 301, location: '/' });
    expect(go('/zhk/tihiy-zaton/index.html')).toEqual({ status: 301, location: '/zhk/tihiy-zaton/' });
    expect(go('/zhk/tihiy-zaton/')).toBeNull();
    expect(go('/index.htm')).toBeNull();
  });
  it('source: сегмент :имя — захват, ** — глоб; type 302', () => {
    expect(go('/zhk/olhovyy-yar/staroe/')).toEqual({ status: 301, location: '/zhk/olhovyy-yar/' });
    expect(go('/zhk/a/b/staroe/')).toBeNull();
    expect(go('/arhiv/2025/x/')).toEqual({ status: 302, location: '/novosti/' });
  });
  it('без правил — null (lifecycle MVP пуст)', () => {
    expect(redirector([])('/index.html')).toBeNull();
  });
});
