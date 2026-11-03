// L2 frame (D46, 60 §60.8.1, ≤ 4,0 КБ br): шапка и подменю, бар, действия ♡ ⇄ ↗, тост, цели, фокус в лентах.
// Грузится на load + idle (timeout 2 с) или первым вводом (L1). Без JS контент виден целиком.
import { initHeader } from './header';
import { initMobilebar } from './mobilebar';
import { initActions } from './actions';
import { initGoals } from './goal';
import { initFocusReturn, initTrackFocus } from './track-focus';
import { initForms } from '../../forms/frame'; // convert: captureAttr, префилл, tel: и [data-msg], submit (80 §80.2.3)

initHeader();
initMobilebar();
initActions();
initGoals();
initTrackFocus();
initFocusReturn();
initForms();
if (document.querySelector('[data-reveal]') && matchMedia('(prefers-reduced-motion: no-preference)').matches)
  void import('../../ui/motion');
// Постоянные слои: состояние до motion-ready — без перехода (40 §40.4 п. 4)
requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add('motion-ready')));
