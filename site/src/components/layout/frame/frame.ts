// L2 frame (D46, D107, 60 §60.8.1; L2 ≤ 3,4 КБ br, доля core ≤ 2,6): шапка и подменю, бар, ♡ ⇄ ↗ и data-carry, цели,
// фокус в лентах; тост — отдельным чанком по первому сообщению, мега-меню — по первому намерению в шапке ≥ 64em (D146).
// Грузится на load + idle (timeout 2 с) или первым вводом (L1). Без JS контент виден целиком.
import { root, reduce } from './env';
import { initHeader } from './header';
import { initMobilebar } from './mobilebar';
import { initActions } from './actions';
import { initGoals } from './goal';
import { initFocusReturn, initTrackFocus } from './track-focus';
import { initMenuHistory } from './menu-history';
import { initForms } from '../../forms/frame'; // convert: captureAttr, префилл, tel: и [data-msg], submit (80 §80.2.3)

initHeader();
initMobilebar();
initActions();
initGoals();
initTrackFocus();
initFocusReturn();
initMenuHistory();
initForms();
if (document.querySelector('[data-reveal]') && !reduce.matches) void import('../../ui/motion');
// Постоянные слои: состояние до motion-ready — без перехода (40 §40.4 п. 4)
requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('motion-ready')));
