// Коллекции контента (SPEC §3 п. 5, §7.3 А1, D94; схемы — components/content/schema.ts и types/catalog.ts):
//   zhk    — src/content/zhk/{slug}.md: секции T03 и тексты посадочных T05/T05t (frontmatter `landings`);
//   pages  — src/content/pages/**: тексты T15/T16 (`kvartiry/{facet}.md`), мета и лиды T27/T28;
//   faq    — src/content/faq.yaml: 39 ответов /faq/ (#q{n}) и блоков B13.
// Новости T22 и статьи T23a (NewsItem, GuideItem — types/catalog.ts) и документы T28d (LegalEntry) — коллекции
// news, guides, legal появятся вместе с текстами (этапы 2–3 зоны): пустая папка glob-лоадера — предупреждение сборки.
// Тела и строки рендерит components/content/render.ts (токены, ссылки-ключи, типограф), а не Astro.
import { defineCollection } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { FaqEntry, PageEntry, ZhkEntry } from '~/components/content/schema';

const md = (dir: string) => glob({ base: `./src/content/${dir}`, pattern: '**/*.md' });

export const collections = {
  zhk: defineCollection({ loader: md('zhk'), schema: ZhkEntry }),
  pages: defineCollection({ loader: md('pages'), schema: PageEntry }),
  faq: defineCollection({ loader: file('./src/content/faq.yaml'), schema: FaqEntry }),
};
