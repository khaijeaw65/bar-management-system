import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  CheckPaymentBodySchema,
  CurrentShiftSchema,
  HandConfirmedItemSchema,
  OpenShiftBodySchema,
  RestockChecklistBodySchema,
  RestockChecklistResultSchema,
  ReviewShiftBodySchema,
  ShiftDetailSchema,
  ShiftListQuerySchema,
  ShiftListSchema,
  ShiftSchema,
  UuidSchema,
  type CurrentShift,
  type HandConfirmedItem,
  type RestockChecklistResult,
  type Shift,
  type ShiftDetail,
  type ShiftList,
} from '@bar/contracts';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { CurrentUserPayload } from '../../../../common/decorators/current-user.types.js';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { requireUuid, staffAccess } from '../../../../common/http/http-input.js';
import { ApiEnvelopedCreated, ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { ShiftCheckService } from '../../application/shift-check.service.js';
import { ShiftReadService } from '../../application/shift-read.service.js';
import { ShiftRestockService } from '../../application/shift-restock.service.js';
import { ShiftService } from '../../application/shift.service.js';
import { ApiShiftPeriod } from './shifts.openapi.js';

const SHIFT_NOT_FOUND = 'ไม่พบกะ';
const PAYMENT_NOT_FOUND = 'ไม่พบรายการโอนที่ยืนยันเองในกะนี้';
const ACCESS = staffAccess('shift:manage');

// `current` routes are declared before `:id` so the literal path wins.
@ApiTags('shift')
@Controller('shifts')
export class ShiftsController {
  public constructor(
    private readonly shiftService: ShiftService,
    private readonly shiftCheckService: ShiftCheckService,
    private readonly shiftReadService: ShiftReadService,
    private readonly shiftRestockService: ShiftRestockService,
  ) {}

  @Post()
  @RequirePermissions('shift:manage')
  @ApiOperation({
    summary: 'Open a shift',
    description: `${ACCESS} One open shift at a time (I-1): a second open → 409 SHIFT_ALREADY_OPEN with data.details { shiftId, openedByName, openedAt }.`,
  })
  @ApiBody({ schema: zodToOpenApi(OpenShiftBodySchema) })
  @ApiEnvelopedCreated(ShiftSchema)
  public async open(@CurrentUser() user: CurrentUserPayload, @Body() body: unknown): Promise<Shift> {
    const parsed = OpenShiftBodySchema.parse(body ?? {});
    return await this.shiftService.open({ staffId: user.sub, note: parsed.note ?? null });
  }

  @Get('current')
  @RequirePermissions('shift:manage')
  @ApiOperation({
    summary: 'The open shift: live money by confirmation, hand-confirmed transfers, open tabs',
    description: `${ACCESS} No open shift → 409 NO_OPEN_SHIFT.`,
  })
  @ApiEnvelopedOk(CurrentShiftSchema)
  public async current(): Promise<CurrentShift> {
    return await this.shiftReadService.current();
  }

  @Post('current/payments/:paymentId/check')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('shift:manage')
  @ApiOperation({
    summary: 'Tick a hand-confirmed transfer as checked',
    description: `${ACCESS} Repeat-safe: a repeat keeps the first tick. Not a hand-confirmed transfer of this shift → 404 NOT_FOUND. No open shift → 409 NO_OPEN_SHIFT.`,
  })
  @ApiParam({ name: 'paymentId', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(CheckPaymentBodySchema) })
  @ApiEnvelopedOk(HandConfirmedItemSchema)
  public async check(
    @CurrentUser() user: CurrentUserPayload,
    @Param('paymentId') paymentId: string,
    @Body() body: unknown,
  ): Promise<HandConfirmedItem> {
    const parsed = CheckPaymentBodySchema.parse(body ?? {});
    const id = requireUuid(paymentId, PAYMENT_NOT_FOUND);
    return await this.shiftCheckService.check({ paymentId: id, staffId: user.sub, note: parsed.note ?? null });
  }

  @Delete('current/payments/:paymentId/check')
  @RequirePermissions('shift:manage')
  @ApiOperation({
    summary: 'Remove the tick from a hand-confirmed transfer',
    description: `${ACCESS} The tick is kept as history (soft delete, DR-059). Repeat-safe. Not a hand-confirmed transfer of this shift → 404 NOT_FOUND. No open shift → 409 NO_OPEN_SHIFT.`,
  })
  @ApiParam({ name: 'paymentId', schema: zodToOpenApi(UuidSchema) })
  @ApiEnvelopedOk(HandConfirmedItemSchema)
  public async uncheck(
    @CurrentUser() user: CurrentUserPayload,
    @Param('paymentId') paymentId: string,
  ): Promise<HandConfirmedItem> {
    const id = requireUuid(paymentId, PAYMENT_NOT_FOUND);
    return await this.shiftCheckService.uncheck({ paymentId: id, staffId: user.sub });
  }

  @Post('current/restock-checklist')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('shift:manage')
  @ApiOperation({
    summary: 'Send ticked stock items to the purchasing reorder list',
    description:
      `${ACCESS} Repeat-safe by state (no Idempotency-Key, P-2): an item with an open (pending / acknowledged) request is not ` +
      'requested again and is returned under alreadyRequested; both lists keep the itemIds order. Any active item, any category. ' +
      'An unknown or archived item → 404 NOT_FOUND, nothing written. No open shift → 409 NO_OPEN_SHIFT.',
  })
  @ApiBody({ schema: zodToOpenApi(RestockChecklistBodySchema) })
  @ApiEnvelopedOk(RestockChecklistResultSchema)
  public async restockChecklist(@Body() body: unknown): Promise<RestockChecklistResult> {
    const parsed = RestockChecklistBodySchema.parse(body ?? {});
    return await this.shiftRestockService.send(parsed.itemIds);
  }

  @Post('current/close')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('shift:manage')
  @ApiOperation({
    summary: 'Close the open shift and freeze its totals',
    description: `${ACCESS} Allowed with open tabs and unticked transfers. A retry after success → 409 NO_OPEN_SHIFT; reload GET /shifts/:id.`,
  })
  @ApiEnvelopedOk(ShiftDetailSchema)
  public async close(@CurrentUser() user: CurrentUserPayload): Promise<ShiftDetail> {
    return await this.shiftService.close(user.sub);
  }

  @Get()
  @RequirePermissions('shift:manage')
  @ApiOperation({
    summary: 'Shift history with summaries, newest first',
    description: `${ACCESS} Closed shifts show their snapshot; an open shift shows its live summary.`,
  })
  @ApiShiftPeriod()
  @ApiEnvelopedOk(ShiftListSchema)
  public async list(@Query() query: unknown): Promise<ShiftList> {
    return await this.shiftReadService.list(ShiftListQuerySchema.parse(query));
  }

  @Get(':id')
  @RequirePermissions('shift:manage')
  @ApiOperation({
    summary: 'One shift: summary and hand-confirmed transfers',
    description: `${ACCESS} A closed shift never changes (I-2).`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiEnvelopedOk(ShiftDetailSchema)
  public async detail(@Param('id') id: string): Promise<ShiftDetail> {
    return await this.shiftReadService.detail(requireUuid(id, SHIFT_NOT_FOUND));
  }

  @Post(':id/review')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('shift:manage')
  @ApiOperation({
    summary: 'Mark a closed shift as reviewed',
    description: `${ACCESS} First review wins; a repeat returns the stored review. An open shift → 409 SHIFT_NOT_CLOSED.`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(ReviewShiftBodySchema) })
  @ApiEnvelopedOk(ShiftSchema)
  public async review(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<Shift> {
    const parsed = ReviewShiftBodySchema.parse(body ?? {});
    const shiftId = requireUuid(id, SHIFT_NOT_FOUND);
    return await this.shiftService.review({ shiftId, staffId: user.sub, note: parsed.note ?? null });
  }
}
