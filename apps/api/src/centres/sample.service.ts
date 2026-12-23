import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { addDays, addMonths, monthEnd, weekday } from '@batchkhata/shared';
import { allowPurge, Db } from '../common/db';
import type { CentreCtx } from '../common/http';
import { audit } from '../common/services';
import { AppError, clock, thisMonth, toDb, today } from '../common/util';
import { FeesService } from '../fees/fees.service';
import { StudentsService } from '../students/students.service';

const NAMES = ['আরিফ হোসেন', 'নুসরাত জাহান', 'তানভীর আহমেদ', 'সাদিয়া ইসলাম', 'রাকিব হাসান', 'মিম আক্তার', 'ফাহিম রহমান', 'তাসনিম সুলতানা', 'সাকিব খান', 'জান্নাতুল ফেরদৌস', 'ইমরান কবির', 'রিয়া চৌধুরী', 'নাঈম ইসলাম', 'সুমাইয়া খাতুন', 'আবির দাস', 'লামিয়া হক', 'মাহমুদুল হাসান', 'আফসানা মিমি', 'শাওন সরকার', 'ঐশী রায়', 'জুবায়ের আলম', 'নিশাত তাবাসসুম', 'রাফি মাহমুদ', 'মারিয়া আক্তার'];
const BATCHES = [
  { name: 'এসএসসি গণিত', subject: 'গণিত', days: ['SAT', 'MON', 'WED'], startTime: '16:00', endTime: '17:30', feePaisa: 150_000 },
  { name: 'নবম ইংরেজি', subject: 'ইংরেজি', days: ['SUN', 'TUE', 'THU'], startTime: '17:00', endTime: '18:30', feePaisa: 120_000 },
];

/** Invented students for trying the app. Their messages always go to the dummy gateway and cost nothing. */
@Injectable()
export class SampleService {
  constructor(private readonly db: Db, private readonly students: StudentsService, private readonly fees: FeesService) {}

  async load(me: CentreCtx) {
    const { centreId } = me;
    const month = thisMonth(), last = addMonths(month, -1);
    await this.db.tx(async (tx) => {
      await this.students.room(tx, me, NAMES.length);
      if (await tx.student.count({ where: { centreId } })) throw new AppError('SAMPLE_BLOCKED');
      const batches = [];
      for (const b of BATCHES) batches.push(await tx.batch.create({ data: { ...b, name: `${b.name} (নমুনা)`, centreId, isSample: true, createdAt: clock.now() } }));
      const ids: string[][] = [[], []];
      for (const [i, name] of NAMES.entries()) {
        const n = i % 2;
        const s = await this.students.insert(tx, me, { name, className: n ? '৯ম' : '১০ম', school: null, guardianName: 'অভিভাবক', guardianPhone: `8801300000${String(i + 1).padStart(3, '0')}`, smsOptOut: false }, `${last}-01`, true);
        await this.students.enrolIn(tx, me, s.id, { batchId: batches[n]!.id, startDate: `${last}-01`, billFromMonth: last, discountPaisa: i === 4 ? 30_000 : 0, discountReason: i === 4 ? 'ভাই-বোন' : null, openingDuePaisa: 0 });
        ids[n]!.push(s.id);
      }
      await this.pay(tx, me, ids.flat());
      // Three recent classes and one exam for each sample batch.
      for (const [n, b] of batches.entries()) {
        const dates = Array.from({ length: 21 }, (_, i) => addDays(today(), -i - 1)).filter((d) => b.days.includes(weekday(d)) && d >= `${last}-01`).slice(0, 3);
        for (const [k, date] of dates.entries()) {
          const at = new Date(clock.now().getTime() - 1000);
          const ses = await tx.attendanceSession.create({ data: { centreId, batchId: b.id, date: toDb(date), markedAt: at, confirmedAt: at, confirmedBy: me.user.id } });
          await tx.attendance.createMany({ data: ids[n]!.map((studentId, i) => ({ centreId, sessionId: ses.id, studentId, status: (i + k * 5) % 7 === 0 ? 'ABSENT' as const : 'PRESENT' as const })) });
        }
        const exam = await tx.exam.create({ data: { centreId, batchId: b.id, name: 'মডেল টেস্ট ১', date: toDb(monthEnd(last)), fullMarks: 50 } });
        await tx.mark.createMany({ data: ids[n]!.map((studentId, i) => ({ centreId, examId: exam.id, studentId, marks: i === 5 ? null : 28 + ((i * 7) % 21) })) });
      }
      await audit(tx, me, { action: 'sample.load', entity: 'centre', entityId: centreId });
    }, 60_000);
    return { ok: true };
  }
  private async pay(tx: Parameters<Parameters<Db['tx']>[0]>[0], me: CentreCtx, ids: string[]) {
    const plan = [2, 2, 1, 0.5, 2, 0, 1, 2, 1, 1.5, 2, 0, 2, 1, 2, 1, 0.5, 2, 1, 2, 2, 1, 2, 2.5];
    for (const [i, studentId] of ids.entries()) {
      const fee = i < 12 ? 150_000 : 120_000;
      const amountPaisa = fee * plan[i]!;
      if (!amountPaisa) continue;
      const { receiptSeq } = await tx.centre.update({ where: { id: me.centreId }, data: { receiptSeq: { increment: 1 } } });
      const b = await this.fees.balance(tx, me.centreId, studentId);
      const net = b.advancePaisa - b.duePaisa + amountPaisa;
      await tx.payment.create({ data: { centreId: me.centreId, studentId, receiptNo: receiptSeq, amountPaisa, method: i % 3 === 0 ? 'BKASH' : 'CASH', trxId: i % 3 === 0 ? `SAMPLE${i}` : null, collectedById: me.memberId, recordedById: me.memberId, idempotencyKey: randomUUID(), dueAfterPaisa: Math.max(0, -net), advanceAfterPaisa: Math.max(0, net), createdAt: clock.now() } });
      await this.fees.applyAdvance(tx, me.centreId, studentId);
    }
  }

  /** Removes the sample completely. Anything real stays. */
  async remove(me: CentreCtx) {
    const { centreId } = me;
    await this.db.tx(async (tx) => {
      await tx.$queryRaw`SELECT id FROM centres WHERE id = ${centreId}::uuid FOR UPDATE`;
      const studentId = { in: (await tx.student.findMany({ where: { centreId, isSample: true }, select: { id: true } })).map((s) => s.id) };
      const own = { centreId, studentId };
      await allowPurge(tx);
      await tx.paymentItem.deleteMany({ where: { centreId, payment: { studentId } } });
      await tx.payment.deleteMany({ where: { ...own, kind: 'REVERSAL' } });
      await tx.payment.deleteMany({ where: own });
      await tx.due.deleteMany({ where: own });
      await tx.attendance.deleteMany({ where: own });
      await tx.mark.deleteMany({ where: own });
      await tx.enrolment.deleteMany({ where: own });
      await tx.smsMessage.deleteMany({ where: { centreId, isSample: true } });
      await tx.auditLog.deleteMany({ where: own });
      await tx.student.deleteMany({ where: { centreId, isSample: true } });
      await tx.guardian.deleteMany({ where: { centreId, students: { none: {} } } });
      // A sample batch that real students use becomes a real batch.
      const unused = { centreId, isSample: true, enrolments: { none: {} } };
      await tx.attendanceSession.deleteMany({ where: { centreId, batch: unused } });
      await tx.exam.deleteMany({ where: { centreId, batch: unused } });
      await tx.batch.deleteMany({ where: unused });
      await tx.batch.updateMany({ where: { centreId, isSample: true }, data: { isSample: false } });
      const [payments, students] = [await tx.payment.count({ where: { centreId } }), await tx.student.count({ where: { centreId } })];
      await tx.centre.update({ where: { id: centreId }, data: { ...(payments ? {} : { receiptSeq: 0 }), ...(students ? {} : { studentSeq: 0 }) } });
      await audit(tx, me, { action: 'sample.remove', entity: 'centre', entityId: centreId });
    }, 60_000);
    return { ok: true };
  }
}
