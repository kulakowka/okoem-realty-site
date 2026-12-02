// Нарушения CSP в e2e (фикстура noConsole, e2e/fixtures.ts): слушатель `securitypolicyviolation` и шум движка.
// Ревью r1 mobile P2-11: в WebKit на страницах с <select> — `style-src-attr` (T01 — 3, T04 — 1). Проверено 02.12.2026:
//   · WebKit Playwright 27.2 — одно нарушение на каждый <select> под `style-src 'self'` и на голой странице
//     `<select><option>` (без стилей и скриптов сайта); у <input type=date|range>, <details>, <meter>, <progress> — нет;
//   · Safari 26.5.2 (macOS 26.5.2): `/`, `/kvartiry/`, `/zhk/tihiy-zaton/shahmatka/` сборки rc-1 и голый <select> — 0 нарушений;
//     контроль `<div style>` и `<style>` — нарушения есть (`style-src-attr`, `style-src-elem`): слушатель рабочий.
// Значит, это стиль теневого дерева UA в сборке WebKit Playwright, а не сайт и не Safari. Шум — только WebKit,
// `style-src-attr`, цель — <select> без собственного атрибута style; `style="…"` на <select> и любые другие нарушения —
// ошибка noConsole.

/**
 * Нарушение — шум движка (теневое дерево UA у <select> в WebKit Playwright), а не сайта
 * @param {{ webkit: boolean, directive: string, tag: string, hasStyle: boolean }} v
 */
export function uaSelectNoise(v) {
  return v.webkit && v.directive === 'style-src-attr' && v.tag === 'select' && !v.hasStyle;
}

/**
 * Init-скрипт страницы: нарушение CSP → console.error `[csp] директива адрес тег` (его ловит noConsole), шум движка — мимо.
 * Без внешних ссылок: функция шума приходит аргументом (скрипт собирает cspInitScript)
 * @param {boolean} webkit
 * @param {typeof uaSelectNoise} noise
 */
export function cspWatch(webkit, noise) {
  addEventListener('securitypolicyviolation', (e) => {
    const t = e.target instanceof Element ? e.target : null;
    const tag = t ? t.localName : '';
    if (noise({ webkit, directive: e.violatedDirective, tag, hasStyle: !!t?.hasAttribute('style') })) return;
    console.error(`[csp] ${e.violatedDirective} ${e.blockedURI} ${tag}`);
  });
}

/**
 * Текст init-скрипта для page.addInitScript({ content }): без eval в странице (CSP сайта без 'unsafe-eval')
 * @param {boolean} webkit
 */
export const cspInitScript = (webkit) => `(${cspWatch})(${JSON.stringify(webkit)}, ${uaSelectNoise});`;
