// Версии юр. документов для <html data-pd-ver data-ad-ver> и consent.v1 (D59, 70 §70.10.4, §70.11): legalRef() content
// (components/content/legal-ref.ts — frontmatter src/content/legal/{doc}.md). Пока модуля нет в ветке (этап 3 content
// не влит) — первая редакция «{doc}@1»; с вливанием glob подхватит его сам, неизвестный документ — ошибка сборки там.
import type { LegalDoc } from '~/lib/routes';

const mods = import.meta.glob<{ legalRef: (doc: LegalDoc) => string }>('../content/legal-ref.ts', { eager: true });
const ref = Object.values(mods)[0]?.legalRef;

/** `{doc}@{version}` — версия документа, с которой пользователь согласился */
export const legalVer = (doc: LegalDoc): string => ref?.(doc) ?? `${doc}@1`;
