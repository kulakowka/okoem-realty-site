import { describe, expect, it } from 'vitest';
import { CLS_LOAD_MAX, THROTTLE, judgeLoad } from './cls-load.mjs';
import { clsOf } from './transfer-lib.mjs';

describe('qa/cls-load: CLS загрузки под троттлингом (ревью r1 perf-a11y P1-2)', () => {
  it('✗ > 0,1, △ > 0,01, иначе чисто; узлы сдвига — в строке', () => {
    expect(judgeLoad(0.1147, '412x823 T16', '«; ЖК «Сосновая гря»')).toEqual({
      errors: ['[cls-load] 412x823 T16: CLS загрузки 0,115 > 0,1 (1,6 Мбит/с, RTT 150, CPU × 4; сдвиг: «; ЖК «Сосновая гря»)'],
      warnings: [],
    });
    expect(judgeLoad(0.049, '1440x900 T05')).toEqual({
      errors: [],
      warnings: ['[cls-load] 1440x900 T05: CLS загрузки 0,049 > 0,01 (1,6 Мбит/с, RTT 150, CPU × 4)'],
    });
    expect(judgeLoad(0.01, 'x')).toEqual({ errors: [], warnings: [] });
    expect(judgeLoad(CLS_LOAD_MAX, 'x').errors).toEqual([]);
  });
  it('профиль ревью: 1,6 Мбит/с, RTT 150, CPU × 4', () => {
    expect(THROTTLE).toEqual({ latency: 150, down: 1.6e6, up: 750e3, cpu: 4 });
  });
  it('сдвиги загрузки считаются и с hadRecentInput (эмуляция телефона метит их вводом) — гейт пишет input: false', () => {
    expect(clsOf([{ time: 687, value: 0.1147, input: false }])).toBeCloseTo(0.1147);
  });
});
