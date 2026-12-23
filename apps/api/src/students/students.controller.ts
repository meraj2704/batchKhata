import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { z } from 'zod';
import * as s from '@batchkhata/shared';
import { Db } from '../common/db';
import { Everyone, Id, Me, Office, Roles, Zod, type CentreCtx } from '../common/http';
import { audit } from '../common/services';
import { AppError, clock } from '../common/util';
import { ImportService } from './import.service';
import { batchScope, StudentsService } from './students.service';

type I<T extends z.ZodType> = z.infer<T>;
const listQuery = z.object({ q: z.string().trim().max(100).optional(), batchId: s.zId.optional(), status: z.enum(['ACTIVE', 'LEFT']).default('ACTIVE') });
export const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

@Controller('students')
@Office()
export class StudentsController {
  constructor(private readonly students: StudentsService, private readonly imports: ImportService) {}
  @Everyone() @Get() list(@Me() me: CentreCtx, @Query(new Zod(listQuery)) q: I<typeof listQuery>) { return this.students.list(me, q); }
  @Post() create(@Me() me: CentreCtx, @Body(new Zod(s.createStudentSchema)) d: I<typeof s.createStudentSchema>) { return this.students.create(me, d); }
  @Get('import/template') async template(@Res() res: Response) { res.attachment('batchkhata-students.xlsx').type(XLSX).send(await this.imports.template()); }
  @Post('import/preview') @HttpCode(200) @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 2 * 1024 * 1024, files: 1 } }))
  preview(@Me() me: CentreCtx, @UploadedFile() file?: Express.Multer.File) { return this.imports.preview(me, file?.buffer); }
  @Post('import') @HttpCode(200) commit(@Me() me: CentreCtx, @Body(new Zod(s.importCommitSchema)) d: I<typeof s.importCommitSchema>) { return this.imports.commit(me, d.rows); }
  @Everyone() @Get(':id') detail(@Me() me: CentreCtx, @Param('id', Id) id: string) { return this.students.detail(me, id); }
  @Put(':id') update(@Me() me: CentreCtx, @Param('id', Id) id: string, @Body(new Zod(s.updateStudentSchema)) d: I<typeof s.updateStudentSchema>) { return this.students.update(me, id, d); }
  @Roles('OWNER') @Delete(':id') erase(@Me() me: CentreCtx, @Param('id', Id) id: string) { return this.students.erase(me, id); }
  @Post(':id/leave') @HttpCode(200) markLeft(@Me() me: CentreCtx, @Param('id', Id) id: string) { return this.students.markLeft(me, id); }
  @Post(':id/enrolments') enrol(@Me() me: CentreCtx, @Param('id', Id) id: string, @Body(new Zod(s.enrolSchema)) d: I<typeof s.enrolSchema>) { return this.students.enrol(me, id, d); }
}

@Controller('enrolments')
@Office()
export class EnrolmentsController {
  constructor(private readonly students: StudentsService) {}
  @Post(':id/leave') @HttpCode(200) leave(@Me() me: CentreCtx, @Param('id', Id) id: string, @Body(new Zod(s.leaveSchema)) d: I<typeof s.leaveSchema>) { return this.students.leave(me, id, d.endDate, d.reason); }
  @Post(':id/move') @HttpCode(200) move(@Me() me: CentreCtx, @Param('id', Id) id: string, @Body(new Zod(s.moveSchema)) d: I<typeof s.moveSchema>) { return this.students.move(me, id, d); }
  @Roles('OWNER') @Put(':id/discount') discount(@Me() me: CentreCtx, @Param('id', Id) id: string, @Body(new Zod(s.discountSchema)) d: I<typeof s.discountSchema>) { return this.students.discount(me, id, d.discountPaisa, d.discountReason); }
}

/** Batches carry the fee, so only the owner changes them. */
@Controller('batches')
export class BatchesController {
  constructor(private readonly db: Db) {}
  @Everyone() @Get() async list(@Me() me: CentreCtx) {
    const rows = await this.db.t.batch.findMany({ where: { ...batchScope(me), archivedAt: null }, include: { teacher: { include: { user: { select: { name: true } } } }, _count: { select: { enrolments: { where: { endDate: null } } } } }, orderBy: { createdAt: 'asc' } });
    return rows.map((b) => ({
      id: b.id, name: b.name, subject: b.subject, days: b.days as s.Day[], startTime: b.startTime, endTime: b.endTime, teacherId: b.teacherId, teacher: b.teacher?.user.name ?? null, students: b._count.enrolments, isSample: b.isSample,
      ...(me.role === 'TEACHER' ? {} : { feePaisa: b.feePaisa }),
    }));
  }
  private async check(me: CentreCtx, d: I<typeof s.batchSchema>, id?: string) {
    if (d.teacherId && !(await this.db.t.member.count({ where: { id: d.teacherId, centreId: me.centreId, active: true } }))) throw new AppError('NOT_FOUND');
    if (d.startTime && d.endTime && d.endTime <= d.startTime) throw new AppError('VALIDATION', [{ path: 'endTime', message: 'order' }]);
    if (await this.db.t.batch.count({ where: { centreId: me.centreId, archivedAt: null, name: { equals: d.name, mode: 'insensitive' }, ...(id ? { id: { not: id } } : {}) } })) throw new AppError('DUPLICATE');
  }
  @Post() async create(@Me() me: CentreCtx, @Body(new Zod(s.batchSchema)) d: I<typeof s.batchSchema>) {
    await this.check(me, d);
    return this.db.tx(async (tx) => {
      const b = await tx.batch.create({ data: { ...d, centreId: me.centreId, createdAt: clock.now() } });
      await audit(tx, me, { action: 'batch.create', entity: 'batch', entityId: b.id, new: { name: b.name, feePaisa: b.feePaisa } });
      return { id: b.id };
    });
  }
  @Put(':id') async update(@Me() me: CentreCtx, @Param('id', Id) id: string, @Body(new Zod(s.batchSchema)) d: I<typeof s.batchSchema>) {
    await this.check(me, d, id);
    return this.db.tx(async (tx) => {
      const old = await tx.batch.findFirst({ where: { id, centreId: me.centreId, archivedAt: null } });
      if (!old) throw new AppError('NOT_FOUND');
      await tx.batch.update({ where: { id, centreId: me.centreId }, data: d });
      const pick = (b: I<typeof s.batchSchema> | typeof old) => ({ name: b.name, feePaisa: b.feePaisa, teacherId: b.teacherId });
      await audit(tx, me, { action: 'batch.update', entity: 'batch', entityId: id, old: pick(old), new: pick(d) });
      return { ok: true };
    });
  }
  @Delete(':id') async archive(@Me() me: CentreCtx, @Param('id', Id) id: string) {
    return this.db.tx(async (tx) => {
      if (await tx.enrolment.count({ where: { centreId: me.centreId, batchId: id, endDate: null } })) throw new AppError('BATCH_HAS_STUDENTS');
      const { count } = await tx.batch.updateMany({ where: { id, centreId: me.centreId, archivedAt: null }, data: { archivedAt: clock.now() } });
      if (!count) throw new AppError('NOT_FOUND');
      await audit(tx, me, { action: 'batch.archive', entity: 'batch', entityId: id });
      return { ok: true };
    });
  }
}
