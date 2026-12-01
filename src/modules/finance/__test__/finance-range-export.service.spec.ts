import { BadRequestException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import {
  ExpenseCategory,
  InvestmentCategory,
  PaymentMethod,
} from '../../../database/enums.js';
import {
  FinanceRangeExportService,
  mergeSummaries,
  monthsBetween,
} from '../finance-range-export.service.js';
import type { FinanceService } from '../finance.service.js';
import type { FinanceSummary, InvestmentView } from '../finance.types.js';
import type { InvestmentsService } from '../investments.service.js';

function summary(
  from: string,
  to: string,
  revenue: number,
  salary: FinanceSummary['salary'] = [],
): FinanceSummary {
  const salaryCost = salary.reduce((s, l) => s + l.amount, 0);
  return {
    from,
    to,
    totals: {
      revenue,
      paidOrders: revenue ? 2 : 0,
      importCost: revenue / 4,
      operatingCost: 0,
      writeOffLoss: 0,
      salaryCost,
      totalCost: revenue / 4 + salaryCost,
      profit: revenue - revenue / 4 - salaryCost,
    },
    revenueByMethod: revenue
      ? [{ method: PaymentMethod.CASH, amount: revenue }]
      : [],
    expensesByCategory: revenue
      ? [{ category: ExpenseCategory.RENT, amount: 1_000 }]
      : [],
    salary,
    staffWithoutRate: salary.filter((s) => s.hourlyRate === null).length,
    daily: [],
  };
}

const an = (hours: number, amount: number) => ({
  userId: 'u1',
  name: 'An',
  hours,
  hourlyRate: 5_000,
  amount,
});

const investment: InvestmentView = {
  id: 'i1',
  name: 'Máy pha cà phê',
  category: InvestmentCategory.EQUIPMENT,
  amount: 1_000_000,
  investedOn: '2026-12-15',
  note: null,
  createdByName: null,
  createdAt: new Date(),
};

function service(revenues: Record<string, number>) {
  const finance = {
    summary: vi.fn((_branch: string, from: string, to: string) =>
      Promise.resolve(
        summary(
          from,
          to,
          revenues[from] ?? 0,
          revenues[from] ? [an(8, 40_000)] : [],
        ),
      ),
    ),
    listExpenses: vi.fn().mockResolvedValue([]),
  };
  const investments = { list: vi.fn().mockResolvedValue([investment]) };
  return {
    finance,
    exporter: new FinanceRangeExportService(
      finance as unknown as FinanceService,
      investments as unknown as InvestmentsService,
    ),
  };
}

describe('monthsBetween', () => {
  it('lists each month across a year boundary with exclusive ends', () => {
    expect(monthsBetween('2026-11', '2027-01')).toEqual([
      { month: '2026-11', from: '2026-11-01', to: '2026-12-01' },
      { month: '2026-12', from: '2026-12-01', to: '2027-01-01' },
      { month: '2027-01', from: '2027-01-01', to: '2027-02-01' },
    ]);
    expect(monthsBetween('2026-10', '2026-10')).toHaveLength(1);
  });

  it('rejects a reversed range and more than 12 months', () => {
    expect(() => monthsBetween('2026-10', '2026-09')).toThrow(
      BadRequestException,
    );
    expect(monthsBetween('2026-01', '2026-12')).toHaveLength(12);
    expect(() => monthsBetween('2026-01', '2027-01')).toThrow(
      BadRequestException,
    );
  });
});

describe('mergeSummaries', () => {
  it('adds up totals, groups and salary per staff', () => {
    const merged = mergeSummaries([
      summary('2026-10-01', '2026-11-01', 100_000, [an(8.1, 40_500)]),
      summary('2026-11-01', '2026-12-01', 200_000, [an(0.2, 1_000)]),
    ]);

    expect([merged.from, merged.to]).toEqual(['2026-10-01', '2026-12-01']);
    expect(merged.totals.revenue).toBe(300_000);
    expect(merged.totals.paidOrders).toBe(4);
    expect(merged.totals.profit).toBe(300_000 - 75_000 - 41_500);
    expect(merged.revenueByMethod).toEqual([
      { method: PaymentMethod.CASH, amount: 300_000 },
    ]);
    expect(merged.expensesByCategory).toEqual([
      { category: ExpenseCategory.RENT, amount: 2_000 },
    ]);
    expect(merged.salary).toEqual([an(8.3, 41_500)]);
  });
});

describe('FinanceRangeExportService', () => {
  const revenues = { '2026-11-01': 400_000, '2026-12-01': 800_000 };

  it('queries each month and writes one row per month plus the total', async () => {
    const { exporter, finance } = service(revenues);
    const buffer = await exporter.exportXlsx('b1', '2026-11', '2027-01');

    expect(finance.summary.mock.calls.map((c) => c.slice(1))).toEqual([
      ['2026-11-01', '2026-12-01'],
      ['2026-12-01', '2027-01-01'],
      ['2027-01-01', '2027-02-01'],
    ]);
    expect(finance.listExpenses).toHaveBeenCalledWith(
      'b1',
      '2026-11-01',
      '2027-02-01',
    );

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as never);
    expect(wb.worksheets.map((s) => s.name)).toEqual([
      'Tổng quan',
      'Theo tháng',
      'Lương',
      'Chi phí vận hành',
      'Đầu tư & ROI',
      'Hòa vốn & KPI',
    ]);
    const overview = wb.getWorksheet('Tổng quan')!;
    expect(overview.getCell('A2').value).toBe('Từ 01/11/2026 đến 31/01/2027');
    expect(overview.getCell('B5').value).toBe(1_200_000);

    const monthly = wb.getWorksheet('Theo tháng')!;
    expect(monthly.getCell('A2').value).toBe('11/2026');
    expect(monthly.getCell('B3').value).toBe(800_000);
    expect(monthly.getCell('A5').value).toBe('Tổng');
    expect(monthly.getCell('B5').value).toBe(1_200_000);
    // Capital invested in December does not count for November.
    expect(monthly.getCell('J2').value).toBe(0);
    expect(monthly.getCell('K2').value).toBe('Chưa có vốn');
    expect(monthly.getCell('J3').value).toBe(1_000_000);
    expect(monthly.getCell('K3').value).toBe(56);

    const breakEven = wb.getWorksheet('Hòa vốn & KPI')!;
    expect(breakEven.getCell('A4').value).toBe('01/2027');
    expect(breakEven.getCell('C4').value).toBe('Chưa tính được');
  });

  it('points the monthly charts at the month rows, not the total', async () => {
    const buffer = await service(revenues).exporter.exportXlsx(
      'b1',
      '2026-11',
      '2027-01',
    );
    const zip = await JSZip.loadAsync(buffer);
    const charts = await Promise.all(
      Object.keys(zip.files)
        .filter((f) => /^xl\/charts\/chart\d+\.xml$/.test(f))
        .map((f) => zip.file(f)!.async('string')),
    );

    // overview: 3; monthly: 2; salary: 1; investments: 1; break-even: 1.
    expect(charts).toHaveLength(8);
    const monthly = charts.filter((c) => c.includes("'Theo tháng'!"));
    expect(monthly).toHaveLength(2);
    expect(monthly[0]).toContain("'Theo tháng'!$B$2:$B$4");
    for (const sheet of [1, 2, 3, 5, 6]) {
      const xml = await zip
        .file(`xl/worksheets/sheet${sheet}.xml`)!
        .async('string');
      expect(xml).toContain('<drawing r:id="rIdFinanceDrawing"/>');
    }
  });

  it('still exports a range without any data', async () => {
    const buffer = await service({}).exporter.exportXlsx(
      'b1',
      '2026-01',
      '2026-12',
    );
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as never);
    expect(wb.getWorksheet('Theo tháng')!.rowCount).toBeGreaterThanOrEqual(14);
  });

  it('rejects a bad range before touching the database', async () => {
    const { exporter, finance } = service({});
    await expect(
      exporter.exportXlsx('b1', '2026-12', '2026-01'),
    ).rejects.toThrow(BadRequestException);
    expect(finance.listExpenses).not.toHaveBeenCalled();
  });
});
