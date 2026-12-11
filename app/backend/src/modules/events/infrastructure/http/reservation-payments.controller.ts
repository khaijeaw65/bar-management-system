import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  ForfeitReservationPaymentSchema,
  RecordReservationPaymentSchema,
  RefundReservationPaymentSchema,
  ReservationPaymentQrSchema,
  ReservationPaymentViewSchema,
  UuidSchema,
  type ReservationPaymentKind,
  type ReservationPaymentQr,
  type ReservationPaymentView,
} from '@bar/contracts';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { CurrentUserPayload } from '../../../../common/decorators/current-user.types.js';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { blankToNull, requireUuid, staffAccess } from '../../../../common/http/http-input.js';
import { ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { ReservationPaymentService } from '../../application/reservation-payment.service.js';
import type { IReservationPaymentTarget } from '../../application/reservation-payment.types.js';

const NOT_FOUND = 'ไม่พบการจอง';
const PAY_ERRORS =
  'Booking must be booked or arrived (else 409 RESERVATION_NOT_OPEN not_pending); payment row must exist ' +
  '(else 404) and be pending (else 409 INVALID_STATE_TRANSITION).';
const QR_ERRORS = `${PAY_ERRORS} Venue must have PromptPay configured in own_promptpay mode (else 409 PROMPTPAY_NOT_SET or PAYMENT_MODE_UNAVAILABLE).`;
const RESOLVE_ERRORS =
  'Booking must be cancelled (else 409 RESERVATION_NOT_OPEN not_pending); payment row must exist (else 404) ' +
  'and be paid (else 409 INVALID_STATE_TRANSITION).';

@ApiTags('reservations')
@Controller('reservations')
export class ReservationPaymentsController {
  public constructor(private readonly paymentService: ReservationPaymentService) {}

  @Post(':id/deposit/qr')
  @HttpCode(200)
  @RequirePermissions('reservation:write')
  @ApiOperation({
    summary: 'Generate an amount-locked PromptPay QR for a pending booking deposit',
    description: `${staffAccess('reservation:write')} Works on both seat and whole-bar bookings. ${QR_ERRORS}`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiEnvelopedOk(ReservationPaymentQrSchema)
  public async depositQr(@Param('id') id: string): Promise<ReservationPaymentQr> {
    return await this.paymentService.qr({ reservationId: requireUuid(id, NOT_FOUND), kind: 'deposit' });
  }

  @Post(':id/deposit/record')
  @HttpCode(200)
  @RequirePermissions('reservation:write')
  @ApiOperation({
    summary: 'Record a booking deposit payment by hand (transfer or cash)',
    description: `${staffAccess('reservation:write')} Writes no used_slip row; audits status, method and optional note. ${PAY_ERRORS}`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(RecordReservationPaymentSchema) })
  @ApiEnvelopedOk(ReservationPaymentViewSchema)
  public async depositRecord(@Param('id') id: string, @Body() body: unknown): Promise<ReservationPaymentView> {
    return await this.recordPayment(id, 'deposit', body);
  }

  @Post(':id/fee/qr')
  @HttpCode(200)
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Generate an amount-locked PromptPay QR for a pending whole-bar fee',
    description: `${staffAccess('event:manage')} ${QR_ERRORS}`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiEnvelopedOk(ReservationPaymentQrSchema)
  public async feeQr(@Param('id') id: string): Promise<ReservationPaymentQr> {
    return await this.paymentService.qr({ reservationId: requireUuid(id, NOT_FOUND), kind: 'fee' });
  }

  @Post(':id/fee/record')
  @HttpCode(200)
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Record a whole-bar fee payment by hand (transfer or cash)',
    description: `${staffAccess('event:manage')} Writes no used_slip row; audits status, method and optional note. ${PAY_ERRORS}`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(RecordReservationPaymentSchema) })
  @ApiEnvelopedOk(ReservationPaymentViewSchema)
  public async feeRecord(@Param('id') id: string, @Body() body: unknown): Promise<ReservationPaymentView> {
    return await this.recordPayment(id, 'fee', body);
  }

  @Post(':id/deposit/refund')
  @HttpCode(200)
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Mark a paid deposit as refunded after cancellation',
    description: `${staffAccess('event:manage')} Full amount only; refund method is audited only and never overwrites method. ${RESOLVE_ERRORS}`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(RefundReservationPaymentSchema) })
  @ApiEnvelopedOk(ReservationPaymentViewSchema)
  public async depositRefund(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: CurrentUserPayload,
  ): Promise<ReservationPaymentView> {
    return await this.refundPayment(this.target(id, 'deposit'), body, user.sub);
  }

  @Post(':id/deposit/forfeit')
  @HttpCode(200)
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Mark a paid deposit as forfeited after cancellation',
    description: `${staffAccess('event:manage')} ${RESOLVE_ERRORS}`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(ForfeitReservationPaymentSchema) })
  @ApiEnvelopedOk(ReservationPaymentViewSchema)
  public async depositForfeit(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: CurrentUserPayload,
  ): Promise<ReservationPaymentView> {
    return await this.forfeitPayment(this.target(id, 'deposit'), body, user.sub);
  }

  @Post(':id/fee/refund')
  @HttpCode(200)
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Mark a paid whole-bar fee as refunded after cancellation',
    description: `${staffAccess('event:manage')} Full amount only; refund method is audited only and never overwrites method. ${RESOLVE_ERRORS}`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(RefundReservationPaymentSchema) })
  @ApiEnvelopedOk(ReservationPaymentViewSchema)
  public async feeRefund(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: CurrentUserPayload,
  ): Promise<ReservationPaymentView> {
    return await this.refundPayment(this.target(id, 'fee'), body, user.sub);
  }

  @Post(':id/fee/forfeit')
  @HttpCode(200)
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Mark a paid whole-bar fee as forfeited after cancellation',
    description: `${staffAccess('event:manage')} ${RESOLVE_ERRORS}`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(ForfeitReservationPaymentSchema) })
  @ApiEnvelopedOk(ReservationPaymentViewSchema)
  public async feeForfeit(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: CurrentUserPayload,
  ): Promise<ReservationPaymentView> {
    return await this.forfeitPayment(this.target(id, 'fee'), body, user.sub);
  }

  private target(id: string, kind: ReservationPaymentKind): IReservationPaymentTarget {
    return { reservationId: requireUuid(id, NOT_FOUND), kind };
  }

  private async recordPayment(
    id: string,
    kind: ReservationPaymentKind,
    body: unknown,
  ): Promise<ReservationPaymentView> {
    const parsed = RecordReservationPaymentSchema.parse(body);
    return await this.paymentService.record({
      reservationId: requireUuid(id, NOT_FOUND),
      kind,
      method: parsed.method,
      note: blankToNull(parsed.note),
    });
  }

  private async refundPayment(
    target: IReservationPaymentTarget,
    body: unknown,
    staffId: string,
  ): Promise<ReservationPaymentView> {
    const parsed = RefundReservationPaymentSchema.parse(body);
    return await this.paymentService.refund({
      reservationId: target.reservationId,
      kind: target.kind,
      method: parsed.method,
      note: parsed.note,
      staffId,
    });
  }

  private async forfeitPayment(
    target: IReservationPaymentTarget,
    body: unknown,
    staffId: string,
  ): Promise<ReservationPaymentView> {
    const parsed = ForfeitReservationPaymentSchema.parse(body ?? {});
    return await this.paymentService.forfeit({
      reservationId: target.reservationId,
      kind: target.kind,
      note: blankToNull(parsed.note),
      staffId,
    });
  }
}
