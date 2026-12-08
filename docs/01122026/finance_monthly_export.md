# Finance Excel export for a month range

Date: 01/12/2026

Builds on `docs/22102026/finance_excel_export.md` (single-month export, unchanged in output).

## Done
- `GET /api/finance/export/monthly?fromMonth=YYYY-MM&toMonth=YYYY-MM` (admin only, both months included, at most 12) returns an `.xlsx`.
- Sheets:
  - Tổng quan: totals and charts for the whole range.
  - Theo tháng: one row per month plus a total row (with cumulative capital and ROI per month), revenue vs cost chart, profit chart.
  - Lương: hours and estimated salary per staff over the range.
  - Chi phí vận hành: every expense in the range.
  - Đầu tư & ROI: capital up to the end of the range.
  - Hòa vốn & KPI: one row per month, chart of actual vs break-even vs KPI revenue.
- Code in `src/modules/finance/`: `finance-range-export.service.ts` (new), `finance-export.sheets.ts` (sheet writers moved out of `finance-export.service.ts` so both reports share them), `computeRoi` in `investments.service.ts` (extracted from `InvestmentsService.roi`), `MonthRangeQuery` in `dto/finance.dto.ts`.
- Test: `__test__/finance-range-export.service.spec.ts`.

## Decisions
- A separate month-range query instead of reusing `from`/`to`, so the report always covers whole months.
- 12-month cap: stays inside the 366-day limit of the finance queries, and keeps the main-thread work small (see `docs/tech-debts/finance_export_blocking.md`).
- Each month is read with `FinanceService.summary`, one month after another, so every month matches the `/finance` screen without taking over the DB pool. Range totals are the sum of the months; because salary is rounded per month, they can differ by a few đồng from a single query over the whole range.
- No daily sheet: up to 366 rows would make unreadable charts. Use the single-month export for daily detail.
- No per-month split of salary per staff or of expense categories (not requested).
- An unfinished current month is shown as is, and its per-day targets divide by the full month.
- A month without a break-even point shows "Chưa tính được" and is drawn as zero in the chart.

## Verified
- Finance unit tests, `pnpm build`, oxlint.
- Read-only run of the service against the dev DB for 2026-01..2026-12: workbook built in about 100 ms, XML parses, totals match a full-range summary. Dev data is tiny (one paid order), so salary, expense and investment figures were only covered by unit tests.
- Booted app maps the route and returns 401 without a login. No authenticated HTTP request was made.

## Pending
- Open a real export in Excel (none installed here).
- ibb_sms UI: nothing calls the new endpoint yet.
- Release bump in `ibb_shop_release`.
