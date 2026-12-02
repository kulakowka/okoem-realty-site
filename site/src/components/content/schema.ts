// Схемы коллекций зоны content (SPEC §3 п. 5, D94, 50 §50.8, §50.13, 70 §70.12.1, §70.14.4). Одни и те же zod-схемы
// читают content.config.ts (сборка) и тесты (файлы с диска) — расхождений между ними нет. Голый Node.
import { z } from 'zod';
import { TIP } from '../../lib/routes.ts';
import { GuideItem, IDENTITY, NewsItem, withLegend } from '../../types/catalog.ts';
import { ZHK_IDS } from '../../types/contracts.ts';

/** Секции тела `src/content/zhk/{slug}.md` (D94 п. 3): маркеры `## concept` … `## service`, порядок свободный */
export const ZHK_SECTIONS = ['concept', 'architecture', 'yard', 'finish', 'service'] as const;
export type ZhkSection = (typeof ZHK_SECTIONS)[number];
/** Ключи `landings` = facet строк T05/T05t в seo/landings.json: TIP + `taunhausy` (T05t) */
export const LANDING_KEYS = [...TIP, 'taunhausy'] as const;
export type LandingKey = (typeof LANDING_KEYS)[number];

const text = () => z.string().trim().min(1);
const noDemoPrefix = (s: string) => !/^Демо-проект/.test(s);

/** Свой вопрос ЖК для FAQPage T03 (≤ 2, D89 п. 5); ответ — Markdown-подмножество без H3 и списков */
export const ZhkFaq = z.object({ q: text().max(110), a: text().max(480) }).strict();
export type ZhkFaq = z.infer<typeof ZhkFaq>;

/** Frontmatter текста ЖК: id ЖК, тексты посадочных T05/T05t по ключу facet (≥ 80 слов — тест), ≤ 2 своих вопроса */
export const ZhkEntry = z
  .object({
    zhk: z.enum(ZHK_IDS),
    landings: z.partialRecord(z.enum(LANDING_KEYS), text()).default({}),
    faq: z.array(ZhkFaq).max(2).default([]),
  })
  .strict();
export type ZhkEntry = z.infer<typeof ZhkEntry>;

/**
 * Страница `src/content/pages/**`: T27 и T28 — мета и лид (50 §50.8: title ≤ 60, h1 ≠ title, description 107–147 без
 * «Демо-проект.»); `kvartiry/{facet}.md` — тексты T15 и T16 (тело), мета у них — от meta() core.
 */
export const PageEntry = z
  .object({
    title: text().max(60).optional(),
    h1: text().optional(),
    h1Rest: text().optional(),
    description: text().min(107).max(147).refine(noDemoPrefix, 'префикс «Демо-проект.» ставит только fitDesc() (D33)').optional(),
    lead: text().max(320).optional(),
    /** /vladelcam/: состав услуг УК по ЖК (тариф — из данных, `ukTariff`) */
    uk: z.record(z.enum(ZHK_IDS), text().max(140)).optional(),
    /**
     * `kvartiry/{facet}.md`: свои вопросы посадочной (≤ 2) — B13 T05/T16 ставит их перед двумя общими (`<Faq facet>`;
     * ревью сайта r1 seo P2-9: один и тот же FAQ на всех выдачах). Без FAQPage (D89 п. 5), токены — компании
     */
    faq: z.array(ZhkFaq).min(1).max(2).optional(),
  })
  .strict()
  .refine((p) => !p.title || !p.h1 || p.title.replace(/ \| Окоём$/, '') !== [p.h1, p.h1Rest].filter(Boolean).join(' '), 'h1 ≠ title');
export type PageEntry = z.infer<typeof PageEntry>;

/** Группы FAQ /faq/ (08b §5): порядок — порядок страницы; `#q{n}` — якорь вопроса (§7.3 Д) */
export const FAQ_GROUPS = [
  { key: 'pokupka', title: 'Покупка', lead: 'Старт продаж, бронь, договор, покупка на расстоянии, на компанию и уступка.' },
  { key: 'dengi', title: 'Деньги', lead: 'Эскроу-счёт, страхование вкладов, что входит в цену и налоговый вычет.' },
  { key: 'oplata', title: 'Способы оплаты', lead: 'Ипотека, рассрочка, материнский капитал и обмен квартиры.' },
  { key: 'kvartira', title: 'Квартира', lead: 'Отделка, перепланировка, обмеры и когда начинать ремонт.' },
  { key: 'dom', title: 'Дом и двор', lead: 'Управляющая компания, безопасность, школы и показ до сдачи.' },
  { key: 'sroki', title: 'Сроки и гарантии', lead: 'Ввод дома, передача ключей, приёмка, гарантия и прописка.' },
  { key: 'parking', title: 'Паркинг и офис', lead: 'Машино-места, кладовые, помещения для бизнеса и офис продаж.' },
  { key: 'nadezhnost', title: 'Надёжность', lead: 'Что будет с деньгами и как проверить застройщика самостоятельно.' },
] as const;
export type FaqGroup = (typeof FAQ_GROUPS)[number]['key'];

/** Ответ /faq/ (`src/content/faq.yaml`, file()-лоадер): `id` = `q{n}`, текст — Markdown-подмножество */
export const FaqEntry = z
  .object({
    id: z.string().regex(/^q[1-9]\d?$/),
    group: z.enum(FAQ_GROUPS.map((g) => g.key) as [FaqGroup, ...FaqGroup[]]),
    q: text().max(110),
    a: text().max(520),
    review: z.literal('legal').optional(),
  })
  .strict();
export type FaqEntry = z.infer<typeof FaqEntry>;

/** Юридический документ T28d (70 §70.12.1): title = H1, редакция и дата — литералами (не легенда) */
export const LegalEntry = z
  .object({
    title: text().max(60),
    description: text().min(107).max(147).refine(noDemoPrefix, 'префикс «Демо-проект.» ставит только fitDesc() (D33)'),
    version: z.number().int().positive(),
    // YAML-дата без кавычек: Astro отдаёт Date, пакет yaml (fs.ts) — строку
    updatedDate: z.preprocess((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
    review: z.literal('legal').optional(),
    order: z.number().int().nonnegative(),
    summary: text().max(240),
  })
  .strict();
export type LegalEntry = z.infer<typeof LegalEntry>;

/**
 * Frontmatter статьи по схеме data (§7.3 А1: NewsItem, GuideItem) **без сдвига легенды**: кеш content layer
 * Astro переживает смену LEGEND_EPOCH (запись с тем же файлом не разбирается заново), поэтому коллекция хранит
 * даты от anchor, а сдвигает их articles.ts при чтении — как published() core читает те же файлы.
 */
const anchored = <S extends z.ZodType>(schema: S) =>
  z.unknown().transform((raw, ctx): z.output<S> => {
    const r = withLegend(IDENTITY, () => schema.safeParse(raw));
    if (r.success) return r.data;
    for (const i of r.error.issues) ctx.addIssue({ code: 'custom', message: i.message, path: i.path });
    return z.NEVER;
  });
export const NewsEntry = anchored(NewsItem);
export const GuideEntry = anchored(GuideItem);
export type NewsEntry = z.output<typeof NewsEntry>;
export type GuideEntry = z.output<typeof GuideEntry>;
/** Рубрика новости (20 §20.17: чипы «Все · Стройка · Продажи · Компания»; `news` — общее, в «Компании») */
export const NEWS_KINDS = { construction: 'Стройка', sales: 'Продажи', company: 'Компания', news: 'Компания' } as const satisfies Record<
  NewsItem['kind'],
  string
>;
