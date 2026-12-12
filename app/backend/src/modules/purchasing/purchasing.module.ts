import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Clock } from '../../common/clock.js';
import { IdempotencyService } from '../../common/idempotency/idempotency.service.js';
import { StorageModule } from '../../common/storage/storage.module.js';
import { SystemClock } from '../../common/system-clock.js';
import { IamModule } from '../iam/iam.module.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { VenueModule } from '../venue/venue.module.js';
import { PoMessageContextService } from './application/po-message-context.service.js';
import { PurchaseOrderService } from './application/purchase-order.service.js';
import { ReceiptAdminService } from './application/receipt-admin.service.js';
import { ReceiptCanceller } from './application/receipt-canceller.service.js';
import { ReceiptPhotoService } from './application/receipt-photo.service.js';
import { ReceiptRecorder } from './application/receipt-recorder.service.js';
import { ReceiptService } from './application/receipt.service.js';
import { ReorderService } from './application/reorder.service.js';
import { SupplierService } from './application/supplier.service.js';
import { IPoItemReader } from './domain/ports/po-item.reader.port.js';
import { IPurchaseOrderQuery } from './domain/ports/purchase-order.query.port.js';
import { IPurchaseOrderRepository } from './domain/ports/purchase-order.repository.port.js';
import { IReceiptQuery } from './domain/ports/receipt.query.port.js';
import { IReceiptRepository } from './domain/ports/receipt.repository.port.js';
import { IReorderQuery } from './domain/ports/reorder.query.port.js';
import { ISupplierRepository } from './domain/ports/supplier.repository.port.js';
import { PurchaseOrdersController } from './infrastructure/http/purchase-orders.controller.js';
import { ReceiptsController } from './infrastructure/http/receipts.controller.js';
import { ReorderController } from './infrastructure/http/reorder.controller.js';
import { SuppliersController } from './infrastructure/http/suppliers.controller.js';
import { PoItemTypeormReader } from './infrastructure/persistence/po-item.typeorm-reader.js';
import { PurchaseOrderTypeormQuery } from './infrastructure/persistence/purchase-order.typeorm-query.js';
import { PurchaseOrderTypeormRepository } from './infrastructure/persistence/purchase-order.typeorm-repository.js';
import { purchasingEntities } from './infrastructure/persistence/purchasing.entities.js';
import { ReceiptTypeormQuery } from './infrastructure/persistence/receipt.typeorm-query.js';
import { ReceiptTypeormRepository } from './infrastructure/persistence/receipt.typeorm-repository.js';
import { ReorderTypeormQuery } from './infrastructure/persistence/reorder.typeorm-query.js';
import { SupplierTypeormRepository } from './infrastructure/persistence/supplier.typeorm-repository.js';

@Module({
  imports: [TypeOrmModule.forFeature(purchasingEntities), VenueModule, IamModule, InventoryModule, StorageModule],
  controllers: [SuppliersController, PurchaseOrdersController, ReceiptsController, ReorderController],
  providers: [
    { provide: ISupplierRepository, useClass: SupplierTypeormRepository },
    { provide: IPurchaseOrderRepository, useClass: PurchaseOrderTypeormRepository },
    { provide: IPurchaseOrderQuery, useClass: PurchaseOrderTypeormQuery },
    { provide: IPoItemReader, useClass: PoItemTypeormReader },
    { provide: IReceiptRepository, useClass: ReceiptTypeormRepository },
    { provide: IReceiptQuery, useClass: ReceiptTypeormQuery },
    { provide: IReorderQuery, useClass: ReorderTypeormQuery },
    { provide: Clock, useClass: SystemClock },
    IdempotencyService,
    PoMessageContextService,
    SupplierService,
    PurchaseOrderService,
    ReorderService,
    ReceiptPhotoService,
    ReceiptRecorder,
    ReceiptService,
    ReceiptCanceller,
    ReceiptAdminService,
  ],
})
export class PurchasingModule {}
