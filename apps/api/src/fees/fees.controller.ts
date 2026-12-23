import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import * as s from '@batchkhata/shared';
import { Id, Me, Office, Roles, Zod, type CentreCtx } from '../common/http';
import { today } from '../common/util';
import { FeesService } from './fees.service';

const duesQuery = z.object({ month: s.zMonth.optional(), batchId: s.zId.optional(), show: z.enum(['unpaid', 'all']).default('unpaid') });
const cashQuery = z.object({ date: s.zDate.optional() });

@Controller('fees')
@Office()
export class FeesController {
  constructor(private readonly fees: FeesService) {}
  @Get('dues') dues(@Me() me: CentreCtx, @Query(new Zod(duesQuery)) q: z.infer<typeof duesQuery>) { return this.fees.dues(me, q); }
  @Get('cash') cash(@Me() me: CentreCtx, @Query(new Zod(cashQuery)) q: z.infer<typeof cashQuery>) { return this.fees.cash(me, q.date ?? today()); }
  @Post('payments') pay(@Me() me: CentreCtx, @Body(new Zod(s.paymentSchema)) d: z.infer<typeof s.paymentSchema>) { return this.fees.pay(me, d); }
  @Get('payments/:id') receipt(@Me() me: CentreCtx, @Param('id', Id) id: string) { return this.fees.receipt(me, id); }
  @Post('payments/:id/sms') @HttpCode(200) sms(@Me() me: CentreCtx, @Param('id', Id) id: string) { return this.fees.sendReceipt(me, id); }
  @Roles('OWNER') @Post('payments/:id/reverse') reverse(@Me() me: CentreCtx, @Param('id', Id) id: string, @Body(new Zod(s.reasonSchema)) d: z.infer<typeof s.reasonSchema>) { return this.fees.reverse(me, id, d.reason); }
  @Roles('OWNER') @Post('dues/generate') @HttpCode(200) async generate(@Me() me: CentreCtx, @Body(new Zod(s.generateDuesSchema)) d: z.infer<typeof s.generateDuesSchema>) { return { created: await this.fees.generate(me.centreId, d.month, me) }; }
  @Roles('OWNER') @Post('dues/:id/adjust') @HttpCode(200) adjust(@Me() me: CentreCtx, @Param('id', Id) id: string, @Body(new Zod(s.adjustDueSchema)) d: z.infer<typeof s.adjustDueSchema>) { return this.fees.adjust(me, id, d.amountPaisa, d.reason); }
  @Roles('OWNER') @Post('dues/:id/write-off') @HttpCode(200) writeOff(@Me() me: CentreCtx, @Param('id', Id) id: string, @Body(new Zod(s.reasonSchema)) d: z.infer<typeof s.reasonSchema>) { return this.fees.writeOff(me, id, d.reason); }
  @Roles('OWNER') @Post('dues/:id/undo-write-off') @HttpCode(200) undo(@Me() me: CentreCtx, @Param('id', Id) id: string, @Body(new Zod(s.reasonSchema)) d: z.infer<typeof s.reasonSchema>) { return this.fees.undoWriteOff(me, id, d.reason); }
}
