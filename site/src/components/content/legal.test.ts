// Юридические документы T28d и хаб T28 (70 §70.12, 20 §20.20, D26, D59, D81, D84, D87): коллекция legal, ветки
// демо/прода и Метрики, таблицы из данных, токены 70, правила lint-content по видимому тексту, тексты 70 по пунктам,
// версии для форм и баннера, «Агент и застройщики», дата проверки «Доступности».
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getCatalog } from '../../lib/catalog/load.ts';
import { queuesOf } from '../../lib/catalog/indexes.ts';
import { LEGAL, url } from '../../lib/routes.ts';
import { B as BRAND } from '../../lib/seo.ts';
import { ZHK_IDS } from '../../types/contracts.ts';
import { legalEntries, pageEntries } from './fs.ts';
import { htmlText } from './md.ts';
import { buildPageSections } from './texts.ts';
import { companyTokens } from './dict.ts';
import {
  LEGAL_TABLES,
  agentRows,
  branches,
  buildLegalDoc,
  domRfUrl,
  renderLegal,
  revisionText,
  sortLegal,
  verifiedAt,
  type LegalCtx,
} from './legal.ts';
import { legalRef } from './legal-ref.ts';
import { cardCellErrors, norm, violations } from './rules.ts';
import { STORAGE } from './storage-registry.ts';

const CTX: LegalCtx = { demo: true, ym: false, extIcon: '<svg class="icon"></svg>' };
const CTXS: LegalCtx[] = [true, false].flatMap((demo) => [false, true].map((ym) => ({ ...CTX, demo, ym })));
const entries = legalEntries();
// один рендер на набор условий: счётчик меток типографа общий на процесс (просьба core в docs/zones/content.md)
const cache = new Map<string, ReturnType<typeof sortLegal>>();
const docs = (ctx: LegalCtx) => {
  const k = JSON.stringify(ctx);
  let hit = cache.get(k);
  if (!hit) cache.set(k, (hit = sortLegal(entries.map((e) => buildLegalDoc(e, ctx)))));
  return hit;
};
const byDoc = (ctx: LegalCtx) => new Map(docs(ctx).map((d) => [d.doc, d]));
const text = (html: string) => norm(htmlText(html.replace(/<code>[\s\S]*?<\/code>/g, ' ')));

describe('коллекция legal (70 §70.12.1, D26)', () => {
  it('пять документов = LEGAL, по order, редакция 1 от 01.11.2026, review: legal', () => {
    const ds = docs(CTX);
    expect(ds.map((d) => d.doc).sort()).toEqual([...LEGAL].sort());
    expect(ds.map((d) => d.order)).toEqual([1, 2, 3, 4, 5]);
    for (const d of ds) {
      expect(d.version, d.doc).toBe(1);
      expect(d.updatedDate, d.doc).toBe('2026-11-01');
      expect(d.review, d.doc).toBe('legal');
      expect(d.revision, d.doc).toBe('Редакция 1 от 01.11.2026');
    }
  });
  it('title ≤ 60 и с брендом влезает в 60; description 107–147 без «Демо-проект.»; заголовки уникальны', () => {
    const ds = docs(CTX);
    for (const d of ds) {
      expect(`${d.title}${BRAND}`.length, d.doc).toBeLessThanOrEqual(60);
      expect(d.description.length, d.doc).toBeGreaterThanOrEqual(107);
      expect(d.description.length, d.doc).toBeLessThanOrEqual(147);
      expect(d.description, d.doc).not.toMatch(/^Демо-проект/);
      expect(d.summary.length, `${d.doc}: подзаголовок H1 — короткий`).toBeLessThanOrEqual(110);
    }
    expect(new Set(ds.map((d) => d.title)).size).toBe(ds.length);
    expect(byDoc(CTX).get('cookies')?.title).toBe('Файлы cookie и данные в браузере'); // 70 §70.12.5
  });
  it('без файла из LEGAL — ошибка сборки; слаг вне LEGAL — тоже', () => {
    expect(() => sortLegal(docs(CTX).slice(1))).toThrow(/нет src\/content\/legal/);
    const e = entries[0];
    if (!e) throw new Error('нет документов');
    expect(() => buildLegalDoc({ ...e, id: 'oferta' }, CTX)).toThrow(/вне LEGAL/);
  });
  it('версии для форм и баннера: {doc}@{version} из frontmatter (D59, 70 §70.10.4, §70.11)', () => {
    expect(legalRef('soglasie-pd')).toBe('soglasie-pd@1');
    expect(legalRef('soglasie-reklama')).toBe('soglasie-reklama@1');
    expect(legalRef('cookies')).toBe('cookies@1');
    for (const d of docs(CTX)) expect(legalRef(d.doc)).toBe(d.ref);
  });
});

describe('ветки и значения сборки (legal.ts)', () => {
  it(':::if / :::else / :::end — по строкам, абзац вокруг сохраняется', () => {
    const src = 'Раз.\n:::if demo\nДемо.\n:::else\nПрод.\n:::end\nДва.';
    expect(branches(src, { ...CTX, demo: true }, 'т')).toBe('Раз.\nДемо.\nДва.');
    expect(branches(src, { ...CTX, demo: false }, 'т')).toBe('Раз.\nПрод.\nДва.');
    expect(branches(':::if !ym\nНет.\n:::end', CTX, 'т')).toBe('Нет.');
  });
  it('ошибки веток: вложенность, лишний else, нет end, неизвестная директива', () => {
    expect(() => branches(':::if demo\n:::if ym\n:::end', CTX, 'т')).toThrow(/вложенный/);
    expect(() => branches(':::else', CTX, 'т')).toThrow(/без «:::if»/);
    expect(() => branches(':::if demo\n:::else\n:::else\n:::end', CTX, 'т')).toThrow(/без «:::if»/);
    expect(() => branches(':::if demo\nа', CTX, 'т')).toThrow(/нет «:::end»/);
    expect(() => branches(':::when demo', CTX, 'т')).toThrow(/неизвестная/);
  });
  it('таблица из данных и неизвестная таблица; {{значение}}; опечатка в токене — ошибка', () => {
    expect(renderLegal(':::table developers', CTX, 'т').html).toContain('<table role="table"');
    expect(() => renderLegal(':::table nope', CTX, 'т')).toThrow(/нет таблицы/);
    expect(() => renderLegal('Текст {{nope}}.', CTX, 'т')).toThrow(/нет значения/);
    expect(() => renderLegal('Звоните {company.phon}.', CTX, 'т')).toThrow(/нет токена/);
    expect(() => renderLegal('На {asof}.', CTX, 'т')).toThrow(/не токен/);
  });
  it('токены 70 — с форматами (`{asOf:date}`), значения — после типографа: вложенные кавычки целы', () => {
    const r = renderLegal('| А | Б |\n|---|---|\n| Оператор | {company.legal.name} |\n: Т\n\nНа {asOf:date}.', CTX, 'т');
    expect(norm(r.html)).toContain('ООО «ГК „Окоём“»</td>');
    expect(r.html).toMatch(/На\s01\.11\.2026\./);
    const pol = byDoc(CTX).get('politika')?.body.html ?? '';
    for (const id of ZHK_IDS) {
      const name = getCatalog().developers.find((d) => d.id === `sz-${id}`)?.legalName as string;
      expect(text(pol), name).toContain(name);
    }
    expect(pol).not.toMatch(/““|„[^„“»<]*„/);
  });
});

describe('тексты 70 §70.12 по пунктам', () => {
  it('согласие на ПДн (§70.12.2): самостоятельный документ, реклама вне целей, отзыв письмом, редакция с заявкой', () => {
    for (const ctx of CTXS) {
      const t = text(byDoc(ctx).get('soglasie-pd')?.body.html ?? '');
      expect(t).toMatch(/^Настоящее согласие является самостоятельным документом\./);
      expect(t).toContain('Рекламные рассылки в цели этого согласия не входят');
      expect(t).toContain('по телефону, электронной почте или в мессенджере');
      expect(t).toContain('материнскому капиталу, коммерческим помещениям, машино-местам и кладовым');
      expect(t).toContain('рассмотрение заявки агента или брокера и закрепление его клиента');
      expect(t).toContain('для агентов — название агентства и ИНН');
      expect(t).toContain('Редакция согласия сохраняется вместе с заявкой');
      expect(t).not.toMatch(/формой на сайте|e-?mail|телефони|запис\p{L}* звонк|старт\p{L}* продаж|архив/iu);
      expect(t).toContain(getCatalog().company.email.privacy);
      expect(t).toContain(ctx.demo ? 'В рабочем проекте базы данных — в России, трансграничной передачи нет' : 'Базы данных — в России');
    }
  });
  it('согласие на рекламу (§70.12.3): под заголовком — про чекбокс, каналы = подписи формы, «Окоёма»', () => {
    const t = text(byDoc(CTX).get('soglasie-reklama')?.body.html ?? '');
    expect(t).toMatch(
      /^Чекбокс не отмечен заранее\. Без него заявку примут так же; исключения — подписка на новости и сообщение о старте продаж: их без этого согласия мы присылать не можем\./,
    );
    expect(t).toContain('по телефону, в СМС, письмах и мессенджере');
    expect(t).toContain('мероприятиях «Окоёма»');
    expect(t).not.toMatch(/SMS|\{Бренд\}/);
  });
  it('политика (§70.12.4, D87): метки 90 дней только с заявкой, Метрика по согласию без Вебвизора, Telegram, отзыв до 30 дней', () => {
    for (const ctx of CTXS) {
      const t = text(byDoc(ctx).get('politika')?.body.html ?? '');
      expect(t).toContain(
        'Метки рекламной кампании и страница входа хранятся в браузере 90 дней и передаются только вместе с заявкой. Идентификаторы Метрики с заявкой не связываем.',
      );
      expect(t).toMatch(/только после согласия[^.]*Вебвизор выключен/);
      expect(t).toContain('Telegram для сбора данных мы не используем');
      expect(t).toContain('не позднее 30 дней');
      expect(t).toContain('Срок договора и 5 лет после его окончания');
      expect(t).not.toMatch(/запис\p{L}* звонк|телефони/iu);
      // Метрика — обработчик и цель только при PUBLIC_YM_ID: документ описывает фактическую обработку (D84)
      expect(t.includes('Веб-аналитика сайта'), `ym=${ctx.ym}`).toBe(ctx.ym);
      expect(t.includes('заглушки демо'), `demo=${ctx.demo}`).toBe(ctx.demo);
    }
  });
  it('cookie (§70.12.5): «Коротко» без ID и с ID; таблицы — каждый ключ STORAGE ровно раз, attr.v1 — отдельно', () => {
    const off = byDoc(CTX).get('cookies')?.body;
    const on = byDoc({ ...CTX, ym: true }).get('cookies')?.body;
    expect(off?.headings.map((h) => h.text)).toEqual([
      'Коротко',
      'Что это',
      'Необходимые данные',
      'Источник перехода',
      'Аналитика',
      'Как отключить',
      'Изменения',
    ]);
    expect(text(off?.html ?? '')).toContain(
      'Сейчас на сайте нет аналитики и рекламных счётчиков: только данные в браузере, нужные для избранного, сравнения, подбора и форм, и источник перехода',
    );
    expect(text(on?.html ?? '')).toContain('Яндекс Метрика — только после «Принять» в баннере, Вебвизор выключен');
    expect(text(on?.html ?? '')).toContain('«Настройки cookie»');
    expect(text(off?.html ?? '')).not.toContain('«Настройки cookie»');
    for (const s of STORAGE) expect(off?.html.split(`<code>${s.key}</code>`).length, s.key).toBe(2);
    const attr = off?.html.split('id="razdel-4"')[1]?.split('id="razdel-5"')[0] ?? '';
    expect(attr).toContain('<code>attr.v1</code>');
    for (const k of ['_ym_uid', '_ym_d', '_ym_isad']) expect(off?.html).toContain(`<code>${k}</code>`);
  });
  it('доступность (§70.12.6): дата — только из полного verify, NVDA нет; демо — автору демо, прод — почта и телефон', () => {
    const plain = text(byDoc(CTX).get('dostupnost')?.body.html ?? '');
    expect(plain).toContain('Проверка: автоматическая (axe) на всех шаблонах; ручная — с VoiceOver на iOS перед выпуском.');
    const dated = text(renderLegal(entries.find((e) => e.id === 'dostupnost')?.body ?? '', { ...CTX, verified: '2026-11-03' }, 'т').html);
    expect(dated).toContain('на всех шаблонах — 3 ноября 2026 года; ручная');
    expect(plain).not.toMatch(/NVDA|рабочих дней/);
    expect(plain).toContain('напишите автору демо');
    const prod = text(byDoc({ ...CTX, demo: false }).get('dostupnost')?.body.html ?? '');
    expect(prod).toContain(`напишите на ${getCatalog().company.email.sales} или позвоните`);
  });
  it('«автор демо»: есть PUBLIC_DEMO_AUTHOR_URL — внешняя ссылка ↗ в новой вкладке, нет — «О проекте»', () => {
    const src = entries.find((e) => e.id === 'dostupnost')?.body ?? '';
    const ext = renderLegal(src, { ...CTX, author: 'https://example.org/' }, 'т').html;
    expect(ext).toContain('<a href="https://example.org/" rel="noopener" target="_blank">напишите автору демо<svg class="icon"></svg>');
    expect(norm(ext)).toContain('<span class="vh"> (откроется в новой вкладке)</span>');
    expect(renderLegal(src, CTX, 'т').html).toContain(`<a href="${url.company('o-proekte')}">напишите автору демо</a>`);
  });
});

describe('документы: оглавление, ссылки, язык (70 §70.9, 20 §20.20)', () => {
  it('оглавление при ≥ 4 разделах: якоря уникальны и стоят в тексте', () => {
    for (const ctx of CTXS)
      for (const d of docs(ctx)) {
        const ids = d.body.headings.map((h) => h.id);
        expect(new Set(ids).size, d.doc).toBe(ids.length);
        for (const id of ids) expect(d.body.html, `${d.doc} #${id}`).toContain(`<h2 id="${id}">`);
        if (d.doc !== 'dostupnost') expect(ids.length, d.doc).toBeGreaterThanOrEqual(4);
      }
  });
  it('таблицы-карточки: значение поля переносится — неразрывный кусок не шире столбца 8.5rem (320: overflow)', () => {
    for (const ctx of CTXS) for (const d of docs(ctx)) expect(cardCellErrors(d.body.html), d.doc).toEqual([]);
    expect(
      cardCellErrors(
        '<div class="prose__table"><table><td><span class="prose__lbl">Срок</span> в\u00a0браузере,\u00a012\u00a0месяцев</td></table>',
      ),
    ).toHaveLength(1);
  });
  it('ссылки — на документы, почту и телефон компании; почта продаж — только в проде; внешние — только «автор демо»', () => {
    for (const ctx of CTXS)
      for (const d of docs(ctx))
        for (const [, href] of d.body.html.matchAll(/<a href="([^"]+)"/g)) {
          const h = href as string;
          const c = getCatalog().company;
          const ok =
            h.startsWith('/pravovaya-informaciya/') ||
            h === url.company('o-proekte') ||
            h === `mailto:${c.email.privacy}` ||
            h.startsWith('tel:+7');
          const prod = h === `mailto:${c.email.sales}`;
          expect(ok || (!ctx.demo && prod), `${d.doc}: ${h}`).toBe(true);
        }
  });
  it('запрет-лист, кредит вне [data-ad], латиница (кроме ключей в <code>), «!», капс, «Окоём» — во всех ветках', () => {
    for (const ctx of CTXS) for (const d of docs(ctx)) expect(violations(text(d.body.html)), `${d.doc} ${JSON.stringify(ctx)}`).toEqual([]);
  });
  it('исходники: даты — только токены и литерал редакции во frontmatter; ₽ нет', () => {
    for (const e of entries) {
      const body = e.body.replace(/^\s*#.*$/gm, '');
      expect(
        body.match(/\d{1,2}\s(?:январ|феврал|март|апрел|ма[йя]|июн|июл|август|сентябр|октябр|ноябр|декабр)|\d{2}\.\d{2}\.20\d{2}/iu)?.[0],
        e.id,
      ).toBeUndefined();
      expect(body, e.id).not.toMatch(/₽/);
    }
  });
  it('обработчики — из данных: в демо — категории без наименований', () => {
    const rows = LEGAL_TABLES.processors?.((v) => v) ?? [];
    expect(rows[0]).toBe('| Что делает | Где хранит данные |');
    for (const p of getCatalog().company.processors)
      expect(rows.join('\n')).toContain(p.role === 'CRM' ? 'Система учёта клиентов' : p.role);
    expect(rows.join('\n')).not.toContain('(демо: категория)');
  });
});

describe('хаб T28: агент и застройщики (D81, D32, D82)', () => {
  it('по ЖК — СЗ из данных, реквизиты нулями, очереди сайта; ДДУ — декларация на наш.дом.рф, ДКП — разрешение на ввод', () => {
    const rows = agentRows();
    expect(rows.map((r) => r.zhk)).toEqual([...ZHK_IDS]);
    for (const r of rows) {
      expect(r.inn, r.zhk).toMatch(/^0{10}$/);
      expect(r.ogrn, r.zhk).toMatch(/^0{13}$/);
      expect(r.queues.length, r.zhk).toBe(queuesOf(r.zhk).length);
      for (const q of r.queues)
        if (q.contract === 'ДДУ') expect(q.href, `${r.zhk} ${q.label}`).toBe(domRfUrl());
        else expect(q.doc, `${r.zhk} ${q.label}`).toMatch(/^Разрешение на ввод №\s\S+ от \d{2}\.\d{2}\.\d{4}$/);
    }
    expect(rows.find((r) => r.zhk === 'vl')?.queues.map((q) => q.label)).toEqual(['1-я очередь']); // vl-2 — concept, D82
    expect(agentRows(['tz', 'sg']).map((r) => r.zhk)).toEqual(['tz', 'sg']);
  });
  it('мета и тексты хаба: H1 «Правовая информация» без .rest, лид абзацем (D133), title ≠ H1, секции рендерятся', () => {
    const p = pageEntries().find((e) => e.id === 'pravovaya-informaciya');
    expect(p?.data.h1).toBe('Правовая информация');
    expect(p?.data.h1Rest).toBeUndefined(); // полный H1 = H1 meta('T28') core по умолчанию (e2e pages-structure)
    expect(p?.data.lead).toBe('Документы о персональных данных, cookie, доступности и условиях брони.'); // 70 §70.12.1
    expect(p?.data.title).toBe('Правовая информация: политика и согласия | Окоём');
    const s = buildPageSections(p?.body ?? '', ['agent', 'oferta', 'vopros'] as const, companyTokens(), 'т');
    expect(s.vopros.html).toContain(`<a href="mailto:${getCatalog().company.email.privacy}">`);
    expect(s.oferta.text).toMatch(/не публичная оферта/);
    for (const k of ['agent', 'oferta', 'vopros'] as const) expect(violations(s[k].text), k).toEqual([]);
  });
});

describe('verifiedAt(): дата полного зелёного verify по Москве (70 §70.12.6)', () => {
  const site = (report: unknown) => {
    const dir = mkdtempSync(join(tmpdir(), 'okoem-verify-'));
    if (report !== undefined) {
      mkdirSync(join(dir, 'dist-report'));
      writeFileSync(join(dir, 'dist-report', 'verify.json'), JSON.stringify(report));
    }
    return dir;
  };
  it('полный и зелёный — дата; поздний вечер UTC — уже следующий день по Москве', () => {
    expect(verifiedAt(site({ date: '2026-11-03T22:30:00.000Z', ok: true, env: { kind: 'full' } }))).toBe('2026-11-04');
  });
  it('нет файла, красный, зона или quick — без даты', () => {
    expect(verifiedAt(site(undefined))).toBeUndefined();
    expect(verifiedAt(site({ date: '2026-11-03T10:00:00Z', ok: false, env: { kind: 'full' } }))).toBeUndefined();
    expect(verifiedAt(site({ date: '2026-11-03T10:00:00Z', ok: true, env: { kind: 'zone content' } }))).toBeUndefined();
    expect(verifiedAt(site({ date: '2026-11-03T10:00:00Z', ok: true, env: { kind: 'quick' } }))).toBeUndefined();
  });
  it('редакция — дата литералом, не легенда', () => {
    expect(revisionText(2, '2027-03-15')).toBe('Редакция 2 от 15.03.2027');
  });
});
