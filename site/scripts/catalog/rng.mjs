// Детерминированный ГПСЧ каталога (10 §10.10): FNV-1a 32 → mulberry32. Ключ — строка вида `lot:{sectionId}:{floor}:{pos}`,
// поэтому удаление корпуса не сдвигает числа чужих лотов. Date.now(), Math.random() и обход объектов без сортировки
// ключей в scripts/catalog/** запрещены.
import { SEED } from '../../src/data/catalog.config.ts';

/** @param {string} s */
export const hash32 = (s) => {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(s)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h;
};

/** @param {number} a @returns {() => number} [0, 1) */
export const mulberry32 = (a) => () => {
  a |= 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** @param {string} key */
export const rng = (key) => mulberry32(hash32(`${SEED}:${key}`));
