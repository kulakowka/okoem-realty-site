// Язык черновика планировки (D75): дерево разрезов «полосы × ячейки», проёмы и мебель — относительно помещений.
// Мастер `kLayout` (scaffold.ts) строит такой спек из метаданных LAYOUTS, `src/data/plans/overrides/{id}.json`
// уточняет его, `build.ts` компилирует в PlanFile (10 §10.7). Размеры — мм, внутренние (без стен).
import type { RoomType } from '../../types/catalog.ts';
import type { Side } from './geometry.ts';
import type { Rot } from './symbols.ts';

/** Помещение-лист; `void` — проём лестницы верхнего уровня (не помещение, площади нет) */
export interface Leaf {
  id: string;
  type: RoomType | 'void';
  name?: string;
  /** размер вдоль оси разреза родителя; нет — делит остаток поровну с другими без размера */
  size?: number;
  /** целевая площадь, м² — ориентир подбора размеров (мастер берёт из программы помещений) */
  target?: number;
}
export interface Split {
  id?: string;
  /** rows — полосы сверху вниз (фасад T — первая), cols — ячейки слева направо */
  dir: 'rows' | 'cols';
  size?: number;
  /** толщина перегородок между детьми, по умолчанию 100 */
  gap?: number;
  items: Node[];
}
export type Node = Leaf | Split;
export const isLeaf = (n: Node): n is Leaf => !('dir' in n);

export interface EntrySpec {
  room: string;
  side: Side;
  /** доля вдоль стены (0 — начало по оси, 1 — конец), по умолчанию 0,5 */
  pos?: number;
  w?: number;
}
export interface OutdoorSpec {
  /** индекс в Layout.outdoor (площадь и k — оттуда) */
  of?: number;
  side: Side;
  /** помещение, вдоль фасада которого стоит лоджия или терраса; нет — весь фасад */
  host?: string;
  /** отступ от краёв помещения или контура, мм (лоджия — 100) */
  inset?: number;
  /** ширина вдоль фасада; нет — по host с отступами, подбирается так, чтобы глубина была кратна 50 */
  w?: number;
  /** сдвиг начала вдоль фасада от края host, мм */
  offset?: number;
}
export interface DoorSpec {
  room: string;
  from: string;
  type?: 'door' | 'doorway' | 'slide';
  w?: number;
  pos?: number;
  hinge?: 'start' | 'end';
  /** куда открывается; по умолчанию — в room */
  into?: string;
}
export interface WindowSpec {
  room: string;
  side: Side;
  type?: 'window' | 'panoramic' | 'balconyDoor';
  /** 0 — окна на этой стене нет */
  w?: number;
  pos?: number;
  /** поле от краёв стены помещения, мм (угловое остекление — 0) */
  margin?: number;
}
export interface FurnSpec {
  sym: string;
  room: string;
  /** стена, к которой предмет стоит спиной; null — свободно (центр помещения + dx, dy) */
  wall?: Side | null;
  /** доля вдоль стены по свободному пролёту: 0 — начало оси, 1 — конец */
  pos?: number;
  /** отступ центра от начала стены (минимальной координаты), мм — вместо pos */
  at?: number;
  /** отступ от стены, мм */
  gap?: number;
  dx?: number;
  dy?: number;
  r?: Rot;
}
export interface LevelSpec {
  tree: Split;
  entry?: EntrySpec;
  outdoor?: OutdoorSpec[];
  doors?: DoorSpec[];
  /** помещения без двери (вход через проём, заданный вручную, или открытая планировка) */
  open?: string[];
  windows?: WindowSpec[];
  /** нет — расстановка по правилам типа помещения */
  furniture?: FurnSpec[];
  /** габаритные размеры: false — без них */
  dims?: boolean;
}
export interface TuneKey {
  key: string;
  min?: number;
  max?: number;
}
export interface PlanSpec {
  layoutId: string;
  /** габарит контура по внешней грани стен, мм */
  outline: { w: number; d: number };
  levels: LevelSpec[];
  /** параметры подбора площадей: 'W', 'D' или id узла дерева */
  tune?: (string | TuneKey)[];
  /** допустимая глубина контура, мм */
  depth?: [number, number];
}

/** Оверрайд агента: частичный спек поверх мастера (уровни — по индексу) */
export interface PlanOverride {
  outline?: Partial<PlanSpec['outline']>;
  levels?: Partial<LevelSpec>[];
  tune?: PlanSpec['tune'];
  depth?: PlanSpec['depth'];
  /** false — не подбирать площади, взять размеры как есть */
  solve?: boolean;
}

export const WALL = 250;
export const PART = 100;
export const SNAP = 50;
