// Коллекции контента (SPEC §3 п. 5, §7.3 А1, D94; схемы — components/content/schema.ts и types/catalog.ts):
//   zhk    — src/content/zhk/{slug}.md: секции T03 и тексты посадочных T05/T05t (frontmatter `landings`);
//   pages  — src/content/pages/**: тексты T15/T16 (`kvartiry/{facet}.md`), мета и лиды T27/T28;
//   faq    — src/content/faq.yaml: 41 ответ /faq/ (#q{n}) и блоков B13 (39 по SPEC §5 + q40, q41 SPEC 1.4);
//   news   — src/content/news/{slug}.md: новости T22 (NewsItem), лента T21 и B16;
//   guides — src/content/guides/{slug}.md: статьи журнала T23a (GuideItem);
//   legal  — src/content/legal/{doc}.md: документы T28d (LegalEntry, 70 §70.12.1), id = слаг LEGAL (D26).
// Frontmatter новостей и статей — те же файлы читает published() core; даты в коллекции — от anchor (schema.ts).
// Тела и строки рендерит components/content/render.ts (токены, ссылки-ключи, типограф), документы — legal.ts.
import { defineCollection } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { FaqEntry, GuideEntry, LegalEntry, NewsEntry, PageEntry, ZhkEntry } from '~/components/content/schema';

const md = (dir: string) => glob({ base: `./src/content/${dir}`, pattern: '**/*.md' });

export const collections = {
  zhk: defineCollection({ loader: md('zhk'), schema: ZhkEntry }),
  pages: defineCollection({ loader: md('pages'), schema: PageEntry }),
  faq: defineCollection({ loader: file('./src/content/faq.yaml'), schema: FaqEntry }),
  news: defineCollection({ loader: md('news'), schema: NewsEntry }),
  guides: defineCollection({ loader: md('guides'), schema: GuideEntry }),
  legal: defineCollection({ loader: md('legal'), schema: LegalEntry }),
};
