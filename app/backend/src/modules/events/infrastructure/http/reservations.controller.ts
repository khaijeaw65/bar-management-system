import { Body, Controller, Get, Headers, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  ConfirmSeatRequestSchema,
  IsoDateTimeSchema,
  ReservationArriveResultSchema,
  ReservationArriveSchema,
  ReservationExtendSchema,
  ReservationListQuerySchema,
  ReservationListSchema,
  ReservationSchema,
  ReservationSeatsWriteSchema,
  UuidSchema,
  type Reservation,
  type ReservationArriveResult,
  type ReservationList,
  type ReservationSeatsWrite,
} from '@bar/contracts';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { CurrentUserPayload } from '../../../../common/decorators/current-user.types.js';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { requireUuid, staffAccess } from '../../../../common/http/http-input.js';
import { idempotencyKey } from '../../../../common/idempotency/idempotency-key.js';
import { IdempotencyService } from '../../../../common/idempotency/idempotency.service.js';
import { requestHash } from '../../../../common/idempotency/request-hash.js';
import { ApiEnvelopedCreated, ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { ReservationConfirmService } from '../../application/reservation-confirm.service.js';
import { ReservationService } from '../../application/reservation.service.js';

const SCOPE = 'reservation-create';
const NOT_FOUND = 'ไม่พบการจอง';
const SEATS_RULE =
  'Seats must be known and active (else 400). A confirmed (booked / arrived) whole bar overlapping ' +
  '[startsAt, releaseAt ?? startsAt] → 409 RESERVATION_CONFLICT, data null (I-1).';
const REQUEST_RULE =
  'Only a requested row: anything else → 409 RESERVATION_NOT_OPEN, data.reason not_pending (also on a retry); ' +
  'an unknown id → 404.';
const ROW_RULE =
  'A whole-bar row → 409 INVALID_STATE_TRANSITION (owner routes). A row that is not booked → ' +
  '409 RESERVATION_NOT_OPEN, data.reason not_pending.';

@ApiTags('reservations')
@Controller('reservations')
export class ReservationsController {
  public constructor(
    private readonly reservationService: ReservationService,
    private readonly confirmService: ReservationConfirmService,
    private readonly idempotencyService: IdempotencyService,
  ) {}

  @Get()
  @RequirePermissions('reservation:write')
  @ApiOperation({
    summary: 'Bookings starting in [from, to)',
    description:
      `${staffAccess('reservation:write')} Every status and scope, ordered by startsAt then id, max 500. ` +
      'to > from, at most 31 days. depositStatus / depositAmount and feeStatus / feeAmount come from ' +
      'reservation_payment, null without one (PS7, BRIEF-105 P-7).',
  })
  @ApiQuery({ name: 'from', required: true, schema: zodToOpenApi(IsoDateTimeSchema) })
  @ApiQuery({ name: 'to', required: true, schema: zodToOpenApi(IsoDateTimeSchema) })
  @ApiEnvelopedOk(ReservationListSchema)
  public async list(@Query() query: unknown): Promise<ReservationList> {
    return await this.reservationService.list(ReservationListQuerySchema.parse(query));
  }

  @Post()
  @RequirePermissions('reservation:write')
  @ApiOperation({
    summary: 'Book seats for a guest (staff entry)',
    description:
      `${staffAccess('reservation:write')} Status booked, source staff. Optional Idempotency-Key (DR-017): ` +
      `a replay returns the same booking. ${SEATS_RULE}`,
  })
  @ApiHeader({ name: 'Idempotency-Key', required: false, schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(ReservationSeatsWriteSchema) })
  @ApiEnvelopedCreated(ReservationSchema)
  public async create(
    @Body() body: unknown,
    @Headers('idempotency-key') header: string | undefined,
  ): Promise<Reservation> {
    const parsed = ReservationSeatsWriteSchema.parse(body);
    const key = idempotencyKey(header);
    const hash = requestHash(parsed);
    const gate = await this.idempotencyService.begin<Reservation>({ scope: SCOPE, key, hash });
    if (gate.kind === 'replay') return gate.body;
    return await this.createNew(parsed, key, hash);
  }

  @Patch(':id')
  @RequirePermissions('reservation:write')
  @ApiOperation({
    summary: 'Edit a seat booking (whole form)',
    description: `${staffAccess('reservation:write')} The seat set is replaced. ${SEATS_RULE} ${ROW_RULE}`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(ReservationSeatsWriteSchema) })
  @ApiEnvelopedOk(ReservationSchema)
  public async update(@Param('id') id: string, @Body() body: unknown): Promise<Reservation> {
    const parsed = ReservationSeatsWriteSchema.parse(body);
    return await this.reservationService.update(requireUuid(id, NOT_FOUND), parsed);
  }

  @Post(':id/confirm')
  @HttpCode(200)
  @RequirePermissions('reservation:write')
  @ApiOperation({
    summary: 'Confirm a guest seat request: pick the tables, release time and deposit',
    description:
      `${staffAccess('reservation:write')} requested → booked with the chosen seats. depositAmount above 0.00 ` +
      'writes one pending reservation_payment row (kind deposit, method promptpay); 0.00 writes none. ' +
      'releaseAt must be after startsAt and at most 12 h after it, else 400. A whole-bar request → 409 ' +
      `INVALID_STATE_TRANSITION. ${REQUEST_RULE} ${SEATS_RULE}`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(ConfirmSeatRequestSchema) })
  @ApiEnvelopedOk(ReservationSchema)
  public async confirm(@Param('id') id: string, @Body() body: unknown): Promise<Reservation> {
    const parsed = ConfirmSeatRequestSchema.parse(body);
    return await this.confirmService.confirm(requireUuid(id, NOT_FOUND), parsed);
  }

  @Post(':id/decline')
  @HttpCode(200)
  @RequirePermissions('reservation:write')
  @ApiOperation({
    summary: 'Decline a guest request (seat or whole bar)',
    description:
      `${staffAccess('reservation:write')} requested → declined. Status only: no money, no event, the guest's ` +
      `phone and its purge date stay. Staff tell the guest by chat. ${REQUEST_RULE}`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiEnvelopedOk(ReservationSchema)
  public async decline(@Param('id') id: string): Promise<Reservation> {
    return await this.confirmService.decline(requireUuid(id, NOT_FOUND));
  }

  @Post(':id/extend')
  @HttpCode(200)
  @RequirePermissions('reservation:write')
  @ApiOperation({
    summary: 'Push the release time back',
    description:
      `${staffAccess('reservation:write')} Adds 15 / 30 / 60 minutes to releaseAt (or to startsAt when there is ` +
      'none). Past startsAt + 12 h → 400. Not repeat-safe: a retry adds the minutes again. ' +
      `${SEATS_RULE} ${ROW_RULE}`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(ReservationExtendSchema) })
  @ApiEnvelopedOk(ReservationSchema)
  public async extend(@Param('id') id: string, @Body() body: unknown): Promise<Reservation> {
    const parsed = ReservationExtendSchema.parse(body);
    return await this.reservationService.extend(requireUuid(id, NOT_FOUND), parsed.minutes);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @RequirePermissions('reservation:write')
  @ApiOperation({
    summary: 'Cancel a seat booking (also no-show)',
    description: `${staffAccess('reservation:write')} ${ROW_RULE}`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiEnvelopedOk(ReservationSchema)
  public async cancel(@Param('id') id: string): Promise<Reservation> {
    return await this.reservationService.cancel(requireUuid(id, NOT_FOUND));
  }

  @Post(':id/arrive')
  @HttpCode(200)
  @RequirePermissions('reservation:write')
  @ApiOperation({
    summary: 'Guest arrived: open the seat with the guest name',
    description:
      `${staffAccess('reservation:write')} Seat bookings and whole bars alike. One transaction: a visit opens on ` +
      'tableSeatId (opened via pos, guestLabel = guest name) and the booking becomes arrived; visit.opened is ' +
      'emitted after commit. A seat outside the booking (seat bookings) or no longer active → 400; a seat with ' +
      'a live visit → 409 SEAT_IN_USE (nothing written). A row that is not booked → 409 RESERVATION_NOT_OPEN, ' +
      'data.reason not_pending (also on a retry).',
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(ReservationArriveSchema) })
  @ApiEnvelopedOk(ReservationArriveResultSchema)
  public async arrive(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: CurrentUserPayload,
  ): Promise<ReservationArriveResult> {
    const parsed = ReservationArriveSchema.parse(body);
    const arrival = { tableSeatId: parsed.tableSeatId, staffId: user.sub };
    return await this.reservationService.arrive(requireUuid(id, NOT_FOUND), arrival);
  }

  private async createNew(parsed: ReservationSeatsWrite, key: string | null, hash: string): Promise<Reservation> {
    try {
      const reservation = await this.reservationService.create(parsed);
      await this.idempotencyService.finish({ scope: SCOPE, key, hash, body: reservation });
      return reservation;
    } catch (error) {
      await this.idempotencyService.cancel(SCOPE, key);
      throw error;
    }
  }
}
