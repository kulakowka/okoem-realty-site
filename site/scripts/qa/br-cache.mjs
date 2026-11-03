// Кеш brotli q11 для h2.mjs (60 §60.16 п. 1): .cache/br/{sha256}.br, повторный старт — без пересжатия.
// Параллельные запросы одного файла ждут одно обещание (мемо до await), запись — через уникальный tmp
// (pid + счётчик) и rename: два процесса h2.mjs на одном кеше не мешают друг другу (ревью P1-2: ENOENT → 500).
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants } from 'node:zlib';

const br = promisify(brotliCompress);
let seq = 0; // на модуль: уникален и для нескольких кешей в одном процессе

/** Сжатие с кешем в dir: (buf) => Promise<Buffer> */
export function brCache(dir) {
  mkdirSync(dir, { recursive: true });
  /** @type {Map<string, Promise<Buffer>>} */
  const mem = new Map();
  const load = async (key, buf) => {
    const file = join(dir, `${key}.br`);
    try {
      return await readFile(file);
    } catch {
      // нет в кеше — сжимаем
    }
    const out = await br(buf, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: buf.length } });
    const tmp = `${file}.${process.pid}.${++seq}.tmp`;
    await writeFile(tmp, out);
    await rename(tmp, file);
    return out;
  };
  return (/** @type {Buffer} */ buf) => {
    const key = createHash('sha256').update(buf).digest('hex');
    let p = mem.get(key);
    if (!p) {
      p = load(key, buf);
      mem.set(key, p);
      p.catch(() => mem.delete(key)); // ошибка записи — следующий запрос попробует снова
    }
    return p;
  };
}
