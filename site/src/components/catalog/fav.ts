// Старт избранного <fav-list> без отметок и без ?ids= (их оболочка уже проверила, иначе — сразу fav-view.ts, 20 §20.21):
// «Пусто» или «нет хранилища»; отметки из другой вкладки — вид списка.
import { t29 } from './shared';
import { fav } from './store';

export const start = (root: HTMLElement) => t29(root, fav, 'fav.v1', false, () => import('./fav-view'));
