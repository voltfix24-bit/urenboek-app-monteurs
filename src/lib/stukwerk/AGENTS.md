# src/lib/stukwerk

- Week production totals come only from `berekenWeekproductie` in `weekproductie.ts`; the monteur page, the Planning button and the office tab all render its result and never count themselves. Why: the monteur and the office must always see the same numbers.
- The week production screens are read-only: `useWeekproductie.ts` holds no mutations. Why: reporting and approval stay in the existing per-job flows.
