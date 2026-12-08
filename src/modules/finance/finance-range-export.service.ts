import { BadRequestException, Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { ExpenseCategory, PaymentMethod } from '../../database/enums.js';
import { computeBreakEven } from './break-even.service.js';
import { addCharts, type ChartSpec } from './finance-export.charts.js';
import {
  COLORS,
  expensesSheet,
  investmentsSheet,
  MONEY,
  overviewSheet,
  salarySheet,
  SHEET,
} from './finance-export.sheets.js';
import { FinanceService } from './finance.service.js';
import type {
  BreakEvenSummary,
  FinanceSummary,
  FinanceTotals,
  RoiSummary,
  SalaryLine,
} from './finance.types.js';
import { computeRoi, InvestmentsService } from './investments.service.js';

/** Keeps the range inside the 366-day limit of the finance queries. */
export const MAX_EXPORT_MONTHS = 12;

export interface MonthRange {
  /** `YYYY-MM` */
  month: string;
  /** First day of the month. */
  from: string;
  /** First day of the next month (exclusive). */
  to: string;
}

interface MonthReport extends MonthRange {
  summary: FinanceSummary;
  roi: RoiSummary;
  breakEven: BreakEvenSummary;
}

/** `2026-10` -> `10/2026` */
const formatMonth = (month: string) => month.split('-').reverse().join('/');

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Months since year 0, so months can be counted and stepped as integers. */
const monthNumber = (month: string) => {
  const [year, m] = month.split('-').map(Number);
  return year * 12 + m - 1;
};

const firstDay = (n: number) =>
  `${String(Math.floor(n / 12)).padStart(4, '0')}-${String((n % 12) + 1).padStart(2, '0')}-01`;

/**
 * Calendar months from `fromMonth` to `toMonth`, both included.
 * @throws BadRequestException when reversed or longer than `MAX_EXPORT_MONTHS`.
 */
export function monthsBetween(
  fromMonth: string,
  toMonth: string,
): MonthRange[] {
  const start = monthNumber(fromMonth);
  const count = monthNumber(toMonth) - start + 1;
  if (count < 1) {
    throw new BadRequestException('`fromMonth` must not be after `toMonth`');
  }
  if (count > MAX_EXPORT_MONTHS) {
    throw new BadRequestException(
      `Range is limited to ${MAX_EXPORT_MONTHS} months`,
    );
  }
  return Array.from({ length: count }, (_, i) => {
    const from = firstDay(start + i);
    return { month: from.slice(0, 7), from, to: firstDay(start + i + 1) };
  });
}

/** Adds up `amount` per key, largest first. */
function totalBy<K>(rows: { key: K; amount: number }[]) {
  const totals = new Map<K, number>();
  for (const { key, amount } of rows) {
    totals.set(key, (totals.get(key) ?? 0) + amount);
  }
  return [...totals]
    .map(([key, amount]) => ({ key, amount }))
    .sort((a, b) => b.amount - a.amount);
}

/**
 * One summary for the whole range, added up from the monthly ones so that its
 * figures always equal the sum of the months (salary is rounded per month).
 */
export function mergeSummaries(months: FinanceSummary[]): FinanceSummary {
  const total = (key: keyof FinanceTotals) =>
    months.reduce((s, m) => s + m.totals[key], 0);

  const staff = new Map<string, SalaryLine>();
  for (const line of months.flatMap((m) => m.salary)) {
    const seen = staff.get(line.userId);
    staff.set(
      line.userId,
      seen
        ? {
            ...seen,
            hours: round2(seen.hours + line.hours),
            amount: seen.amount + line.amount,
          }
        : line,
    );
  }
  const salary = [...staff.values()].sort((a, b) =>
    a.name.localeCompare(b.name, 'vi'),
  );

  return {
    from: months[0].from,
    to: months[months.length - 1].to,
    totals: {
      revenue: total('revenue'),
      paidOrders: total('paidOrders'),
      importCost: total('importCost'),
      operatingCost: total('operatingCost'),
      writeOffLoss: total('writeOffLoss'),
      salaryCost: total('salaryCost'),
      totalCost: total('totalCost'),
      profit: total('profit'),
    },
    revenueByMethod: totalBy<PaymentMethod | null>(
      months.flatMap((m) =>
        m.revenueByMethod.map((r) => ({ key: r.method, amount: r.amount })),
      ),
    ).map(({ key, amount }) => ({ method: key, amount })),
    expensesByCategory: totalBy<ExpenseCategory>(
      months.flatMap((m) =>
        m.expensesByCategory.map((c) => ({
          key: c.category,
          amount: c.amount,
        })),
      ),
    ).map(({ key, amount }) => ({ category: key, amount })),
    salary,
    staffWithoutRate: salary.filter((s) => s.hourlyRate === null).length,
    daily: months.flatMap((m) => m.daily),
  };
}

/** Excel report comparing several months, with native charts (admin only). */
@Injectable()
export class FinanceRangeExportService {
  constructor(
    private readonly finance: FinanceService,
    private readonly investments: InvestmentsService,
  ) {}

  /** `fromMonth`/`toMonth` are `YYYY-MM`, both included. */
  async exportXlsx(
    branchId: string,
    fromMonth: string,
    toMonth: string,
  ): Promise<Buffer> {
    const ranges = monthsBetween(fromMonth, toMonth);
    const from = ranges[0].from;
    const to = ranges[ranges.length - 1].to;

    const [expenses, investments] = await Promise.all([
      this.finance.listExpenses(branchId, from, to),
      this.investments.list(branchId),
    ]);

    // One month at a time: a year in parallel would take over the DB pool.
    const months: MonthReport[] = [];
    for (const range of ranges) {
      const summary = await this.finance.summary(
        branchId,
        range.from,
        range.to,
      );
      const roi = computeRoi(range, summary.totals.profit, investments);
      months.push({
        ...range,
        summary,
        roi,
        breakEven: computeBreakEven(range, summary.totals, roi.totalInvested),
      });
    }

    const summary = mergeSummaries(months.map((m) => m.summary));
    const roi = computeRoi({ from, to }, summary.totals.profit, investments);

    const workbook = new ExcelJS.Workbook();
    const charts: ChartSpec[] = [];
    // Sheets must be created in `SHEET` index order for the charts to land.
    overviewSheet(workbook, summary, roi, charts);
    this.monthlySheet(workbook, months, summary.totals, charts);
    salarySheet(workbook, summary, charts);
    expensesSheet(workbook, expenses);
    investmentsSheet(workbook, roi, charts);
    this.breakEvenSheet(workbook, months, charts);

    const plain = Buffer.from(await workbook.xlsx.writeBuffer());
    return addCharts(plain, charts);
  }

  private monthlySheet(
    workbook: ExcelJS.Workbook,
    months: MonthReport[],
    totals: FinanceTotals,
    charts: ChartSpec[],
  ) {
    const { index, name } = SHEET.monthly;
    const sheet = workbook.addWorksheet(name);
    const money = { width: 18, style: { numFmt: MONEY } };
    sheet.columns = [
      { header: 'Tháng', width: 12 },
      { header: 'Doanh thu', ...money },
      { header: 'Nhập hàng', ...money },
      { header: 'Vận hành', ...money },
      { header: 'Lương (ước tính)', ...money },
      { header: 'Tổng chi', ...money },
      { header: 'Lợi nhuận', ...money },
      { header: 'Số đơn đã thanh toán', width: 22, style: { numFmt: '0' } },
      { header: 'Hao hụt / hủy hàng', ...money },
      { header: 'Vốn đầu tư (lũy kế)', width: 20, style: { numFmt: MONEY } },
      { header: 'ROI (%)', width: 14, style: { numFmt: '0.0' } },
    ];
    const cells = (t: FinanceTotals, roi?: RoiSummary) => [
      t.revenue,
      t.importCost,
      t.operatingCost,
      t.salaryCost,
      t.totalCost,
      t.profit,
      t.paidOrders,
      t.writeOffLoss,
      roi?.totalInvested ?? '',
      roi ? (roi.roiPercent ?? 'Chưa có vốn') : '',
    ];
    for (const m of months) {
      sheet.addRow([formatMonth(m.month), ...cells(m.summary.totals, m.roi)]);
    }
    sheet.addRow(['Tổng', ...cells(totals)]);
    sheet.lastRow!.font = { bold: true };
    sheet.getRow(1).font = { bold: true };
    sheet.views = [{ state: 'frozen', xSplit: 1, ySplit: 1 }];

    // Charts sit under the table and leave the total row out.
    const top = months.length + 3;
    const base = {
      sheet: index,
      sheetName: name,
      kind: 'column' as const,
      categories: months.map((m) => formatMonth(m.month)),
      categoryColumn: 'A',
      firstRow: 2,
    };
    const values = (key: keyof FinanceTotals) =>
      months.map((m) => m.summary.totals[key]);
    charts.push({
      ...base,
      title: 'Doanh thu và chi phí theo tháng',
      seriesColumns: ['B', 'F'],
      series: [
        { name: 'Doanh thu', values: values('revenue'), color: COLORS.revenue },
        { name: 'Tổng chi', values: values('totalCost'), color: COLORS.cost },
      ],
      anchor: { col: 0, row: top, cols: 8, rows: 18 },
    });
    charts.push({
      ...base,
      title: 'Lợi nhuận theo tháng',
      seriesColumns: ['G'],
      series: [
        { name: 'Lợi nhuận', values: values('profit'), color: COLORS.neutral },
      ],
      anchor: { col: 0, row: top + 19, cols: 8, rows: 16 },
    });
  }

  /** One row per month: break-even and KPI targets are monthly figures. */
  private breakEvenSheet(
    workbook: ExcelJS.Workbook,
    months: MonthReport[],
    charts: ChartSpec[],
  ) {
    const { index, name } = SHEET.breakEven;
    const sheet = workbook.addWorksheet(name);
    const money = { width: 20, style: { numFmt: MONEY } };
    const count = { width: 20, style: { numFmt: '0' } };
    const ratio = { width: 22, style: { numFmt: '0.00' } };
    sheet.columns = [
      { header: 'Tháng', width: 12 },
      { header: 'Doanh thu thực tế', ...money },
      { header: 'Doanh thu hòa vốn', ...money },
      { header: 'Mục tiêu KPI doanh thu', width: 24, style: { numFmt: MONEY } },
      { header: 'Đạt hòa vốn (%)', width: 18, style: { numFmt: '0.0' } },
      { header: 'Chi phí cố định', ...money },
      { header: 'Tỷ lệ chi phí biến đổi', ...ratio },
      { header: 'Giá trị đơn trung bình', width: 22, style: { numFmt: MONEY } },
      { header: 'Đơn hòa vốn / ngày', ...count },
      { header: 'Mục tiêu đơn / ngày', ...count },
      { header: 'Mục tiêu lợi nhuận', ...money },
      { header: 'Trần chi phí nhập hàng', width: 24, style: { numFmt: MONEY } },
    ];
    const none = 'Chưa tính được';
    for (const { month, breakEven: be } of months) {
      sheet.addRow([
        formatMonth(month),
        be.revenue,
        be.breakEvenRevenue ?? none,
        be.kpi.targetRevenue ?? none,
        be.breakEvenProgressPercent ?? none,
        be.fixedCost,
        be.variableCostRatio ?? none,
        be.avgOrderValue ?? none,
        be.breakEvenOrdersPerDay ?? none,
        be.kpi.targetOrdersPerDay ?? none,
        be.kpi.targetProfit,
        be.kpi.maxImportCost ?? none,
      ]);
    }
    sheet.getRow(1).font = { bold: true };
    sheet.views = [{ state: 'frozen', xSplit: 1, ySplit: 1 }];

    const note = sheet.getCell(`A${months.length + 3}`);
    note.value =
      `Lợi nhuận mục tiêu = vốn đầu tư lũy kế đến cuối tháng / ${months[0].breakEven.kpi.paybackTargetMonths} tháng. ` +
      'Doanh thu mục tiêu = (chi phí cố định + lợi nhuận mục tiêu) / tỷ lệ lãi gộp. ' +
      'Nhập hàng tính theo tiền đã chi, không phải giá vốn.';
    note.font = { italic: true };

    const computable = months.some(
      (m) => m.breakEven.breakEvenRevenue !== null,
    );
    if (!computable) return;
    charts.push({
      sheet: index,
      sheetName: name,
      kind: 'column',
      title: 'Doanh thu: thực tế, hòa vốn, mục tiêu theo tháng',
      categories: months.map((m) => formatMonth(m.month)),
      categoryColumn: 'A',
      firstRow: 2,
      seriesColumns: ['B', 'C', 'D'],
      // A month without a break-even point is drawn as zero.
      series: [
        {
          name: 'Doanh thu thực tế',
          values: months.map((m) => m.breakEven.revenue),
          color: COLORS.revenue,
        },
        {
          name: 'Doanh thu hòa vốn',
          values: months.map((m) => m.breakEven.breakEvenRevenue ?? 0),
          color: COLORS.cost,
        },
        {
          name: 'Mục tiêu KPI doanh thu',
          values: months.map((m) => m.breakEven.kpi.targetRevenue ?? 0),
          color: COLORS.neutral,
        },
      ],
      anchor: { col: 0, row: months.length + 4, cols: 8, rows: 18 },
    });
  }
}
