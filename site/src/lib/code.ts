// Код заявки (80 §80.6.2, D86 п. 4; порт code.ts «Сажени»): 6 символов без похожих (0/O, 1/I/L) — «K4F2Q7».
// Связывает заявку, сообщение в мессенджере и звонок; ПДн в нём нет. Случайность — crypto.getRandomValues.
export const CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_RE = /^[A-HJKMNP-Z2-9]{6}$/;

/** Новый код; `fill` — источник байтов (тест), по умолчанию crypto */
export function leadCode(fill: (a: Uint8Array<ArrayBuffer>) => Uint8Array = (a) => crypto.getRandomValues(a)): string {
  let s = '';
  // 31 символ: байты ≥ 248 отбрасываем, чтобы распределение было ровным
  while (s.length < 6) for (const b of fill(new Uint8Array(8))) if (b < 248 && s.length < 6) s += CODE_ABC[b % 31];
  return s;
}
