// Коллекции контента (SPEC §3 п. 5, §7.3 А1, D94; схемы — components/content/schema.ts и types/catalog.ts):
//   zhk    — src/content/zhk/{slug}.md: секции T03 и тексты посадочных T05/T05t (frontmatter `landings`);
//   pages  — src/content/pages/**: тексты T15/T16 (`kvartiry/{facet}.md`), мета и лиды T27/T28;
//   faq    — src/content/faq.yaml: 39 ответов /faq/ (#q{n}) и блоков B13;
//   news   — src/content/news/{slug}.md: новости T22 (NewsItem), лента T21 и B16;
//   guides — src/content/guides/{slug}.md: статьи журнала T23a (GuideItem).
// Frontmatter новостей и статей — те же файлы читает published() core; даты в коллекции — от anchor (schema.ts).
// Документы T28d (LegalEntry) — коллекция legal появится вместе с текстами (этап 3 зоны): пустая папка glob-лоадера
// — предупреждение сборки. Тела и строки рендерит components/content/render.ts (токены, ссылки-ключи, типограф).
import { defineCollection } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { FaqEntry, GuideEntry, NewsEntry, PageEntry, ZhkEntry } from '~/components/content/schema';

const md = (dir: string) => glob({ base: `./src/content/${dir}`, pattern: '**/*.md' });

export const collections = {
  zhk: defineCollection({ loader: md('zhk'), schema: ZhkEntry }),
  pages: defineCollection({ loader: md('pages'), schema: PageEntry }),
  faq: defineCollection({ loader: file('./src/content/faq.yaml'), schema: FaqEntry }),
  news: defineCollection({ loader: md('news'), schema: NewsEntry }),
  guides: defineCollection({ loader: md('guides'), schema: GuideEntry }),
};
