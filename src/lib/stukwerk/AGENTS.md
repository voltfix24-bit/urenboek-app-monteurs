# src/lib/stukwerk

- Week production totals come only from `berekenWeekproductie` in `weekproductie.ts`; the monteur page, the Planning button and the office tab all render its result and never count themselves. Why: the monteur and the office must always see the same numbers.
- The week production screens are read-only: `useWeekproductie.ts` holds no mutations. Why: reporting and approval stay in the existing per-job flows.
- `leesStukwerkNotitie` reads a note with precise, anchored patterns per fragment (count + type, known other tasks, the one duplicate-number remark); anything else with digits, type words or explicit doubt sets `controleren`. Counts are never derived from mofcodes, and the note itself is never rewritten. Why: a loose pattern either blocks checked notes or invents counts.
- A `Bronnotitie:` line is parsed like the main line: doubt in either blocks, and differing counts block. Why: the cleaned first line must not hide doubt that the source still states.
- A block is the same employee, project and exact trimmed note (`zelfdeBlok`, `blokStatus.laatsteId`), as in `stukwerk_doorgeven_v1`; never match on project and day alone. Why: another activity at the same address must not receive the block's link or report.
- Internal remarks go to `plan.intern` (office only); monteur screens render only `items`, `codes` and `overig` ("Overige werkzaamheden", no statement about payment). Mofcode mismatches are a non-blocking office signal (`mofcodeSignalen`). Why: source bookkeeping is not a work instruction, and a missing code must not stop reporting.
