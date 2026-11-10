// T12 «Локация» (20 §20.14, 50 §50.13: ≥ 200 слов шаблоном из данных, D94 п. 5; D64): адрес, время в пути (МКАД
// утром/вечером + точки POI на машине), транспорт, «Рядом» пешком с источником. Числа — Project/Poi через проекции
// (overview.ts); точного адреса в демо нет — только направление и км.
import { getCatalog } from '~/lib/catalog/load';
import { dateText, NBSP } from '~/lib/format';
import { locationPins } from '~/lib/plan/location';
import { FORMS, plural } from '~/lib/plural';
import type { ZhkView } from '~/types/catalog';
import { byHighway, mapsHref, SEP } from './data';
import { poiRows, roadAsOf, type PoiRow } from './overview';

export interface LocationModel {
  /** «Дмитровское шоссе, 26 км · Мытищинский г. о.» */
  address: string;
  maps: string;
  /** МКАД утром и вечером */
  road: { am: number; pm: number; method: string };
  /** На машине: МКАД не входит — точки POI с driveMin (поликлиника, станция, центр города) */
  drive: PoiRow[];
  /** Пешком: walkMin, по возрастанию */
  walk: PoiRow[];
  transport: PoiRow[];
  /** Офисы продаж на схеме ЖК (пины `office` plans) — HTML-дубль точек схемы (30 §30.14, SPEC §6.2) */
  offices: { name: string; address: string }[];
  /** Абзацы описания по блокам (≥ 200 слов вместе со списками); пустой — блок без абзаца */
  text: { intro: string; road: string; nature: string; daily: string; transport: string; note: string };
}

const lc = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** Метка вида над именем POI: «Вода · Набережная…»; имя само называет вид («Школа», «Детский сад в квартале») — без метки */
export const poiTag = (r: Pick<PoiRow, 'kindLabel' | 'name'>): string | undefined =>
  r.name.toLowerCase().startsWith(r.kindLabel.toLowerCase()) ? undefined : r.kindLabel;
const minutes = (n: number) => plural(n, FORMS.minute).replace(' ', NBSP);

export function locationOf(z: ZhkView): LocationModel {
  const rows = poiRows(z.id);
  const walk = rows.filter((r) => r.walk && r.kind !== 'transport').toSorted((a, b) => a.mins - b.mins);
  const drive = rows.filter((r) => !r.walk && r.kind !== 'transport').toSorted((a, b) => a.mins - b.mins);
  const transport = rows.filter((r) => r.kind === 'transport');
  const nature = walk.filter((r) => r.kind === 'park' || r.kind === 'water');
  const daily = walk.filter((r) => r.kind !== 'park' && r.kind !== 'water');
  const { am, pm } = z.minsToMkad;
  const place = z.seo.place.text;
  const daySpan = drive.length
    ? ` На машине — ${drive.map((r) => `${lc(r.name)} (${r.time.replace(`${NBSP}на${NBSP}машине`, '')})`).join(', ')}.`
    : '';
  const text = {
    intro: `«${z.name}» стоит ${place}: ${z.highway}, ${z.km}${NBSP}км от МКАД. Утром в будни дорога до МКАД занимает около ${minutes(am)}, вечером обратно — около ${minutes(pm)}. Это оценка по Яндекс Картам на ${dateText(roadAsOf(z.id))}, а не гарантия: в праздники и в дождь время другое.`,
    road: `Как считаем: ${z.minsToMkad.method.replace(/\s*\(оценка\)$/, '')}. От квартала до МКАД — ${z.km}${NBSP}км ${byHighway(z.highway)}; дальше время зависит от района Москвы и пробок — его удобнее проверить в Яндекс Картах по своему маршруту.`,
    nature: nature.length
      ? `Природа — в шаге от дома: ${nature.map((r) => `${lc(r.name)} — ${r.time}`).join(', ')}. Что видно из окон и как далеко — в паспорте вида каждой квартиры.`
      : '',
    // «Пешком — детский сад (4 мин)»: «пешком» — один раз, в начале фразы
    daily: daily.length
      ? `Пешком — ${daily.map((r) => `${lc(r.name)} (${r.time.replace(`${NBSP}пешком`, '')})`).join(', ')}.${daySpan}`
      : daySpan.trim(),
    // только данные POI: имя и время; вид транспорта и маршрут до Москвы не додумываем (70 §70.16)
    transport: transport.length
      ? `${transport.map((r) => `${r.name} — ${r.time}`).join('; ')}. Расписание и пересадки удобнее смотреть в Яндекс Картах: ссылка открывает направление, а не точку — в демо-проекте точного адреса нет.`
      : 'Остановки и станции для демо-адреса не указаны: маршрут на общественном транспорте постройте в Яндекс Картах — ссылка открывает направление и километр шоссе.',
    note: `${z.saleState === 'built' ? '' : 'Новые школы и детские сады называем, только если они есть в проектной декларации; '}свободные места в муниципальных школах уточняйте в управлении образования.`.replace(
      /^./,
      (c) => c.toUpperCase(),
    ),
  };
  return {
    address: `${z.highway}, ${z.km}${NBSP}км${SEP}${z.locality}`,
    maps: mapsHref(z),
    road: { am, pm, method: z.minsToMkad.method },
    drive,
    walk,
    transport,
    offices: locationPins(z.id).flatMap((p) => {
      const o = p.kind === 'office' ? getCatalog().company.salesOffices.find((x) => x.id === p.id) : undefined;
      return o ? [{ name: o.name, address: o.address }] : [];
    }),
    text,
  };
}
