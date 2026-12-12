import { Body, Controller, Headers, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  ConfirmWholeBarSchema,
  ReservationSchema,
  UuidSchema,
  WholeBarWriteSchema,
  type Reservation,
  type WholeBarWrite,
} from '@bar/contracts';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { requireUuid, staffAccess } from '../../../../common/http/http-input.js';
import { idempotencyKey } from '../../../../common/idempotency/idempotency-key.js';
import { IdempotencyService } from '../../../../common/idempotency/idempotency.service.js';
import { requestHash } from '../../../../common/idempotency/request-hash.js';
import { ApiEnvelopedCreated, ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { WholeBarReservationService } from '../../application/whole-bar-reservation.service.js';

const SCOPE = 'reservation-whole-bar-create';
const NOT_FOUND = 'ไม่พบการจอง';
const NIGHT_RULE =
  'Any booked / arrived booking overlapping [startsAt, endsAt] → 409 RESERVATION_CONFLICT with ' +
  'data.overlapping (id, guestName, startsAt, seat labels); a published ticketed event in the window → ' +
  '409 RESERVATION_CONFLICT with data.overlapping [] (I-1, PS6).';
const ROW_RULE =
  'A seat booking or an unknown id → 404. A row that is not booked → 409 RESERVATION_NOT_OPEN, ' +
  'data.reason not_pending.';

@ApiTags('reservations')
@Controller('reservations/whole-bar')
export class WholeBarReservationsController {
  public constructor(
    private readonly wholeBarService: WholeBarReservationService,
    private readonly idempotencyService: IdempotencyService,
  ) {}

  @Post()
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Book the whole bar (owner entry)',
    description:
      `${staffAccess('event:manage')} Status booked, source staff, no seats; at most 24 h. Optional ` +
      `Idempotency-Key (DR-017): a replay returns the same booking. ${NIGHT_RULE}`,
  })
  @ApiHeader({ name: 'Idempotency-Key', required: false, schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(WholeBarWriteSchema) })
  @ApiEnvelopedCreated(ReservationSchema)
  public async create(
    @Body() body: unknown,
    @Headers('idempotency-key') header: string | undefined,
  ): Promise<Reservation> {
    const parsed = WholeBarWriteSchema.parse(body);
    const key = idempotencyKey(header);
    const hash = requestHash(parsed);
    const gate = await this.idempotencyService.begin<Reservation>({ scope: SCOPE, key, hash });
    if (gate.kind === 'replay') return gate.body;
    return await this.createNew(parsed, key, hash);
  }

  @Patch(':id')
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Edit a whole-bar booking (whole form)',
    description: `${staffAccess('event:manage')} The row itself is left out of the overlap check. ${NIGHT_RULE} ${ROW_RULE}`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(WholeBarWriteSchema) })
  @ApiEnvelopedOk(ReservationSchema)
  public async update(@Param('id') id: string, @Body() body: unknown): Promise<Reservation> {
    const parsed = WholeBarWriteSchema.parse(body);
    return await this.wholeBarService.update(requireUuid(id, NOT_FOUND), parsed);
  }

  @Post(':id/confirm')
  @HttpCode(200)
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Confirm a guest whole-bar request: set the fee and the deposit',
    description:
      `${staffAccess('event:manage')} requested → booked over the row's own window. feeAmount and depositAmount ` +
      'are both required; each above 0.00 writes a pending reservation_payment row (promptpay), 0.00 writes ' +
      'none. A private event (งานส่วนตัว, published) appears on the calendar. A seat request or an unknown id ' +
      '→ 404; a row that is not requested → 409 RESERVATION_NOT_OPEN, data.reason not_pending (also on a ' +
      `retry). ${NIGHT_RULE}`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(ConfirmWholeBarSchema) })
  @ApiEnvelopedOk(ReservationSchema)
  public async confirm(@Param('id') id: string, @Body() body: unknown): Promise<Reservation> {
    const parsed = ConfirmWholeBarSchema.parse(body);
    return await this.wholeBarService.confirm(requireUuid(id, NOT_FOUND), parsed);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Cancel a whole-bar booking',
    description: `${staffAccess('event:manage')} ${ROW_RULE}`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiEnvelopedOk(ReservationSchema)
  public async cancel(@Param('id') id: string): Promise<Reservation> {
    return await this.wholeBarService.cancel(requireUuid(id, NOT_FOUND));
  }

  private async createNew(parsed: WholeBarWrite, key: string | null, hash: string): Promise<Reservation> {
    try {
      const reservation = await this.wholeBarService.create(parsed);
      await this.idempotencyService.finish({ scope: SCOPE, key, hash, body: reservation });
      return reservation;
    } catch (error) {
      await this.idempotencyService.cancel(SCOPE, key);
      throw error;
    }
  }
}
