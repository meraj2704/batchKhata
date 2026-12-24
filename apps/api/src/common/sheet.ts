import ExcelJS from 'exceljs';

export type Col = { label: string; type: 'text' | 'date' | 'money' | 'number' };
export type Cell = string | number | null;
export interface Table { title: string; dated: boolean; columns: Col[]; rows: Cell[][] }

/** One report as an Excel file, with a line of totals. Money leaves here in taka, only for reading. */
export async function tableFile(x: Table, total = 'Total') {
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet(x.title);
  ws.addRow(x.columns.map((c) => c.label)).font = { bold: true };
  ws.addRows(x.rows.map((row) => row.map((v, i) => (x.columns[i]!.type === 'money' && typeof v === 'number' ? v / 100 : v))));
  const sums: Cell[] = x.columns.map((c, i) => (c.type === 'money' || c.type === 'number' ? x.rows.reduce((a, row) => a + Number(row[i] ?? 0), 0) / (c.type === 'money' ? 100 : 1) : null));
  sums[0] ??= total;
  ws.addRow(sums).font = { bold: true };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.columns.forEach((c, i) => { c.width = Math.min(45, Math.max(12, x.columns[i]!.label.length + 3, ...x.rows.slice(0, 200).map((row) => String(row[i] ?? '').length + 2))); });
  return Buffer.from(await wb.xlsx.writeBuffer());
}
