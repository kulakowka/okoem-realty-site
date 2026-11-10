// iptc-dist.sh (90 §90.15.4, 70 §70.15.3): метка ИИ в кадрах сборки; сборка без OG — не ошибка (ревью r1 perf P2-3).
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, describe, expect, it } from 'vitest';

const SCRIPT = join(import.meta.dirname, 'iptc-dist.sh');
const hasExiftool = spawnSync('exiftool', ['-ver']).status === 0;
const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

/** Сборка-заглушка: кадр ЖК, план (не кадр) и, по желанию, OG */
async function dist(withOg: boolean): Promise<string> {
  const d = mkdtempSync(join(tmpdir(), 'iptc-dist-'));
  dirs.push(d);
  const jpg = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#888' } })
    .jpeg()
    .toBuffer();
  mkdirSync(join(d, '_astro'));
  writeFileSync(join(d, '_astro/tihiy-zaton-fasad.abc_1.jpg'), jpg);
  writeFileSync(join(d, '_astro/plan-k1.abc.jpg'), jpg);
  if (withOg) {
    mkdirSync(join(d, 'og'));
    writeFileSync(join(d, 'og/zhk-tihiy-zaton.jpg'), jpg);
    writeFileSync(join(d, 'og/razdel-novosti.jpg'), jpg);
  }
  return d;
}
const marked = (f: string) => execFileSync('exiftool', ['-s3', '-XMP-iptcExt:DigitalSourceType', f], { encoding: 'utf8' }).trim();
const AI = 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia';

describe.skipIf(!hasExiftool)('iptc-dist.sh', () => {
  it('сборка без og/ (и без default.jpg): exit 0, кадр размечен, план — нет', async () => {
    const d = await dist(false);
    const r = spawnSync('bash', [SCRIPT, d], { encoding: 'utf8' });
    expect([r.status, r.stdout + r.stderr]).toEqual([0, expect.stringContaining('метка ИИ в 1 файлах')]);
    expect(marked(join(d, '_astro/tihiy-zaton-fasad.abc_1.jpg'))).toBe(AI);
    expect(marked(join(d, '_astro/plan-k1.abc.jpg'))).toBe('');
  });
  it('OG zhk-* — размечен, razdel-* — нет (кадра ИИ на нём нет)', async () => {
    const d = await dist(true);
    expect(spawnSync('bash', [SCRIPT, d]).status).toBe(0);
    expect(marked(join(d, 'og/zhk-tihiy-zaton.jpg'))).toBe(AI);
    expect(marked(join(d, 'og/razdel-novosti.jpg'))).toBe('');
  });
  it('нет папки сборки — exit 1', () => {
    expect(spawnSync('bash', [SCRIPT, join(tmpdir(), 'iptc-dist-нет')]).status).toBe(1);
  });
});
