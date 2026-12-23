import { Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { importRowSchema, parseTaka, toEnDigits, type ImportRow } from '@batchkhata/shared';
import { Db } from '../common/db';
import type { CentreCtx } from '../common/http';
import { AppError, thisMonth, today } from '../common/util';
import { FeesService } from '../fees/fees.service';
import { StudentsService } from './students.service';

const COLUMNS = [
  { key: 'name', header: 'নাম / Name *', match: ['name', 'student name', 'নাম', 'শিক্ষার্থীর নাম'], width: 26 },
  { key: 'className', header: 'শ্রেণি / Class', match: ['class', 'শ্রেণি', 'ক্লাস'], width: 12 },
  { key: 'school', header: 'স্কুল / School', match: ['school', 'স্কুল'], width: 24 },
  { key: 'guardianName', header: 'অভিভাবক / Guardian', match: ['guardian', 'guardian name', 'অভিভাবক', 'অভিভাবকের নাম'], width: 24 },
  { key: 'guardianPhone', header: 'অভিভাবকের ফোন / Guardian phone *', match: ['guardian phone', 'phone', 'mobile', 'ফোন', 'মোবাইল', 'অভিভাবকের ফোন'], width: 30 },
  { key: 'batch', header: 'ব্যাচ / Batch', match: ['batch', 'ব্যাচ'], width: 20 },
  { key: 'joinDate', header: 'ভর্তির তারিখ / Join date (YYYY-MM-DD)', match: ['join date', 'joined', 'ভর্তির তারিখ'], width: 32 },
  { key: 'discount', header: 'মাসিক ছাড় / Discount', match: ['discount', 'ছাড়', 'মাসিক ছাড়'], width: 18 },
  { key: 'discountReason', header: 'ছাড়ের কারণ / Discount reason', match: ['discount reason', 'ছাড়ের কারণ'], width: 26 },
  { key: 'openingDue', header: 'আগের বকেয়া / Old due', match: ['old due', 'opening due', 'previous due', 'আগের বকেয়া'], width: 20 },
] as const;
type Key = (typeof COLUMNS)[number]['key'];
const clean = (s: string) => s.normalize('NFC').toLowerCase().replace(/\(.*?\)|\*/g, '').replace(/\s+/g, ' ').trim();
const MATCH = new Map<string, Key>(COLUMNS.flatMap((c) => c.match.map((m) => [clean(m), c.key] as const)));
const headerKey = (s: string): Key | undefined => MATCH.get(clean(s)) ?? s.split('/').map((p) => MATCH.get(clean(p))).find(Boolean);

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if ('richText' in v) return v.richText.map((r) => r.text).join('').trim();
    if ('result' in v) return cellText(v.result as ExcelJS.CellValue);
    if ('text' in v) return cellText(v.text as ExcelJS.CellValue);
    return '';
  }
  return String(v).trim();
}
/** Accepts 2026-01-15, 15/1/2026 and 15-01-2026 (day first, as written in Bangladesh). */
export function readDate(s: string) {
  const t = toEnDigits(s);
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t);
  return m ? `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}` : t;
}

/** Total size an .xlsx claims to unpack to, from its zip directory. Stops a small file that would fill the memory. */
function unzippedSize(file: Buffer | undefined) {
  if (!file) return 0;
  let total = 0;
  for (let i = file.indexOf('PK\x01\x02', 0, 'latin1'); i >= 0 && i + 46 <= file.length; i = file.indexOf('PK\x01\x02', i + 46, 'latin1')) total += file.readUInt32LE(i + 24);
  return total;
}

@Injectable()
export class ImportService {
  constructor(private readonly db: Db, private readonly students: StudentsService, private readonly fees: FeesService) {}

  async template() {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Students');
    ws.columns = COLUMNS.map((c) => ({ header: c.header, key: c.key, width: c.width, style: { numFmt: '@' } }));
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  private async context(ctx: CentreCtx) {
    const [batches, students] = await Promise.all([
      this.db.t.batch.findMany({ where: { centreId: ctx.centreId, archivedAt: null } }),
      this.db.t.student.findMany({ where: { centreId: ctx.centreId, status: { not: 'DELETED' }, guardianId: { not: null } }, include: { guardian: true, enrolments: { where: { endDate: null } } } }),
    ]);
    return { batches: new Map(batches.map((b) => [clean(b.name), b])), students: new Map(students.map((s) => [`${clean(s.name ?? '')}|${s.guardian!.phone}`, s])) };
  }

  /** Reads the file and reports, row by row, what would happen. Saves nothing. */
  async preview(ctx: CentreCtx, file: Buffer | undefined) {
    if (unzippedSize(file) > 60_000_000) throw new AppError('BAD_FILE');
    const wb = new ExcelJS.Workbook();
    try { await wb.xlsx.load(file as unknown as ArrayBuffer); } catch { throw new AppError('BAD_FILE'); }
    const ws = wb.worksheets[0];
    if (!ws || ws.rowCount > 5000) throw new AppError('BAD_FILE');
    const cols = new Map<Key, number>();
    ws.getRow(1).eachCell((c, i) => { const k = headerKey(cellText(c.value)); if (k && !cols.has(k)) cols.set(k, i); });
    if (!cols.has('name') || !cols.has('guardianPhone')) throw new AppError('BAD_FILE', { missing: ['name', 'guardianPhone'].filter((k) => !cols.has(k as Key)) });
    const { batches, students } = await this.context(ctx);
    const seen = new Set<string>();
    const rows: { row: number; data: Record<string, unknown>; errors: string[]; state: 'new' | 'enrol' | 'duplicate' | 'error' }[] = [];
    for (let i = 2; i <= ws.rowCount; i++) {
      const get = (k: Key) => (cols.has(k) ? cellText(ws.getRow(i).getCell(cols.get(k)!).value) : '');
      if (!COLUMNS.some((c) => get(c.key))) continue;
      const errors: string[] = [];
      const money = (k: Key) => { const t = get(k); if (!t) return 0; const p = parseTaka(t); if (p === null) errors.push(k); return p ?? 0; };
      const data = {
        row: i, name: get('name'), className: get('className'), school: get('school'), guardianName: get('guardianName'), guardianPhone: get('guardianPhone'), batch: get('batch'),
        joinDate: get('joinDate') ? readDate(get('joinDate')) : null, discountPaisa: money('discount'), discountReason: get('discountReason'), openingDuePaisa: money('openingDue'),
      };
      const r = importRowSchema.safeParse(data);
      if (!r.success) errors.push(...r.error.issues.map((x) => String(x.path[0])));
      if (data.batch && !batches.has(clean(data.batch))) errors.push('batchUnknown');
      if (data.discountPaisa && ctx.role !== 'OWNER') errors.push('discountOwnerOnly');
      let state: (typeof rows)[number]['state'] = 'error';
      if (r.success && !errors.length) {
        const key = `${clean(r.data.name)}|${r.data.guardianPhone}`;
        const known = students.get(key);
        const batch = r.data.batch ? batches.get(clean(r.data.batch)) : undefined;
        const full = `${key}|${batch?.id ?? ''}`;
        const here = known && (!batch || known.enrolments.some((e) => e.batchId === batch.id));
        state = seen.has(full) || here ? 'duplicate' : known || seen.has(key) ? 'enrol' : 'new';
        seen.add(full); seen.add(key);
      }
      rows.push({ row: i, data, errors: [...new Set(errors)], state });
      if (rows.length > 1000) throw new AppError('BAD_FILE', { max: 1000 });
    }
    const count = (s: string) => rows.filter((r) => r.state === s).length;
    return { rows, summary: { new: count('new'), enrol: count('enrol'), duplicate: count('duplicate'), error: count('error') } };
  }

  /** All rows or none. Rows already present are skipped, so sending the same file twice is harmless. */
  async commit(ctx: CentreCtx, input: unknown[]) {
    const rows: ImportRow[] = input.map((r) => {
      const p = importRowSchema.safeParse(r);
      if (!p.success) throw new AppError('VALIDATION', { row: (r as { row?: number } | null)?.row });
      return p.data;
    });
    return this.db.tx(async (tx) => {
      await this.students.room(tx, ctx, 0); // locks the centre, so two imports cannot run together
      const { batches, students } = await this.context(ctx);
      const ids = new Map([...students].map(([k, s]) => [k, { id: s.id, batches: new Set(s.enrolments.map((e) => e.batchId)), left: s.status === 'LEFT' }]));
      let created = 0, enrolled = 0, skipped = 0;
      for (const r of rows) {
        const batch = r.batch ? batches.get(clean(r.batch)) : undefined;
        if (r.batch && !batch) throw new AppError('VALIDATION', { row: r.row });
        const key = `${clean(r.name)}|${r.guardianPhone}`;
        const joined = r.joinDate ?? today();
        let s = ids.get(key);
        if (s && (!batch || s.batches.has(batch.id))) { skipped++; continue; }
        if (!s) {
          const n = await this.students.insert(tx, ctx, { ...r, smsOptOut: false }, joined);
          s = { id: n.id, batches: new Set(), left: false };
          ids.set(key, s);
          created++;
        } else if (s.left) { await tx.student.update({ where: { id: s.id, centreId: ctx.centreId }, data: { status: 'ACTIVE' } }); s.left = false; }
        if (batch) {
          await this.students.enrolIn(tx, ctx, s.id, { batchId: batch.id, startDate: joined, discountPaisa: r.discountPaisa, discountReason: r.discountReason, openingDuePaisa: r.openingDuePaisa }, false);
          s.batches.add(batch.id);
          enrolled++;
        }
      }
      await this.students.room(tx, ctx, 0);
      await this.fees.generateIn(tx, ctx.centreId, thisMonth(), ctx);
      return { created, enrolled, skipped };
    }, 120_000);
  }
}
