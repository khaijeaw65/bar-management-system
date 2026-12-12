import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogService } from '../../common/audit/audit-log.service.js';
import { Clock } from '../../common/clock.js';
import { SystemClock } from '../../common/system-clock.js';
import { IamModule } from '../iam/iam.module.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { PaymentModule } from '../payment/payment.module.js';
import { VenueModule } from '../venue/venue.module.js';
import { ShiftCheckService } from './application/shift-check.service.js';
import { ShiftReadService } from './application/shift-read.service.js';
import { ShiftRestockService } from './application/shift-restock.service.js';
import { ShiftSummaryQuery } from './application/shift-summary.query.js';
import { ShiftService } from './application/shift.service.js';
import { IShiftRepository } from './domain/ports/shift.repository.port.js';
import { ShiftsController } from './infrastructure/http/shifts.controller.js';
import { ShiftPaymentCheckEntity } from './infrastructure/persistence/shift-payment-check.entity.js';
import { ShiftEntity } from './infrastructure/persistence/shift.entity.js';
import { ShiftTypeormRepository } from './infrastructure/persistence/shift.typeorm-repository.js';

/** Shift close + reconciliation (features/shift-cash-close S①). Reads money, never writes `payment`. */
@Module({
  imports: [TypeOrmModule.forFeature([ShiftEntity, ShiftPaymentCheckEntity]), PaymentModule, VenueModule, IamModule, InventoryModule],
  controllers: [ShiftsController],
  providers: [
    { provide: IShiftRepository, useClass: ShiftTypeormRepository },
    { provide: Clock, useClass: SystemClock },
    AuditLogService,
    ShiftSummaryQuery,
    ShiftService,
    ShiftCheckService,
    ShiftReadService,
    ShiftRestockService,
  ],
})
export class ShiftModule {}
