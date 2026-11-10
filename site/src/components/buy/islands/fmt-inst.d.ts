// fmt.ts под отдельным id у острова рассрочки (ревью r1 perf P1): Rollup видит fmt.ts и fmt.ts?inst как два модуля —
// каждый остров (<mortgage-calc>, <installment-calc>) собирается одним файлом, без общего чанка и второго круга сети.
declare module '*/fmt?inst' {
  export * from '~/components/buy/fmt';
}
