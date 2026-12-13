import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogService } from '../../common/audit/audit-log.service.js';
import { Clock } from '../../common/clock.js';
import { IdempotencyService } from '../../common/idempotency/idempotency.service.js';
import { StorageModule } from '../../common/storage/storage.module.js';
import { SystemClock } from '../../common/system-clock.js';
import { TurnstileConfigModule } from '../../providers/config/turnstile/config.module.js';
import { RedisModule } from '../../providers/redis/redis.module.js';
import { PaymentModule } from '../payment/payment.module.js';
import { VenueModule } from '../venue/venue.module.js';
import { ETicketService } from './application/e-ticket.service.js';
import { EventCategoryService } from './application/event-category.service.js';
import { EventPhotoService } from './application/event-photo.service.js';
import { EventReportService } from './application/event-report.service.js';
import { EventService } from './application/event.service.js';
import { PhonePurgeService } from './application/phone-purge.service.js';
import { PublicEventsService } from './application/public-events.service.js';
import { PublicRateLimit } from './application/public-rate-limit.js';
import { ReservationConfirmService } from './application/reservation-confirm.service.js';
import { ReservationPaymentService } from './application/reservation-payment.service.js';
import { ReservationSlipCompleter } from './application/reservation-slip-completer.js';
import { ReservationSlipService } from './application/reservation-slip.service.js';
import { ReservationRequestWriter } from './application/reservation-request-writer.js';
import { ReservationRequestService } from './application/reservation-request.service.js';
import { ReservationService } from './application/reservation.service.js';
import { TicketDoorService } from './application/ticket-door.service.js';
import { TicketHoldSettler } from './application/ticket-hold-settler.js';
import { TicketHoldWriter } from './application/ticket-hold-writer.js';
import { TicketHoldService } from './application/ticket-hold.service.js';
import { TicketIssueWriter } from './application/ticket-issue-writer.js';
import { TicketIssuer } from './application/ticket-issuer.js';
import { TicketReportService } from './application/ticket-report.service.js';
import { TicketSlipService } from './application/ticket-slip.service.js';
import { VenueProfileService } from './application/venue-profile.service.js';
import { WholeBarReservationService } from './application/whole-bar-reservation.service.js';
import { IEventCategoryRepository } from './domain/ports/event-category.repository.port.js';
import { IEventReportQueries } from './domain/ports/event-report.queries.port.js';
import { IEventRepository } from './domain/ports/event.repository.port.js';
import { IPromptPayQr } from './domain/ports/promptpay-qr.port.js';
import { IPublicEventsReader } from './domain/ports/public-events.reader.port.js';
import { IReservationPaymentRepository } from './domain/ports/reservation-payment.repository.port.js';
import { IReservationNightLock } from './domain/ports/reservation-night-lock.port.js';
import { IReservationRepository } from './domain/ports/reservation.repository.port.js';
import { ITicketHoldRepository } from './domain/ports/ticket-hold.repository.port.js';
import { ITicketReportQueries } from './domain/ports/ticket-report.queries.port.js';
import { ITicketRepository } from './domain/ports/ticket.repository.port.js';
import { IVenueBookingSettings } from './domain/ports/venue-booking-settings.port.js';
import { ITurnstileVerifier } from './domain/ports/turnstile-verifier.port.js';
import { IVenueProfileRepository } from './domain/ports/venue-profile.repository.port.js';
import { IVisitOpener } from './domain/ports/visit-opener.port.js';
import { EventCategoriesController } from './infrastructure/http/event-categories.controller.js';
import { EventsController } from './infrastructure/http/events.controller.js';
import { PublicController } from './infrastructure/http/public.controller.js';
import { PublicRateLimitGuard } from './infrastructure/http/public-rate-limit.guard.js';
import { PublicRequestsController } from './infrastructure/http/public-requests.controller.js';
import { PublicTicketsController } from './infrastructure/http/public-tickets.controller.js';
import { ReservationPaymentsController } from './infrastructure/http/reservation-payments.controller.js';
import { ReservationsController } from './infrastructure/http/reservations.controller.js';
import { TicketDoorController } from './infrastructure/http/ticket-door.controller.js';
import { VenueProfileController } from './infrastructure/http/venue-profile.controller.js';
import { WholeBarReservationsController } from './infrastructure/http/whole-bar-reservations.controller.js';
import { PromptPayQrAdapter } from './infrastructure/payment/promptpay-qr.adapter.js';
import { EventCategoryTypeormRepository } from './infrastructure/persistence/event-category.typeorm-repository.js';
import { EventTypeormRepository } from './infrastructure/persistence/event.typeorm-repository.js';
import { eventsEntities } from './infrastructure/persistence/events.entities.js';
import { EventReportTypeormQueries } from './infrastructure/persistence/event-report.typeorm-queries.js';
import { PublicEventsQuery } from './infrastructure/persistence/public-events.query.js';
import { ReservationPaymentTypeormRepository } from './infrastructure/persistence/reservation-payment.typeorm-repository.js';
import { ReservationNightLockTypeorm } from './infrastructure/persistence/reservation-night-lock.typeorm.js';
import { ReservationTypeormRepository } from './infrastructure/persistence/reservation.typeorm-repository.js';
import { TicketHoldTypeormRepository } from './infrastructure/persistence/ticket-hold.typeorm-repository.js';
import { TicketReportTypeormQueries } from './infrastructure/persistence/ticket-report.typeorm-queries.js';
import { TicketTypeormRepository } from './infrastructure/persistence/ticket.typeorm-repository.js';
import { VenueProfileTypeormRepository } from './infrastructure/persistence/venue-profile.typeorm-repository.js';
import { CloudflareTurnstileVerifier } from './infrastructure/turnstile/cloudflare-turnstile.verifier.js';
import { PhonePurgeProcessor } from './infrastructure/queue/phone-purge.processor.js';
import { PHONE_PURGE_QUEUE } from './infrastructure/queue/phone-purge.queue.js';
import { PhonePurgeScheduler } from './infrastructure/queue/phone-purge.scheduler.js';
import { VenueBookingSettingsAdapter } from './infrastructure/venue/venue-booking-settings.adapter.js';
import { VisitOpenerAdapter } from './infrastructure/venue/visit-opener.adapter.js';

@Module({
  // VenueModule: VenueSettingsService owns the venue booking settings (P-9); VisitService opens arrive visits (BRIEF-100 P-8).
  imports: [
    TypeOrmModule.forFeature(eventsEntities),
    BullModule.registerQueue({ name: PHONE_PURGE_QUEUE }),
    RedisModule,
    StorageModule,
    VenueModule,
    PaymentModule,
    TurnstileConfigModule,
  ],
  controllers: [
    EventCategoriesController,
    EventsController,
    VenueProfileController,
    PublicController,
    PublicRequestsController,
    PublicTicketsController,
    WholeBarReservationsController,
    ReservationsController,
    ReservationPaymentsController,
    TicketDoorController,
  ],
  providers: [
    { provide: IEventCategoryRepository, useClass: EventCategoryTypeormRepository },
    { provide: IEventRepository, useClass: EventTypeormRepository },
    { provide: IVenueProfileRepository, useClass: VenueProfileTypeormRepository },
    { provide: IPublicEventsReader, useClass: PublicEventsQuery },
    { provide: IEventReportQueries, useClass: EventReportTypeormQueries },
    { provide: IReservationNightLock, useClass: ReservationNightLockTypeorm },
    { provide: IReservationRepository, useClass: ReservationTypeormRepository },
    { provide: IReservationPaymentRepository, useClass: ReservationPaymentTypeormRepository },
    { provide: ITicketHoldRepository, useClass: TicketHoldTypeormRepository },
    { provide: ITicketRepository, useClass: TicketTypeormRepository },
    { provide: ITicketReportQueries, useClass: TicketReportTypeormQueries },
    { provide: IPromptPayQr, useClass: PromptPayQrAdapter },
    { provide: IVenueBookingSettings, useClass: VenueBookingSettingsAdapter },
    { provide: IVisitOpener, useClass: VisitOpenerAdapter },
    { provide: ITurnstileVerifier, useClass: CloudflareTurnstileVerifier },
    { provide: Clock, useClass: SystemClock },
    AuditLogService,
    IdempotencyService,
    EventPhotoService,
    EventCategoryService,
    EventService,
    EventReportService,
    VenueProfileService,
    PublicEventsService,
    PublicRateLimit,
    PublicRateLimitGuard,
    ReservationService,
    ReservationConfirmService,
    ReservationPaymentService,
    ReservationSlipCompleter,
    ReservationSlipService,
    WholeBarReservationService,
    ReservationRequestWriter,
    ReservationRequestService,
    TicketHoldWriter,
    TicketHoldService,
    TicketIssuer,
    TicketHoldSettler,
    TicketIssueWriter,
    TicketSlipService,
    ETicketService,
    TicketDoorService,
    TicketReportService,
    PhonePurgeService,
    PhonePurgeProcessor,
    PhonePurgeScheduler,
  ],
})
export class EventsModule {}
