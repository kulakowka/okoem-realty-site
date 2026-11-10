// seo-lock: формат lock, слияние без удаления, гейт [url-lock] — исчезнувший URL без 301, новый URL без строки.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { HEADER, checkLock, formatLock, mergeLock, parseLock, pinnedEpoch } from './seo-lock.mjs';

const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
const lifecycle = (redirects: { from: string; to: string }[] = []) => ({ v: 1, below: [], redirects });
const LOCK = `${HEADER}\n/\t2026-11-01\n/zhk/\t2026-11-01\n/zhk/tihiy-zaton/kvartira/k4-118/\t2026-11-01\n`;

describe('seo-lock', () => {
  it('parseLock / formatLock: круг без потерь, заголовок и сортировка', () => {
    const lock = parseLock(LOCK);
    expect(lock.errors).toEqual([]);
    expect(lock.sorted).toBe(true);
    expect([...lock.entries.keys()]).toEqual(['/', '/zhk/', '/zhk/tihiy-zaton/kvartira/k4-118/']);
    expect(formatLock(lock.entries)).toBe(LOCK);
  });
  it('parseLock: ошибки формата, повтор, порядок', () => {
    const lock = parseLock('/zhk/\t2026-11-01\n/\t2026-11-01\n/zhk/\tвчера\n/x/ 2026-11-01\n');
    expect(lock.sorted).toBe(false);
    expect(lock.errors).toEqual([
      'строка 3: дата «вчера» не ГГГГ-ММ-ДД',
      'строка 3: повтор /zhk/',
      'строка 4: не «путь<TAB>дата»: «/x/ 2026-11-01»',
    ]);
  });
  it('[url-lock] строки не по алфавиту — своё сообщение', () => {
    const lock = parseLock(`${HEADER}\n/zhk/\t2026-11-01\n/\t2026-11-01\n`);
    const r = checkLock(lock, { pubs: new Set(['/', '/zhk/']), lifecycle: lifecycle(), epoch: '2026-11-01' });
    expect(r.errors).toContain('[url-lock] seo/published-urls.lock: строки не по алфавиту (seo-lock --write пересортирует)');
  });
  it('mergeLock: новые — с датой эпохи, старые даты не меняются, ничего не удаляется', () => {
    const { entries, added } = mergeLock(parseLock(LOCK).entries, ['/', '/kvartiry/'], '2026-12-01');
    expect(added).toEqual(['/kvartiry/']);
    expect(entries.get('/')).toBe('2026-11-01');
    expect(entries.get('/kvartiry/')).toBe('2026-12-01');
    expect(entries.has('/zhk/tihiy-zaton/kvartira/k4-118/')).toBe(true);
  });
  it('[url-lock] чисто, когда published() = lock', () => {
    const pubs = new Set(['/', '/zhk/', '/zhk/tihiy-zaton/kvartira/k4-118/']);
    const r = checkLock(parseLock(LOCK), { pubs, lifecycle: lifecycle(), epoch: '2026-11-01' });
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });
  it('[url-lock] исчез без 301 — ошибка; с 301 на опубликованное — нет; 301 в пустоту — ошибка', () => {
    const pubs = new Set(['/', '/zhk/']);
    const lot = '/zhk/tihiy-zaton/kvartira/k4-118/';
    expect(checkLock(parseLock(LOCK), { pubs, lifecycle: lifecycle(), epoch: '2026-11-01' }).errors).toEqual([
      `[url-lock] ${lot}: исчез из published() без 301 в lifecycle.json (URL навсегда, 50 §50.5)`,
    ]);
    expect(checkLock(parseLock(LOCK), { pubs, lifecycle: lifecycle([{ from: lot, to: '/zhk/' }]), epoch: '2026-11-01' }).errors).toEqual(
      [],
    );
    expect(checkLock(parseLock(LOCK), { pubs, lifecycle: lifecycle([{ from: lot, to: '/net/' }]), epoch: '2026-11-01' }).errors).toEqual([
      `[url-lock] ${lot}: 301 на неопубликованное /net/`,
    ]);
  });
  it('[url-lock] новый URL — предупреждение; дата позже эпохи, путь вне ROUTES, нет в dist — ошибки', () => {
    const pubs = new Set(['/', '/zhk/', '/zhk/tihiy-zaton/kvartira/k4-118/', '/kvartiry/']);
    const lock = parseLock(`/\t2026-11-01\n/bad path/\t2026-11-01\n/zhk/\t2026-12-01\n/zhk/tihiy-zaton/kvartira/k4-118/\t2026-11-01\n`);
    const r = checkLock(lock, { pubs, lifecycle: lifecycle(), epoch: '2026-11-01', distPages: new Set(['/', '/zhk/']) });
    expect(r.errors).toEqual([
      '[url-lock] /bad path/: путь вне ROUTES',
      '[url-lock] /bad path/: исчез из published() без 301 в lifecycle.json (URL навсегда, 50 §50.5)',
      '[url-lock] /zhk/: первая публикация 2026-12-01 позже эпохи 2026-11-01',
      '[url-lock] /zhk/tihiy-zaton/kvartira/k4-118/: в lock и published(), нет в dist',
    ]);
    expect(r.warnings).toEqual(['[url-lock] seo/published-urls.lock: новых URL 1 без строки (/kvartiry/) — seo-lock --write']);
  });
  it('pinnedEpoch: --epoch или seo/epoch.lock', () => {
    const dir = mkdtempSync(join(tmpdir(), 'okoem-lock-'));
    dirs.push(dir);
    writeFileSync(join(dir, 'epoch.lock'), '2026-11-01\n');
    expect(pinnedEpoch('2026-12-01', join(dir, 'none'))).toBe('2026-12-01');
    expect(pinnedEpoch(undefined, join(dir, 'epoch.lock'))).toBe('2026-11-01');
    expect(pinnedEpoch(undefined, join(dir, 'none'))).toBeNull();
    expect(pinnedEpoch('завтра')).toBeNull();
  });
});

describe('seo-lock CLI: --dist (ревью r1·10.11)', () => {
  const SITE = fileURLToPath(new URL('..', import.meta.url));
  const cli = (dist: string) =>
    spawnSync(process.execPath, ['scripts/seo-lock.mjs', '--check', '--dist', dist], { cwd: SITE, encoding: 'utf8', timeout: 60_000 });
  it('нет сборки — ✗ и код 1 и по абсолютному пути, и с опечаткой; абсолютный путь к сборке — берётся', () => {
    const missing = join(tmpdir(), 'okoem-no-such-dist');
    for (const d of [missing, 'dist-audti']) {
      const r = cli(d);
      expect(r.status, r.stdout).toBe(1);
      expect(r.stdout).toMatch(/✗ \[seo-lock\] нет сборки в /);
    }
    const dir = mkdtempSync(join(tmpdir(), 'okoem-lock-dist-'));
    dirs.push(dir);
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>x</title>');
    expect(cli(dir).stdout).not.toMatch(/нет сборки/);
  });
});
