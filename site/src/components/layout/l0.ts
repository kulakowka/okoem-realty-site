// L0 (D46, D83, 60 §60.8.1): единственный скрипт в <head>, ≤ 0,35 КБ br, текст одинаков на всех страницах — один хеш CSP.
// html.js; предохранитель дат — started-/ended-{yyyymmdd} по data-start/data-end <html> («сегодня» — МСК);
// заход с ?фильтрами на T04, T05, T09, T15, T16 — html.q и preload JSON каталога; при PUBLIC_YM_ID — consent-set.
import { QUERY_RE } from '../../lib/query.ts';

/** Разделы выборщика и шахматки (T04, T05, T09, T09k, T15, T16, /taunhausy/) — по префиксу: точные паттерны ROUTES
 *  удвоили бы L0, а лишний `q` вне выборщика ничего не меняет (класс читают только острова выдачи) */
export const P = /^\/(?:zhk\/[a-z0-9-]+\/(?:kvartiry|shahmatka)|kvartiry|taunhausy)\//;

export interface L0Options {
  /** URL /_astro/catalog.<hash>.json (Base: ~/.generated/catalog.json?url, D107); пусто — без preload */
  json?: string;
  /** Версия cookie-документа `cookies@{version}`; только при PUBLIC_YM_ID */
  consentVersion?: string;
}

/** Текст L0. Даты: start — `started-` при d ≤ сегодня, end — `ended-` при d < сегодня («k < 's'» отличает end от start) */
export function l0({ json, consentVersion }: L0Options = {}): string {
  const pre = json
    ? `const l=document.createElement('link');l.rel='preload';l.as='fetch';l.crossOrigin='anonymous';l.href=${JSON.stringify(json)};l.fetchPriority='high';document.head.append(l)`
    : '';
  const consent = consentVersion
    ? `try{const v=JSON.parse(localStorage.getItem('consent.v1'));v&&v.v===${JSON.stringify(consentVersion)}&&Date.now()-Date.parse(v.ts)<31536e6&&c.add('consent-set')}catch(e){}`
    : '';
  return (
    `(()=>{const h=document.documentElement,c=h.classList,t=new Date(Date.now()+108e5).toISOString().slice(0,10);c.add('js');` +
    `for(const[k,p]of[['start','started-'],['end','ended-']])for(const x of(h.dataset[k]||'').split(' '))` +
    `if(x&&(k<'s'?x<t:x<=t))c.add(p+x.replace(/-/g,''));` +
    `if(${QUERY_RE}.test(location.search)&&${P}.test(location.pathname)){c.add('q');${pre}}${consent}})()`
  );
}
