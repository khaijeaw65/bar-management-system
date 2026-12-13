import { Module, forwardRef } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Clock } from '../../common/clock.js';
import { IdempotencyService } from '../../common/idempotency/idempotency.service.js';
import { SystemClock } from '../../common/system-clock.js';
import { AuditLogService } from '../../common/audit/audit-log.service.js';
import { EasySlipConfigModule } from '../../providers/config/easyslip/config.module.js';
import { PaymentConfigModule } from '../../providers/config/payment/config.module.js';
import { IamModule } from '../iam/iam.module.js';
import { OrderModule } from '../order/order.module.js';
import { VenueModule } from '../venue/venue.module.js';
import { BillService } from './application/bill.service.js';
import { DepositCheckout } from './application/deposit-checkout.js';
import { PaymentGuard } from './application/payment-guard.js';
import { PaymentService } from './application/payment.service.js';
import { PaymentWindowQuery } from './application/payment-window.query.js';
import { PAYMENT_EXPIRY_QUEUE } from './application/payment.types.js';
import { PaymentRepository } from './domain/ports/payment.repository.port.js';
import { ISlipLedger } from './domain/ports/slip-ledger.port.js';
import { SlipVerifier } from './domain/ports/slip-verifier.port.js';
import { IVisitDeposit } from './domain/ports/visit-deposit.port.js';
import { EasySlipSlipVerifier } from './infrastructure/easyslip/easyslip-slip-verifier.js';
import { PaymentsController } from './infrastructure/http/payments.controller.js';
import { PaymentOrderLink } from './infrastructure/persistence/payment-order.entity.js';
import { Payment } from './infrastructure/persistence/payment.entity.js';
import { PaymentTypeormRepository } from './infrastructure/persistence/payment.typeorm-repository.js';
import { SlipLedgerTypeormRepository } from './infrastructure/persistence/slip-ledger.typeorm-repository.js';
import { VisitDepositTypeormAdapter } from './infrastructure/persistence/visit-deposit.typeorm-adapter.js';
import { PaymentExpiryProcessor } from './infrastructure/queue/payment-expiry.processor.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Payment, PaymentOrderLink]),
    BullModule.registerQueue({ name: PAYMENT_EXPIRY_QUEUE }),
    PaymentConfigModule,
    EasySlipConfigModule,
    forwardRef(() => VenueModule),
    forwardRef(() => OrderModule),
    IamModule,
  ],
  controllers: [PaymentsController],
  providers: [
    PaymentTypeormRepository,
    { provide: PaymentRepository, useExisting: PaymentTypeormRepository },
    SlipLedgerTypeormRepository,
    { provide: ISlipLedger, useExisting: SlipLedgerTypeormRepository },
    VisitDepositTypeormAdapter,
    { provide: IVisitDeposit, useExisting: VisitDepositTypeormAdapter },
    { provide: Clock, useClass: SystemClock },
    IdempotencyService,
    BillService,
    DepositCheckout,
    PaymentGuard,
    PaymentService,
    PaymentWindowQuery,
    PaymentExpiryProcessor,
    AuditLogService,
    EasySlipSlipVerifier,
    { provide: SlipVerifier, useExisting: EasySlipSlipVerifier },
  ],
  exports: [BillService, PaymentGuard, PaymentService, PaymentWindowQuery, SlipVerifier, ISlipLedger],
})
export class PaymentModule {}
