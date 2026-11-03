#!/usr/bin/env node
// Спайк d [data + qa] (60 §60.19, первая неделя фазы 1): сборка на 1 958 лотах — время и память при build.concurrency 1/2/4.
// Принимаем, если холодная ≤ 6 мин, с кешем ≤ 90 с, RSS ≤ 4 ГБ; иначе — AVIF effort 3 для ≥ 1600 → concurrency → ширины.
//   node scripts/qa/spike-d.mjs [--concurrency 1,2,4] [--lots N] [--warm-only] [--json file]
// Стенд — копия сайта в .cache/spike-d/site (вне git, чужие файлы не трогаем): страница src/pages/spike-d/[lot].astro (с «_» Astro файл не маршрутизирует)
// на настоящем Base — крошки, H1, инлайн-<PlanSvg> планировки лота, <Img> «Вид» по паспорту, цена, Dz, ◀ и блоки
// spike-blocks до бюджета T08 (≈ 28 КБ br, DOM ≈ 1 400); astro.config — build.concurrency из SPIKE_CONCURRENCY.
// Замер — /usr/bin/time -l (macOS: «maximum resident set size»), стена — performance.now; холодная — без .cache/astro и vite.
// Запуск — через семафор машины: bash ../.builds/slot.sh node scripts/qa/spike-d.mjs
import { execFileSync, spawn } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
  readlinkSync,
  lstatSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { args, line, writeReport } from './cli.mjs';

const SITE = fileURLToPath(new URL('../..', import.meta.url));
const STAND = join(SITE, '.cache', 'spike-d', 'site');
export const LIMITS = { coldS: 360, warmS: 90, rssGb: 4 };

/** Страница стенда: лот T08 на Base (getStaticPaths — все квартиры и ТХ каталога или первые N) */
export const PAGE = (/** @type {number} */ limit) => `---
// Стенд спайка d (scripts/qa/spike-d.mjs) — только в .cache/spike-d, в git не попадает
import '~/styles/plans/critical/plan.css';
import Base from '~/layouts/Base.astro';
import Head from '~/components/seo/Head.astro';
import Breadcrumbs from '~/components/layout/Breadcrumbs.astro';
import Badge from '~/components/ui/Badge.astro';
import Button from '~/components/ui/Button.astro';
import Disclaimer from '~/components/ui/Disclaimer.astro';
import Img from '~/components/ui/Img.astro';
import PlanSvg from '~/components/plan/PlanSvg.astro';
import { IMG, manifest } from '~/lib/images';
import { getCatalog, isUnit } from '~/lib/catalog/load';
import { lotView } from '~/lib/catalog/indexes';
import { url } from '~/lib/routes';
import { tp } from '~/lib/typograf';
import Blocks from '../../dev/spike-blocks.astro';

export function getStaticPaths() {
  return getCatalog()
    .lots.filter(isUnit)
    .slice(0, ${limit})
    .map((l) => ({ params: { lot: l.id } }));
}
const v = lotView(Astro.params.lot);
// «Вид» — только у лотов с плитой (D65): кадр паспорта и оба кропа пресета view
const tile = \`\${v.zhk.id}-VIEW-\${v.view.side}-\${v.view.band}\`;
const viewId = ['', '~win-3x2', '~win-21x9'].every((c) => manifest[tile + c]) ? tile : null;
const price = \`\${v.price.toLocaleString('ru-RU')} ₽\`;
---

<Base page="ui" barProfile="lot" leadForms={['viewing', 'lot']}>
  <Head slot="head" title={\`Спайк d: \${v.title} | Окоём\`} description={\`Спайк d: \${v.title}, \${v.zhk.name}, корпус \${v.building.n}, этаж \${v.floor} — стенд сборки на всех лотах каталога.\`} />
  <section class="site-hero container" slot="hero">
    <Breadcrumbs items={[{ label: 'Главная', href: url.home() }, { label: v.zhk.name, href: v.zhk.url }, { label: \`№ \${v.number}\` }]} />
    <h1><span class="main">{tp(v.title)}</span><span class="rest">{tp(\`\${v.zhk.name}, корпус \${v.building.n}, этаж \${v.floor}, № \${v.number}\`)}</span></h1>
    <Badge kind={v.status === 'reserved' ? 'warn' : 'ok'}>{v.status}</Badge>
    <div class="plan-box"><PlanSvg layout={v.plan.layoutId} mode="inline" mirrored={v.plan.mirrored} /></div>
    <p data-price>{price}</p>
    <Disclaimer kind="zhk" zhk={v.zhk.id} />
    <Button size="l" data-hero-cta>Записаться на показ</Button>
  </section>
  <span slot="bar" data-price>{price}</span>
  {viewId && <Img id={viewId} sizes={IMG.view} />}
  <Blocks kind="lot" sections={17} prose={10} />
</Base>
`;

/** Время и пик памяти из вывода /usr/bin/time -l (macOS) */
export function parseTime(/** @type {string} */ out) {
  const real = /([\d.]+)\s+real/.exec(out)?.[1];
  const rss = /(\d+)\s+maximum resident set size/.exec(out)?.[1];
  return { s: real ? Number(real) : null, rssGb: rss ? Number(rss) / 1024 ** 3 : null };
}

/** Вердикт по строкам замера */
export function verdict(/** @type {{ c: number, cold: number | null, warm: number | null, rssGb: number | null }[]} */ rows) {
  const errors = [];
  for (const r of rows) {
    if (r.cold !== null && r.cold > LIMITS.coldS)
      errors.push(`[spike-d] concurrency ${r.c}: холодная ${r.cold.toFixed(0)} с > ${LIMITS.coldS}`);
    if (r.warm !== null && r.warm > LIMITS.warmS)
      errors.push(`[spike-d] concurrency ${r.c}: с кешем ${r.warm.toFixed(0)} с > ${LIMITS.warmS}`);
    if (r.rssGb !== null && r.rssGb > LIMITS.rssGb)
      errors.push(`[spike-d] concurrency ${r.c}: RSS ${r.rssGb.toFixed(2)} ГБ > ${LIMITS.rssGb}`);
  }
  return errors;
}

/** Стенд: копия сайта (APFS clone), симлинки как есть, своя страница и concurrency из env */
function prepare(/** @type {number} */ limit) {
  rmSync(join(SITE, '.cache', 'spike-d'), { recursive: true, force: true });
  mkdirSync(join(STAND, '.cache'), { recursive: true });
  for (const e of ['astro.config.mjs', 'hosting.config.mjs', 'package.json', 'tsconfig.json', 'src', 'public', 'scripts', 'seo']) {
    const from = join(SITE, e);
    if (existsSync(from)) cpSync(from, join(STAND, e), { recursive: true, verbatimSymlinks: true });
  }
  for (const link of ['node_modules', '.cache/media-crops', '.cache/media-ph']) {
    const from = join(SITE, link);
    if (existsSync(from)) symlinkSync(lstatSync(from).isSymbolicLink() ? readlinkSync(from) : from, join(STAND, link));
  }
  const cfg = join(STAND, 'astro.config.mjs');
  const src = readFileSync(cfg, 'utf8');
  if (!/concurrency: 2/.test(src)) throw new Error('spike-d: в astro.config.mjs нет concurrency: 2 — обновите стенд');
  writeFileSync(cfg, src.replace('concurrency: 2', 'concurrency: Number(process.env.SPIKE_CONCURRENCY ?? 2)'));
  mkdirSync(join(STAND, 'src/pages/spike-d'), { recursive: true });
  writeFileSync(join(STAND, 'src/pages/spike-d/[lot].astro'), PAGE(limit));
}

/** Сборка стенда под /usr/bin/time -l */
function build(/** @type {number} */ c) {
  return new Promise((done) => {
    const env = {
      ...process.env,
      PUBLIC_SITE_ENV: 'audit',
      INDEXING_MODE: 'open',
      LEGEND_EPOCH: '2026-11-01',
      PUBLIC_YM_ID: '',
      OUT_DIR: join(STAND, 'dist-d'),
      ASTRO_CACHE_DIR: join(STAND, '.cache/astro'),
      VITE_CACHE_DIR: join(STAND, '.cache/vite'),
      SPIKE_CONCURRENCY: String(c),
      OKOEM_ROOT: join(SITE, '..'),
    };
    const p = spawn('/usr/bin/time', ['-l', process.execPath, join(STAND, 'node_modules/astro/bin/astro.mjs'), 'build'], {
      cwd: STAND,
      env,
    });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => {
      const pages = existsSync(join(STAND, 'dist-d/spike-d')) ? readdirSync(join(STAND, 'dist-d/spike-d')).length : 0;
      done({ code, pages, ...parseTime(out), tail: out.trim().split('\n').slice(-3).join(' ⏎ ') });
    });
  });
}

if (import.meta.main) {
  const a = args();
  const json = a.opt('--json');
  const cs = a.opt('--concurrency', '1,2,4').split(',').map(Number);
  const limit = Number(a.opt('--lots', '100000'));
  const warmOnly = a.flag('--warm-only');
  prepare(limit);
  execFileSync('npm', ['run', 'prebuild'], { cwd: STAND, stdio: 'ignore', env: { ...process.env, OKOEM_ROOT: join(SITE, '..') } });
  const rows = [];
  for (const c of cs) {
    let cold = null;
    if (!warmOnly) {
      rmSync(join(STAND, '.cache/astro'), { recursive: true, force: true });
      rmSync(join(STAND, '.cache/vite'), { recursive: true, force: true });
      cold = /** @type {any} */ (await build(c));
      line(
        cold.code ? 'fail' : 'ok',
        `concurrency ${c} холодная: ${cold.s} с, RSS ${cold.rssGb?.toFixed(2)} ГБ, страниц ${cold.pages}${cold.code ? ` — ${cold.tail}` : ''}`,
      );
    }
    const warm = /** @type {any} */ (await build(c));
    line(
      warm.code ? 'fail' : 'ok',
      `concurrency ${c} с кешем: ${warm.s} с, RSS ${warm.rssGb?.toFixed(2)} ГБ, страниц ${warm.pages}${warm.code ? ` — ${warm.tail}` : ''}`,
    );
    rows.push({
      c,
      cold: cold?.s ?? null,
      warm: warm.s,
      rssGb: Math.max(cold?.rssGb ?? 0, warm.rssGb ?? 0) || null,
      pages: warm.pages,
      failed: !!(cold?.code || warm.code),
    });
  }
  const errors = [...verdict(rows), ...rows.filter((r) => r.failed).map((r) => `[spike-d] concurrency ${r.c}: сборка упала`)];
  for (const e of errors) line('fail', e);
  writeReport(json, { rows, errors, limits: LIMITS, lots: limit });
  process.exit(errors.length ? 1 : 0);
}
