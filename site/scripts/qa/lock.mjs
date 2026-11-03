// Один замерный Chrome на машину (60 §60.16 п. 3): LH и INP — под lock ${TMPDIR}/okoem-lh.lock (LH_LOCK).
// В файле — PID владельца; мёртвый PID снимается; ожидание дольше 30 мин — ошибка «повторить» (не провал зоны).
import { closeSync, openSync, readFileSync, unlinkSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const LOCK = process.env.LH_LOCK ?? join(tmpdir(), 'okoem-lh.lock');
export const WAIT_MAX = 30 * 60_000;

const alive = (/** @type {number} */ pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return /** @type {NodeJS.ErrnoException} */ (e).code === 'EPERM';
  }
};

/** Взять lock (ждёт освобождения); снимается releaseLock() и по выходу процесса */
export async function acquireLock(file = LOCK, waitMax = WAIT_MAX) {
  const started = Date.now();
  for (;;) {
    try {
      const fd = openSync(file, 'wx');
      writeSync(fd, String(process.pid));
      closeSync(fd);
      process.once('exit', () => releaseLock(file));
      for (const sig of /** @type {const} */ (['SIGINT', 'SIGTERM'])) process.once(sig, () => (releaseLock(file), process.exit(130)));
      return;
    } catch (e) {
      if (/** @type {NodeJS.ErrnoException} */ (e).code !== 'EEXIST') throw e;
      let pid = 0;
      try {
        pid = Number(readFileSync(file, 'utf8').trim());
      } catch {}
      if (!pid || !alive(pid)) {
        try {
          unlinkSync(file);
        } catch {}
        continue;
      }
      if (Date.now() - started > waitMax) throw new Error(`lock ${file} занят дольше ${waitMax / 60_000} мин (PID ${pid}) — повторите`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

/** Снять lock, если он наш */
export function releaseLock(file = LOCK) {
  try {
    if (Number(readFileSync(file, 'utf8').trim()) === process.pid) unlinkSync(file);
  } catch {}
}
