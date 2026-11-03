// Подписи значений фильтра (20 §20.8.2, 70 §70.14.6): чипы шторки и «Применённые» (клиент берёт подпись из метки).
import type { Feature, FinishId, ViewId } from '~/types/catalog';

export const FEATURE_LABELS: Readonly<Record<Feature, string>> = {
  terrace: 'Терраса',
  garden: 'Сад',
  twoLevel: 'Два уровня',
  penthouse: 'Пентхаус',
  fireplace: 'Камин',
  masterBedroom: 'Мастер-спальня',
  walkInCloset: 'Гардеробная',
  laundry: 'Постирочная',
  twoBaths: '2 санузла и больше',
  guestWc: 'Гостевой санузел',
  study: 'Кабинет',
  cornerGlazing: 'Угловое остекление',
  windowsTwoSides: 'Окна на две стороны',
  highCeiling: 'Высокие потолки',
  kitchenSeparate: 'Отдельная кухня',
  privateEntrance: 'Свой вход',
  storageIncluded: 'Кладовая в цене',
};
/** Шесть признаков сверху (03 §6.1), остальные — под «Все признаки» */
export const TOP_FEATURES: readonly Feature[] = ['terrace', 'garden', 'highCeiling', 'masterBedroom', 'twoBaths', 'walkInCloset'];

export const VIEW_LABELS: Readonly<Record<ViewId | 'far', string>> = {
  water: 'Вода',
  valley: 'Долина',
  forest: 'Лес',
  ravine: 'Овраг',
  park: 'Парк',
  meadow: 'Луг',
  yard: 'Двор',
  street: 'Улица',
  far: 'Вид дальше 5 км',
};

export const FINISH_LABELS: Readonly<Record<FinishId, string>> = {
  none: 'Без отделки',
  prefinish: 'Предчистовая',
  final: 'Чистовая',
  design: 'Дизайнерская',
};
