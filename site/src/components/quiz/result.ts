// Подбор и результат квиза (80 §80.10.3–80.10.4, 70 §70.14.6) — вторая ступень острова: чанк грузится вместе с
// catalog.<hash>.json на шаге бюджета (4-й) или при показе результата, не при определении <quiz-flow> (ревью r1 perf
// P0-1: открытие квиза — только остров). Только модули, которых нет в самом острове (match, lots, слоты карточки):
// тексты шагов и хранилище остров передаёт аргументами — у чанка нет общих с островом зависимостей (обёртку
// __vitePreload с __vite__mapDeps плагин core пока не снимает). Ссылки на лот — шаблоны SSR (card.ts), без routes.
import { TOL, catalogQuery, inCatalog, match, quizProgram, quizTokens, wantHits, type MatchResult, type ZhkInfo } from '~/lib/match';
import { cardSlots, type CardSlots, type LotHrefs } from './card';
import { pluralForm } from '~/lib/plural';
import type { QuizAnswers, QuizState } from '~/lib/storage';
import type { ClientCatalog } from '~/types/catalog';
import { quizLots, type QuizLot } from './lots';

export interface Data {
  c: ClientCatalog;
  lots: QuizLot[];
}
export interface RenderIn {
  d: Data;
  a: QuizAnswers;
  under7?: boolean;
  /** ЖК → [premium, parking, school] (SSR) */
  zhk: Record<string, [number, number, number]>;
  vip: number;
  /** ЖК контекста (QuizCard) */
  context?: string;
  /** Подписи ответов (summary()) */
  answers: string[];
  /** Адрес каталога, шаблоны ссылок на лот и старт продаж ВЛ (SSR) */
  cat: string;
  hrefs: LotHrefs;
  vlStart?: string;
  now?: number;
}
export interface RenderOut {
  root: HTMLElement;
  /** Кнопки заявки — в низ диалога */
  acts: HTMLElement;
  r: MatchResult<QuizLot>;
  /** Избранное: снимок для проданных */
  fav: { id: string; p: number; l: string; fp: string }[];
  /** quizProgram(): без under7 (после перезагрузки) — null, остров держит сохранённую */
  prog: QuizState['prog'] | undefined;
}

/** Тексты результата (70 §70.14.6) */
const RT = {
  found: 'Подобрали {n} из {N}',
  foundAll: 'Подобрали {n}',
  none: 'Подходящих квартир сейчас нет',
  mortgage: 'Платёж по выбранной программе посчитаем на странице квартиры',
  invest: 'На странице квартиры — характеристики и документы',
  more: 'Ещё {n} в каталоге',
  open: 'Открыть каталог',
} as const;
/** Чипы ослабления — допуск при ослаблении от ответа (TOL match.ts): «+21 %», а не «+10 %» (ревью сайта r1 business 5) */
const RELAX = {
  budget: `Бюджет +${Math.round((TOL.budget[1] - 1) * 100)} %`,
  ready: `Срок сдачи +${TOL.ready[1]} квартала`,
  bed: `Спальни ±${TOL.bed[1]}`,
  want: 'Без «Что важно»',
} as const;
/** Бейджи совпадений «Что важно» (≤ 3 на карточке) */
const HIT: Readonly<Record<string, string>> = {
  water: 'Вид на воду',
  forest: 'Вид на лес',
  terrace: 'Терраса',
  garden: 'Сад',
  high: 'Высокий этаж',
  master: 'Мастер‑спальня',
  finish: 'С отделкой',
  parking: 'Машино‑место',
  school: 'Школа рядом',
};

const TIMEOUT_MS = 8000;

/** catalog.<hash>.json за ≤ 8 с (D91 п. 3) */
export async function load(src: string): Promise<Data> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(src, { signal: ac.signal });
    if (!r.ok) throw new Error(`catalog.json: ${r.status}`);
    const c = (await r.json()) as ClientCatalog;
    return { c, lots: quizLots(c) };
  } finally {
    clearTimeout(t);
  }
}

/** Чип «Перезвоните мне» пустого результата: ответы строкой, не длиннее label заявки (D59: ≤ 80; ревью r1 spec P1-2) */
export function callLabel(answers: readonly string[]): string {
  const s = `Подбор: ${answers.join(', ')}`;
  return s.length > 80 ? `${s.slice(0, 79).trimEnd()}…` : s;
}
const sub = (s: string, o: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(o[k] ?? ''));
const plural = (n: number, f: readonly [string, string, string]) => `${n} ${pluralForm(n, f)}`;
function el(tag: string, cls: string, text: string): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
}

/** Подбор + разметка: клон tpl-quiz-result, карточки — слоты lotSlots() строки JSON (одна функция с catalog) */
export function render(o: RenderIn): RenderOut {
  const zhk: Record<string, ZhkInfo> = {};
  for (const [id, [premium, parking, school]] of Object.entries(o.zhk))
    zhk[id] = { premium: !!premium, parking: !!parking, school: !!school };
  const a = o.a;
  const r = match({ answers: a, lots: o.d.lots, zhk, context: o.context, vipFrom: o.vip });
  const tpl = document.getElementById('tpl-quiz-result') as HTMLTemplateElement;
  const root = tpl.content.firstElementChild!.cloneNode(true) as HTMLElement;
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const n = r.lots.length;
  // N «Подобрали n из N» — выборка ссылки [Ещё N − n в каталоге]: query — ответы, расширенные до показанных лотов,
  // «Найдено» каталога = N (+ показанные вне query — таунхаус при «Пока не знаю», лот другого ЖК при контексте). У
  // «Пентхаус, дом на крыше или таунхаус» признака в query нет — N пула match(), ссылка без числа (ревью сайта r1
  // functional 9: было «6 из 13» → «Ещё 4» → «Найдено 6»)
  const q = catalogQuery(a, o.d.lots, r.lots, o.context);
  const N = a.bed === 'premium' ? r.count : inCatalog(o.d.lots, q) + n - inCatalog(r.lots, q);
  $('.quiz-res__h').textContent = n
    ? sub(n < N ? RT.found : RT.foundAll, { n: plural(n, ['квартиру', 'квартиры', 'квартир']), N })
    : RT.none;
  $('.quiz-res__ans span').textContent = o.answers.join(' · ');
  if (r.relaxed.length) {
    $('.quiz-res__relax').hidden = false;
    $('.quiz-res__chips').append(...r.relaxed.map((x) => el('span', 'badge badge--outline', RELAX[x])));
  }
  const note = a.pay === 'mortgage' || a.pay === 'family' ? RT.mortgage : a.who === 'invest' ? RT.invest : '';
  if (note && n) Object.assign($('.quiz-res__note'), { hidden: false, textContent: note });

  const list = $('.quiz-res__list');
  const proto = list.firstElementChild!;
  proto.remove();
  const fav: RenderOut['fav'] = [];
  for (const l of r.lots) {
    const { lot: sl, ...s } = cardSlots(o.d.c, l.i, o.hrefs);
    fav.push({ id: l.id, p: l.price, l: `Кв. ${sl.number}, корп. ${sl.korpus} · ${sl.zhk.name}`, fp: l.plan });
    const li = proto.cloneNode(true) as HTMLElement;
    li.classList.add(`zhk--${l.zhk}`);
    li.querySelectorAll<HTMLElement>('[data-slot]').forEach((x) => {
      const v = s[x.dataset.slot as keyof CardSlots] ?? '';
      if (x.dataset.slot === 'plan')
        x.replaceWith(Object.assign(new Image(112, 98), { className: x.className, alt: '', loading: 'lazy', decoding: 'async', src: v }));
      else if (x instanceof HTMLAnchorElement) x.href = v;
      else if (v)
        // неразрывно: «(евро-3) ·», «1‑комн. (евро‑2)», «2 уровня» (ревью r3 design P2-12). Слоты = lotSlots() catalog,
        // склейка — только в тексте карточки квиза
        x.textContent = v
          .replace(' ·', ' ·')
          .replace('. (', '. (')
          .replace(/(\d) (?=уровн)/, '$1 ');
      else x.remove();
    });
    const hits = wantHits(l, a.want ?? [], zhk[l.zhk]).slice(0, 3);
    const hp = li.querySelector('.quiz-card__hits')!;
    if (hits.length) hp.replaceChildren(...hits.map((h) => el('span', 'badge', HIT[h] ?? h)));
    else hp.remove();
    list.append(li);
  }
  if (!n) list.remove();
  // Dz — только ЖК результата (id очереди начинается с id ЖК)
  const zks = new Set(r.lots.map((l) => l.zhk));
  root.querySelectorAll<HTMLElement>('.quiz-res__dz [data-disclaimer="zhk"]').forEach((p) => {
    if (!zks.has((p.dataset.queues ?? '').slice(0, 2))) p.remove();
  });

  // действия: VIP — приватный показ первым, иначе — подборка; пусто — «Перезвоните мне»
  const ctx = {
    quizLots: r.lots.map((l) => l.id),
    vip: r.vip,
    label: `${plural(n, ['квартира', 'квартиры', 'квартир'])} из подборки`,
    ...(o.context ? { zhk: o.context } : {}),
  };
  $('.quiz-res__send').dataset.ctx = JSON.stringify({ ...ctx, quiz: quizTokens(a) });
  for (const s of ['.quiz-res__vip', '.quiz-res__show']) $(s).dataset.ctx = JSON.stringify(ctx);
  $('.quiz-res__call').dataset.ctx = JSON.stringify({ label: callLabel(o.answers) });
  const drop = (s: string) => $(s).remove();
  if (!n) {
    // пусто (ревью r1 design P2-9): без плашки ослабления и Dz цены; [Перезвоните мне] — Primary, [Изменить ответы] —
    // Secondary рядом с ней (из строки ответов)
    [
      '.quiz-res__vip',
      '.quiz-res__send',
      '.quiz-res__show',
      '.quiz-res__fav',
      '.quiz-res__share',
      '.quiz-res__relax',
      '.quiz-res__dz',
    ].forEach(drop);
    $('.quiz-res__acts').append(Object.assign($('.quiz-res__edit'), { className: 'btn btn--secondary quiz-res__edit' }));
  } else {
    drop('.quiz-res__call');
    if (r.vip) {
      drop('.quiz-res__show');
      $('.quiz-res__send').classList.replace('btn--primary', 'btn--secondary');
    } else drop('.quiz-res__vip');
  }
  // [Ещё N − n в каталоге]: href без query ([param-href], 80 §80.10.4) — query остров добавит по клику. У «Пентхаус, дом
  // на крыше или таунхаус» — «Открыть каталог» без N; при 0 лотов ссылки нет — только [Перезвоните мне] (ревью r3 spec
  // P2-5)
  const cat = $<HTMLAnchorElement>('.quiz-res__cat');
  cat.href = o.cat;
  const more = n && a.bed !== 'premium' ? N - n : 0;
  const query = new URLSearchParams(q).toString().replace(/%2C/g, ',');
  if (!n) cat.remove();
  else if (more > 0) {
    cat.textContent = sub(RT.more, { n: more });
    if (query) cat.dataset.json = JSON.stringify(query);
  } else cat.textContent = RT.open;
  if (r.vip) root.classList.add('quiz-res--vip');
  const vl = root.querySelector('.quiz-res__vl');
  const before = o.vlStart && (o.now ?? Date.now()) < Date.parse(`${o.vlStart}T00:00:00+03:00`);
  if (vl && !(r.vip && before)) vl.remove();
  const acts = $('.quiz-res__acts');
  acts.remove();
  const prog = a.pay === 'family' && o.under7 === undefined ? undefined : quizProgram(a, o.under7);
  return { root, acts, r, fav, prog };
}
