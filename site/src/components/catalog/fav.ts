// Старт избранного <fav-list> (20 §20.21): fav.v1 или подборка по ссылке ?ids= — вид списка fav-view.ts, иначе «Пусто».
import { sharedIds, t29 } from './shared';
import { fav } from './store';

export const start = (root: HTMLElement) => t29(root, fav, 'fav.v1', !!sharedIds(location.search), () => import('./fav-view'));
