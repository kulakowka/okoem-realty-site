// Общее для модулей L2 (один экземпляр в чанке frame): корень документа и «меньше движения» (40 §40.12)
export const root = document.documentElement;
export const reduce = matchMedia('(prefers-reduced-motion: reduce)');
