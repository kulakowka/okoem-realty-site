// Тексты отправки (70 §70.14.6) — только для send.ts: модуль, общий с errors.ts (texts.ts), дал бы двум чанкам острова
// общую зависимость (60 §60.8.1). Строки — после tp() (тест forms.config.test.ts).
export const SEND_MSG = { sending: 'Отправляем…', invalid: 'Проверьте поля формы' } as const;
