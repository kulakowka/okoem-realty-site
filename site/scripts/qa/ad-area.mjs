#!/usr/bin/env node
// Правило 5 % для полос-предупреждений ипотеки (70 §70.4.6, D85 п. 3, 30 §30.18). usage:
//   node scripts/qa/ad-area.mjs (--dist <dir> | <base>) [T18 /url … | --all] [--write] [--json file]
//   · страницы — эталоны/URL; по умолчанию — эталоны с расчётом (T07, T08, T08t, T18 из templates.json), Г1 (§6.5,
//     70 §70.4.8) и любой эталон, чья страница в сборке несёт section[data-ad] (тизер расчёта на T03 и т. п.; ревью qa r1
//     P2-19): сданный (QA_DELIVERED) из AD_T без страницы или без section[data-ad] — ошибка, pending — пропуск;
//     --all — все HTML сборки с section[data-ad] (вне CI: 717 лотов × 5 ширин × 3 состояния — часы);
//   · ширины 360, 390, 768, 1280, 1440; состояния — SSR и худшие вводом после фокуса (ревью buy r2: hash цену не задаёт,
//     `down=0` вне грамматики): «Семейная», 1 ребёнок, минимальный взнос, цена 25 млн (два договора) и 60 млн (лимит
//     рыночной); на странице с полем цены и семейной программой комбо (оба договора) — предусловие, иначе «состояние
//     не достигнуто»;
//   · проверка (CI): каждая .ad-warn — во всю ширину секции, площадь ≥ 5 % секции, padding-block ≤ 12, текст ≥ 70 % высоты
//     полосы, без min-block-size; секция ≤ 2 500 px на 360 и ≤ 900 на 1440 (D132); у mortgage — обе фразы 70; ad.warnFs ∈ {18, 20, 24};
//   · --write (вне CI): наименьший кегль {18, 20, 24} по группам s · m · l (< 37.5em · 37.5–64em · ≥ 64em), при котором
//     обе полосы ≥ 5 % во всех состояниях → src/data/tokens.json (ad.warnFs) и npm run tokens; коммит — через core.
// --dist поднимает h2.mjs на свободном порту. Нечего мерить (всё pending) — пропуск (код 0). Код 1 — есть ошибки.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { args, context, launch, line, targets, writeReport } from './cli.mjs';
import { serveDist } from './serve.mjs';
import { delivered, distFile, loadTemplates } from './templates.mjs';

const SITE = fileURLToPath(new URL('../..', import.meta.url));
const TOKENS = join(SITE, 'src/data/tokens.json');
export const WIDTHS = [360, 390, 768, 1280, 1440];
export const SIZES = [18, 20, 24];
export const SHARE = 0.05;
export const PAD_MAX = 12;
export const FILL = 0.7;
export const HEIGHT_MAX = { 360: 2500, 1440: 900 }; // D132: худшее состояние (комбо + ошибка) на 360 — обязательный текст 70 §70.4.3–5
/**
 * Состояния калькулятора (70 §70.4.6): SSR и худшие — вводом после фокуса. Цена 25 млн при минимальном взносе даёт
 * кредит сверх лимита семейной (12 млн) — два договора (комбо, предусловие), 60 млн — лимит рыночной (maxLoan)
 * @type {readonly { id: string, price?: number, combo?: boolean }[]}
 */
export const STATES = [{ id: 'ssr' }, { id: 'combo', price: 25_000_000, combo: true }, { id: 'max', price: 60_000_000 }];
export const PHRASES = ['Изучите все условия кредита (займа)', 'Оценивайте свои финансовые возможности и риски'];
/** Группа брейкпоинта токена --ad-warn-fs-{s|m|l} */
export const groupOf = (/** @type {number} */ w) => (w < 600 ? 's' : w < 1024 ? 'm' : 'l');

/** Острова расчёта §7.3 Ж внутри section[data-ad] */
const CALCS = ['mortgage-calc', 'installment-calc'];

/**
 * Худшее состояние вводом (в странице, после фокуса и define острова): цена, «Семейная» и 1 ребёнок, взнос — минимум.
 * Предусловие комбо — поле цены и семейная программа есть: тогда видны оба договора ([data-slot="k0"], `k1`).
 * @param {import('playwright').Page} page
 * @param {{ id: string, price?: number, combo?: boolean }} st
 * @returns {Promise<{ need: boolean, reached: boolean, calc: string | null }>}
 */
export async function applyState(page, st) {
  const calc = page.locator(CALCS.map((c) => `section[data-ad] ${c}`).join(', ')).first();
  if (!(await calc.count())) return { need: false, reached: false, calc: null };
  const tag = await calc.evaluate((el) => el.localName);
  // остров грузится по намерению (data-load="intent"): фокус на поле → import() → define
  await calc
    .locator('input')
    .first()
    .focus({ timeout: 2_000 })
    .catch(() => {});
  await page.waitForFunction((t) => !!customElements.get(t), tag, { timeout: 5_000 }).catch(() => {});
  const radio = async (/** @type {string} */ sel) => {
    const r = calc.locator(sel).first();
    if (await r.count()) await r.check({ force: true, timeout: 2_000 }).catch(() => {});
    return (await r.count()) > 0;
  };
  const family = await radio('input[type="radio"][name$="prog"][value="family"]');
  await radio('input[type="radio"][name$="children"][value="1"]');
  const price = calc.locator('input[name$="price"]:not([type="hidden"])').first();
  const hasPrice = (await price.count()) > 0;
  if (st.price && hasPrice) await price.fill(String(st.price));
  // взнос — минимум ползунка (input → пересчёт острова)
  await calc.locator('input[type="range"][name$="down"]').evaluateAll((els) => {
    for (const el of /** @type {HTMLInputElement[]} */ (els)) {
      el.value = el.min;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  await page.waitForTimeout(600);
  const reached = await calc.evaluate((el) => {
    const sec = el.closest('section[data-ad]') ?? el;
    return (
      [...sec.querySelectorAll('[data-slot="k0"], [data-slot="k1"]')].filter((k) => !(/** @type {HTMLElement} */ (k).hidden)).length >= 2
    );
  });
  return { need: !!st.combo && tag === 'mortgage-calc' && hasPrice && family, reached, calc: tag };
}

/**
 * Замер секций [data-ad] в странице (сериализуется Playwright)
 * @returns {{ kind: string, w: number, h: number, warns: { w: number, h: number, inner: number, padTop: number, padBottom: number, textH: number, minH: string, text: string }[], text: string }[]}
 * inner — ширина содержимого секции (полоса «во всю ширину»)
 */
export function probeAd() {
  const range = document.createRange();
  return [...document.querySelectorAll('section[data-ad]')].map((sec) => {
    const cs = getComputedStyle(sec);
    const r = sec.getBoundingClientRect();
    const inner =
      r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth);
    const warns = [...sec.querySelectorAll('.ad-warn')].map((el) => {
      const ws = getComputedStyle(el);
      const b = el.getBoundingClientRect();
      range.selectNodeContents(el);
      const rects = [...range.getClientRects()].filter((x) => x.width > 1 && x.height > 1);
      const textH = rects.length ? Math.max(...rects.map((x) => x.bottom)) - Math.min(...rects.map((x) => x.top)) : 0;
      return {
        w: b.width,
        h: b.height,
        inner,
        padTop: parseFloat(ws.paddingTop),
        padBottom: parseFloat(ws.paddingBottom),
        textH,
        minH: ws.minHeight,
        text: (el.textContent ?? '').replace(/\s+/g, ' ').trim(),
      };
    });
    return {
      kind: /** @type {HTMLElement} */ (sec).dataset.ad ?? '',
      w: r.width,
      h: r.height,
      warns,
      text: (sec.textContent ?? '').replace(/\s+/g, ' '),
    };
  });
}

/**
 * Вердикт по замеру секции на ширине w
 * @param {ReturnType<typeof probeAd>[number]} s
 * @param {number} w
 */
export function judgeAd(s, w) {
  const errors = [];
  const A = s.w * s.h;
  if (s.kind === 'mortgage')
    for (const p of PHRASES) if (!s.text.includes(p)) errors.push(`[ad-area] mortgage: нет фразы «${p}» (70 §70.4.6)`);
  if (s.kind === 'mortgage' && s.warns.length < 2) errors.push(`[ad-area] mortgage: полос .ad-warn ${s.warns.length} < 2`);
  const max = HEIGHT_MAX[/** @type {360 | 1440} */ (w)];
  if (max && s.h > max) errors.push(`[ad-area] ${s.kind}: секция ${Math.round(s.h)} px > ${max} на ${w}`);
  for (const [i, x] of s.warns.entries()) {
    const at = `${s.kind} .ad-warn ${i + 1} «${x.text.slice(0, 32)}»`;
    const share = (x.w * x.h) / A;
    if (share < SHARE) errors.push(`[ad-area] ${at}: ${(share * 100).toFixed(1)} % площади секции < 5 %`);
    if (x.w < x.inner - 1) errors.push(`[ad-area] ${at}: ширина ${Math.round(x.w)} < ${Math.round(x.inner)} (во всю ширину)`);
    if (Math.max(x.padTop, x.padBottom) > PAD_MAX)
      errors.push(`[ad-area] ${at}: padding-block ${Math.max(x.padTop, x.padBottom)} > ${PAD_MAX}`);
    if (x.h && x.textH / x.h < FILL) errors.push(`[ad-area] ${at}: текст ${Math.round((x.textH / x.h) * 100)} % высоты полосы < 70 %`);
    if (!/^(auto|0px)$/.test(x.minH)) errors.push(`[ad-area] ${at}: min-block-size ${x.minH} (полосу заполняет текст)`);
  }
  return errors;
}

/** Шаблоны с `<Raschet>`/блоком расчёта (70 §70.4.3, §70.4.8) и Г1 — гайд «Семейная ипотека» (D67) */
export const AD_T = ['T07', 'T08', 'T08t', 'T18'];
export const G1 = '/zhurnal/semeynaya-ipoteka-s-1-oktyabrya-2026/';
/** HTML с блоком расчёта §6.5 */
export const hasAdHtml = (/** @type {string} */ html) => /<section\b[^>]*\sdata-ad="(?:mortgage|installment)"/.test(html);

/**
 * Цели правила 5 % по умолчанию: эталоны AD_T, прочие эталоны с section[data-ad] на странице (hasAd) и Г1 (pending —
 * пока не сдан T23a у content)
 * @param {ReturnType<typeof loadTemplates>} entries — с учётом сдачи (delivered)
 * @param {(e: ReturnType<typeof loadTemplates>[number]) => boolean} [hasAd] — страница эталона в сборке несёт [data-ad]
 */
export function adTargets(entries, hasAd = () => false) {
  const list = entries.filter((e) => AD_T.includes(e.t) || (e.url !== G1 && hasAd(e)));
  const g1 = entries.filter((e) => e.t === 'T23a');
  return [...list, { key: 'Г1', url: G1, t: 'T23a', pending: !g1.length || g1.some((e) => e.pending) }];
}

/** Страницы сборки с section[data-ad] */
export function pagesWithAd(/** @type {string} */ dist) {
  return readdirSync(dist, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && e.name.endsWith('.html'))
    .map((e) => join(e.parentPath, e.name))
    .filter((f) => hasAdHtml(readFileSync(f, 'utf8')))
    .map(
      (f) =>
        `/${relative(dist, f)
          .replace(/\\/g, '/')
          .replace(/(^|\/)index\.html$/, '$1')}`,
    );
}

if (import.meta.main) {
  const a = args();
  const json = a.opt('--json');
  const distArg = a.opt('--dist');
  const write = a.flag('--write');
  const T = JSON.parse(readFileSync(TOKENS, 'utf8'));
  const errors = [];
  for (const [k, v] of Object.entries(T.ad.warnFs))
    if (!SIZES.includes(/** @type {number} */ (v))) errors.push(`[ad-area] tokens.json ad.warnFs.${k} = ${v} — не из ${SIZES.join(' · ')}`);
  const server = distArg ? await serveDist(resolve(SITE, distArg)) : null;
  const base = server?.base ?? a.rest.shift();
  if (!base) {
    console.error('usage: node scripts/qa/ad-area.mjs (--dist <dir> | <base>) [T18 /url …] [--write] [--json file]');
    process.exit(2);
  }
  const rest = a.rest;
  const all = a.flag('--all');
  const warnings = [];
  /** @type {import('./cli.mjs').Target[]} */
  let items = [];
  if (rest.length) items = targets(rest);
  else if (all && distArg) items = targets(pagesWithAd(resolve(SITE, distArg)));
  else if (distArg) {
    // эталоны с расчётом: нет страницы — pending пропуск, сданный — ошибка (ревью qa r1 P1-20)
    const fileOf = (/** @type {{ url: string }} */ e) => distFile(resolve(SITE, distArg), e.url);
    const hasAd = (/** @type {{ url: string }} */ e) => existsSync(fileOf(e)) && hasAdHtml(readFileSync(fileOf(e), 'utf8'));
    for (const it of adTargets(delivered(loadTemplates()), hasAd)) {
      const has = existsSync(fileOf(it));
      if (has) items.push(it);
      else if (!it.pending) errors.push(`[ad-area] ${it.key} ${it.url}: сдан, нет в dist`);
    }
  }
  if (!items.length) {
    line('ok', 'ad-area: эталонов с расчётом в сборке нет (pending) — пропуск');
    await server?.stop();
    for (const e of errors) line('fail', e);
    writeReport(json, { errors, warnings, skip: 'нет эталонов с расчётом в сборке' });
    process.exit(errors.length ? 1 : 0);
  }
  const sizes = write ? SIZES : [null];
  /** @type {Record<string, Record<number, boolean>>} — группа → кегль → обе полосы ≥ 5 % везде */
  const fits = { s: {}, m: {}, l: {} };
  const browser = await launch();
  try {
    for (const w of WIDTHS) {
      // --write подставляет кегль инлайн-стилем — CSP страниц (style-src с хешами) его режет (просьба core r2)
      const ctx = await context(browser, w, 900, write ? { bypassCSP: true } : {});
      const g = groupOf(w);
      for (const fs of sizes) {
        for (const it of items)
          for (const st of STATES) {
            const page = await ctx.newPage();
            await page.goto(base + it.url, { waitUntil: 'load' });
            if (fs) await page.addStyleTag({ content: `:root{--ad-warn-fs-${g}:${fs / 16}rem !important}` });
            const tag = `${w} ${it.key} ${st.id}${fs ? ` · ${fs}px` : ''}`;
            if (st.price) {
              const r = await applyState(page, st);
              // предусловие: на странице с полем цены и «Семейной» худшее состояние — два договора (ревью buy r2 P0-1)
              if (r.need && !r.reached && !fs)
                (it.pending ? warnings : errors).push(
                  `[ad-area] ${it.key} ${it.url}: состояние «${st.id}» (цена ${st.price}, «Семейная», минимальный взнос) не достигнуто — нет двух договоров [data-slot="k0"], [data-slot="k1"] · ${w}`,
                );
              if (!r.calc) {
                await page.close();
                continue; // без калькулятора худшее состояние = SSR
              }
            } else await page.waitForTimeout(200);
            const secs = await page.evaluate(probeAd);
            // у эталона с расчётом нет секции — регресс, а не «страниц нет» (сданный — ошибка)
            if (!secs.length && !fs && !st.price)
              (it.pending ? warnings : errors).push(`[ad-area] ${it.key} ${it.url}: нет section[data-ad] · ${w}`);
            for (const s of secs) {
              const e = judgeAd(s, w).map((x) => `${x} · ${tag}`);
              if (fs) fits[g][fs] = (fits[g][fs] ?? true) && !e.some((x) => x.includes('площади секции'));
              else (it.pending ? warnings : errors).push(...e);
            }
            await page.close();
          }
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
    await server?.stop();
  }
  if (write) {
    const pick = Object.fromEntries(Object.entries(fits).map(([g, f]) => [g, SIZES.find((x) => f[x] !== false) ?? SIZES.at(-1)]));
    T.ad.warnFs = pick;
    writeFileSync(TOKENS, `${JSON.stringify(T, null, 2)}\n`);
    execFileSync(process.execPath, [join(SITE, 'scripts/build-tokens.mjs')], { stdio: 'inherit' });
    line('ok', `ad-area --write: ad.warnFs = ${JSON.stringify(pick)} → tokens.json, tokens.css (коммит — просьбой к core)`);
  }
  for (const e of errors) line('fail', e);
  for (const w of warnings) line('warn', `${w} (pending, диагностика)`);
  if (!errors.length) line('ok', `ad-area: страниц ${items.length} × ${WIDTHS.length} ширин × ${STATES.length} состояния — полосы ≥ 5 %`);
  writeReport(json, { errors, warnings });
  process.exit(errors.length ? 1 : 0);
}
