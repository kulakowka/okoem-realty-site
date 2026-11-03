// Время легенды (D7, 10 §10.3) — единственное место, где на сборке появляется «сегодня». Даты в данных хранятся
// от ANCHOR; сдвиг на Δ = epoch − ANCHOR: даты — на дни, месяцы — по 15-му числу, кварталы — по середине квартала
// (квартал даты d(15-е среднего месяца)), годы — на floor(Δ/365). market.json и mortgage-programs.json не сдвигаются. Голый Node: env — из process.env.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dateText, monthText, quarterText } from './format.ts';

export const ANCHOR = '2026-11-01';
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const DAY = 86_400_000;

const toMs = (iso: string) => {
  if (!ISO.test(iso)) throw new Error(`legend: не ISO-дата «${iso}»`);
  return Date.parse(`${iso}T00:00:00Z`);
};
const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * Эпоха сборки: `LEGEND_EPOCH`; пусто — в `open`/`prod` из `seo/epoch.lock`, иначе ANCHOR (verify, зоны, тесты).
 * `deploy-demo.sh` в `closed` передаёт сегодня по МСК. Путь lock — от каталога site/ (cwd сборки и скриптов).
 */
export function epoch(env: Record<string, string | undefined> = process.env): string {
  const e = env.LEGEND_EPOCH?.trim();
  if (e) {
    toMs(e);
    return e;
  }
  if (env.INDEXING_MODE === 'open' || env.INDEXING_MODE === 'prod') {
    const lock = join(env.OKOEM_SITE_DIR ?? process.cwd(), 'seo', 'epoch.lock');
    if (existsSync(lock)) return readFileSync(lock, 'utf8').trim();
  }
  return ANCHOR;
}

export interface Legend {
  epoch: string;
  /** Δ в днях от ANCHOR */
  delta: number;
  /** День: «2026-11-14» → + Δ дней */
  d(iso: string): string;
  /** Месяц «2026-10»: месяц даты d('2026-10-15') */
  m(ym: string): string;
  /** Квартал «2027-Q2» → квартал даты d(«2027-05-15»): сдвиг кварталов идёт вместе со сдвигом дней ({{d}} + {{q}}) */
  q(qq: string): string;
  /** Год + floor(Δ/365) */
  y(year: number): number;
  /** Дата «на …» цен и статусов = эпоха */
  asOf(): string;
}

/** Легенда для заданной эпохи (тесты и prebuild передают её явно) */
export function legendAt(at: string): Legend {
  const delta = Math.round((toMs(at) - toMs(ANCHOR)) / DAY);
  const d = (iso: string) => toIso(toMs(iso) + delta * DAY);
  return {
    epoch: at,
    delta,
    d,
    m: (ym) => {
      if (!/^\d{4}-\d{2}$/.test(ym)) throw new Error(`legend: не месяц «${ym}»`);
      return d(`${ym}-15`).slice(0, 7);
    },
    q: (qq) => {
      const mm = /^(\d{4})-Q([1-4])$/.exec(qq);
      if (!mm) throw new Error(`legend: не квартал «${qq}»`);
      const mid = d(`${mm[1]}-${String(Number(mm[2]) * 3 - 1).padStart(2, '0')}-15`);
      return `${mid.slice(0, 4)}-Q${Math.ceil(Number(mid.slice(5, 7)) / 3)}`;
    },
    y: (year) => year + Math.floor(delta / 365),
    asOf: () => at,
  };
}

let current: Legend | undefined;
/** Легенда текущей сборки (по env), мемо */
export const legend = (): Legend => (current ??= legendAt(epoch()));

const TOKEN = /\{\{(d|m|q|y) ([0-9Q-]+)\}\}/g;
/**
 * Токены дат легенды в текстах (D7, D105): `{{d 2026-11-14}}` → «14 ноября 2026», `{{m 2026-10}}` → «октябрь 2026»,
 * `{{q 2027-Q2}}` → «II кв. 2027», `{{y 2011}}` → «2011» — со сдвигом эпохи.
 */
export function expand(text: string, l: Legend = legend()): string {
  return text.replace(TOKEN, (_, kind: string, v: string) => {
    if (kind === 'd') return dateText(l.d(v));
    if (kind === 'm') return monthText(l.m(v));
    if (kind === 'q') return quarterText(l.q(v));
    return String(l.y(Number(v)));
  });
}
