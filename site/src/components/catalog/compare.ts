// Старт сравнения <fav-list mode="cmp"> (20 §20.21): cmp.v1 — таблица compare-view.ts, иначе «Пусто».
import { t29 } from './shared';
import { cmp } from './store';

export const start = (root: HTMLElement) => t29(root, cmp, 'cmp.v1', false, () => import('./compare-view'));
