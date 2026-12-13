import type { OpenAPIObject } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import { buildOpenApiDocument } from '../dist/common/openapi/document.js';
import { AuthController } from '../dist/modules/auth/infrastructure/http/auth.controller.js';
import { AuthService } from '../dist/modules/auth/application/auth.service.js';
import { CustomerCallService } from '../dist/modules/customer/application/customer-call.service.js';
import { CustomerOrderService } from '../dist/modules/customer/application/customer-order.service.js';
import { CustomerTabService } from '../dist/modules/customer/application/customer-tab.service.js';
import { CustomerPaymentService } from '../dist/modules/customer/application/customer-payment.service.js';
import { CustomerTabGateway } from '../dist/modules/customer/application/customer-tab-gateway.js';
import { CustomerMenuService } from '../dist/modules/customer/application/customer-menu.service.js';
import { GuestSessionService } from '../dist/modules/customer/application/guest-session.service.js';
import { CustomerOrderController } from '../dist/modules/customer/infrastructure/http/customer-order.controller.js';
import { CustomerPaymentController } from '../dist/modules/customer/infrastructure/http/customer-payment.controller.js';
import { CustomerMenuController } from '../dist/modules/customer/infrastructure/http/customer-menu.controller.js';
import { CustomerScanController } from '../dist/modules/customer/infrastructure/http/customer-qr.controller.js';
import { CustomerSessionController } from '../dist/modules/customer/infrastructure/http/customer-session.controller.js';
import { IamAdminService } from '../dist/modules/iam/application/iam-admin.service.js';
import { StaffAdminService } from '../dist/modules/iam/application/staff-admin.service.js';
import { StaffPinService } from '../dist/modules/iam/application/staff-pin.service.js';
import { AccessRequestsController } from '../dist/modules/iam/infrastructure/http/access-requests.controller.js';
import { PermissionCatalogController } from '../dist/modules/iam/infrastructure/http/iam-admin.controller.js';
import { PoliciesController } from '../dist/modules/iam/infrastructure/http/policies.controller.js';
import { StaffGroupsController } from '../dist/modules/iam/infrastructure/http/staff-groups.controller.js';
import { StaffController } from '../dist/modules/iam/infrastructure/http/staff.controller.js';
import { MeController } from '../dist/modules/iam/infrastructure/http/me.controller.js';
import { PermissionResolver } from '../dist/modules/iam/application/permission-resolver.service.js';
import { HealthController } from '../dist/modules/health/health.controller.js';
import { HealthService } from '../dist/modules/health/health.service.js';
import { MenuCatalogService } from '../dist/modules/menu/application/menu-catalog.service.js';
import { MenuRecipeQuery } from '../dist/modules/menu/application/menu-recipe.query.js';
import { MenuWriteService } from '../dist/modules/menu/application/menu-write.service.js';
import { ModifierGroupService } from '../dist/modules/menu/application/modifier-group.service.js';
import { MenuItemWriteController } from '../dist/modules/menu/infrastructure/http/menu-item-write.controller.js';
import { MenuController } from '../dist/modules/menu/infrastructure/http/menu.controller.js';
import { ModifierGroupController } from '../dist/modules/menu/infrastructure/http/modifier-group.controller.js';
import { IdempotencyService } from '../dist/common/idempotency/idempotency.service.js';
import { RecipeService } from '../dist/modules/inventory/application/recipe.service.js';
import { StockItemService } from '../dist/modules/inventory/application/stock-item.service.js';
import { ContainerOpenService } from '../dist/modules/inventory/application/container-open.service.js';
import { ContainerUndoService } from '../dist/modules/inventory/application/container-undo.service.js';
import { LossExplanationService } from '../dist/modules/inventory/application/loss-explanation.service.js';
import { StockAdjustmentService } from '../dist/modules/inventory/application/stock-adjustment.service.js';
import { StockHistoryQuery } from '../dist/modules/inventory/application/stock-history.query.js';
import { StockCountService } from '../dist/modules/inventory/application/stock-count.service.js';
import { StockLossReport } from '../dist/modules/inventory/application/stock-loss.query.js';
import { StockOverrideReviewService } from '../dist/modules/inventory/application/stock-override-review.service.js';
import { ContainerOpensController } from '../dist/modules/inventory/infrastructure/http/container-opens.controller.js';
import { RecipesController } from '../dist/modules/inventory/infrastructure/http/recipes.controller.js';
import { StockAdjustmentsController } from '../dist/modules/inventory/infrastructure/http/stock-adjustments.controller.js';
import { StockLossController } from '../dist/modules/inventory/infrastructure/http/stock-loss.controller.js';
import { StockTransactionsController } from '../dist/modules/inventory/infrastructure/http/stock-transactions.controller.js';
import { StockCountsController } from '../dist/modules/inventory/infrastructure/http/stock-counts.controller.js';
import { StockOverrideReviewController } from '../dist/modules/inventory/infrastructure/http/stock-override-review.controller.js';
import { StockItemsController } from '../dist/modules/inventory/infrastructure/http/stock-items.controller.js';
import { PurchaseOrderService } from '../dist/modules/purchasing/application/purchase-order.service.js';
import { ReceiptAdminService } from '../dist/modules/purchasing/application/receipt-admin.service.js';
import { ReceiptService } from '../dist/modules/purchasing/application/receipt.service.js';
import { ReorderService } from '../dist/modules/purchasing/application/reorder.service.js';
import { SupplierService } from '../dist/modules/purchasing/application/supplier.service.js';
import { PurchaseOrdersController } from '../dist/modules/purchasing/infrastructure/http/purchase-orders.controller.js';
import { ReceiptsController } from '../dist/modules/purchasing/infrastructure/http/receipts.controller.js';
import { ReorderController } from '../dist/modules/purchasing/infrastructure/http/reorder.controller.js';
import { SuppliersController } from '../dist/modules/purchasing/infrastructure/http/suppliers.controller.js';
import { EventCategoryService } from '../dist/modules/events/application/event-category.service.js';
import { EventReportService } from '../dist/modules/events/application/event-report.service.js';
import { EventService } from '../dist/modules/events/application/event.service.js';
import { PublicEventsService } from '../dist/modules/events/application/public-events.service.js';
import { PublicRateLimit } from '../dist/modules/events/application/public-rate-limit.js';
import { ReservationConfirmService } from '../dist/modules/events/application/reservation-confirm.service.js';
import { ReservationPaymentService } from '../dist/modules/events/application/reservation-payment.service.js';
import { ReservationService } from '../dist/modules/events/application/reservation.service.js';
import { ReservationSlipService } from '../dist/modules/events/application/reservation-slip.service.js';
import { WholeBarReservationService } from '../dist/modules/events/application/whole-bar-reservation.service.js';
import { VenueProfileService } from '../dist/modules/events/application/venue-profile.service.js';
import { EventCategoriesController } from '../dist/modules/events/infrastructure/http/event-categories.controller.js';
import { ExpenseCategoryService } from '../dist/modules/finance/application/expense-category.service.js';
import { ExpenseService } from '../dist/modules/finance/application/expense.service.js';
import { RecurringExpenseService } from '../dist/modules/finance/application/recurring-expense.service.js';
import { PnlService } from '../dist/modules/finance/application/pnl.service.js';
import { ExpenseCategoriesController } from '../dist/modules/finance/infrastructure/http/expense-categories.controller.js';
import { ExpensesController } from '../dist/modules/finance/infrastructure/http/expenses.controller.js';
import { RecurringExpensesController } from '../dist/modules/finance/infrastructure/http/recurring-expenses.controller.js';
import { PnlController } from '../dist/modules/finance/infrastructure/http/pnl.controller.js';
import { EventsController } from '../dist/modules/events/infrastructure/http/events.controller.js';
import { PublicController } from '../dist/modules/events/infrastructure/http/public.controller.js';
import { PublicRequestsController } from '../dist/modules/events/infrastructure/http/public-requests.controller.js';
import { ReservationRequestService } from '../dist/modules/events/application/reservation-request.service.js';
import { PublicTicketsController } from '../dist/modules/events/infrastructure/http/public-tickets.controller.js';
import { TicketHoldService } from '../dist/modules/events/application/ticket-hold.service.js';
import { TicketSlipService } from '../dist/modules/events/application/ticket-slip.service.js';
import { ETicketService } from '../dist/modules/events/application/e-ticket.service.js';
import { TicketDoorService } from '../dist/modules/events/application/ticket-door.service.js';
import { TicketReportService } from '../dist/modules/events/application/ticket-report.service.js';
import { TicketDoorController } from '../dist/modules/events/infrastructure/http/ticket-door.controller.js';
import { ReservationPaymentsController } from '../dist/modules/events/infrastructure/http/reservation-payments.controller.js';
import { ReservationsController } from '../dist/modules/events/infrastructure/http/reservations.controller.js';
import { WholeBarReservationsController } from '../dist/modules/events/infrastructure/http/whole-bar-reservations.controller.js';
import { VenueProfileController } from '../dist/modules/events/infrastructure/http/venue-profile.controller.js';
import { OrderQueryService } from '../dist/modules/order/application/order-query.service.js';
import { OrderService } from '../dist/modules/order/application/order.service.js';
import { OrderAdjustmentService } from '../dist/modules/order/application/order-adjustment.service.js';
import { SoldOutService } from '../dist/modules/order/application/sold-out.service.js';
import { StockOverrideService } from '../dist/modules/order/application/stock-override.service.js';
import { TicketService } from '../dist/modules/order/application/ticket.service.js';
import { MenuAvailabilityController } from '../dist/modules/order/infrastructure/http/menu-availability.controller.js';
import { OrdersController } from '../dist/modules/order/infrastructure/http/orders.controller.js';
import { OrderItemsController } from '../dist/modules/order/infrastructure/http/order-items.controller.js';
import { StockOverridesController } from '../dist/modules/order/infrastructure/http/stock-overrides.controller.js';
import { TicketsController } from '../dist/modules/order/infrastructure/http/tickets.controller.js';
import { BillService } from '../dist/modules/payment/application/bill.service.js';
import { PaymentService } from '../dist/modules/payment/application/payment.service.js';
import { PaymentsController } from '../dist/modules/payment/infrastructure/http/payments.controller.js';
import { ReportsService } from '../dist/modules/reports/application/reports.service.js';
import { ReportsController } from '../dist/modules/reports/infrastructure/http/reports.controller.js';
import { ShiftCheckService } from '../dist/modules/shift/application/shift-check.service.js';
import { ShiftReadService } from '../dist/modules/shift/application/shift-read.service.js';
import { ShiftRestockService } from '../dist/modules/shift/application/shift-restock.service.js';
import { ShiftService } from '../dist/modules/shift/application/shift.service.js';
import { ShiftsController } from '../dist/modules/shift/infrastructure/http/shifts.controller.js';
import { TableAdminService } from '../dist/modules/venue/application/table-admin.service.js';
import { TableSeatService } from '../dist/modules/venue/application/table-seat.service.js';
import { VenueSettingsService } from '../dist/modules/venue/application/venue-settings.service.js';
import { VisitService } from '../dist/modules/venue/application/visit.service.js';
import { TablesController } from '../dist/modules/venue/infrastructure/http/tables.controller.js';
import { VenueController } from '../dist/modules/venue/infrastructure/http/venue.controller.js';
import { VisitsController } from '../dist/modules/venue/infrastructure/http/visits.controller.js';
import { AppConfigService } from '../dist/providers/config/app/config.service.js';
import { JwtConfigService } from '../dist/providers/config/jwt/config.service.js';
import { NotificationsController } from '../dist/modules/notifications/infrastructure/http/notifications.controller.js';
import { NotificationsService } from '../dist/modules/notifications/notifications.service.js';
import { PushTokenService } from '../dist/modules/notifications/application/push-token.service.js';

// ponytail: export boots only the controllers we publish, with providers
// stubbed, so it never connects to Postgres, Redis, or LINE. This file is
// imported only by scripts/openapi-export.ts — not by dist/main.js.
const documentedControllers = [
  HealthController,
  AuthController,
  MeController,
  AccessRequestsController,
  StaffController,
  PermissionCatalogController,
  StaffGroupsController,
  PoliciesController,
  TablesController,
  VisitsController,
  VenueController,
  MenuController,
  MenuItemWriteController,
  ModifierGroupController,
  StockItemsController,
  RecipesController,
  ContainerOpensController,
  StockLossController,
  StockAdjustmentsController,
  StockTransactionsController,
  StockCountsController,
  StockOverrideReviewController,
  SuppliersController,
  PurchaseOrdersController,
  ReceiptsController,
  ReorderController,
  EventsController,
  EventCategoriesController,
  VenueProfileController,
  PublicController,
  PublicRequestsController,
  PublicTicketsController,
  TicketDoorController,
  WholeBarReservationsController,
  ReservationsController,
  ReservationPaymentsController,
  ExpenseCategoriesController,
  ExpensesController,
  RecurringExpensesController,
  PnlController,
  OrdersController,
  OrderItemsController,
  TicketsController,
  MenuAvailabilityController,
  StockOverridesController,
  PaymentsController,
  ReportsController,
  ShiftsController,
  NotificationsController,
  CustomerScanController,
  CustomerSessionController,
  CustomerMenuController,
  CustomerOrderController,
  CustomerPaymentController,
];

export async function createOpenApiDocument(): Promise<OpenAPIObject> {
  const moduleRef = await Test.createTestingModule({
    controllers: documentedControllers,
    providers: [
      {
        provide: HealthService,
        useValue: { checkDb: async () => 'up' as const },
      },
      { provide: AuthService, useValue: {} },
      { provide: PermissionResolver, useValue: {} },
      { provide: StaffAdminService, useValue: {} },
      { provide: StaffPinService, useValue: {} },
      { provide: IamAdminService, useValue: {} },
      { provide: TableSeatService, useValue: {} },
      { provide: TableAdminService, useValue: {} },
      { provide: VisitService, useValue: {} },
      { provide: VenueSettingsService, useValue: {} },
      { provide: MenuCatalogService, useValue: {} },
      { provide: MenuWriteService, useValue: {} },
      { provide: MenuRecipeQuery, useValue: {} },
      { provide: ModifierGroupService, useValue: {} },
      { provide: StockItemService, useValue: {} },
      { provide: RecipeService, useValue: {} },
      { provide: ContainerOpenService, useValue: {} },
      { provide: ContainerUndoService, useValue: {} },
      { provide: StockLossReport, useValue: {} },
      { provide: LossExplanationService, useValue: {} },
      { provide: StockAdjustmentService, useValue: {} },
      { provide: StockHistoryQuery, useValue: {} },
      { provide: StockCountService, useValue: {} },
      { provide: StockOverrideReviewService, useValue: {} },
      { provide: SupplierService, useValue: {} },
      { provide: PurchaseOrderService, useValue: {} },
      { provide: ReorderService, useValue: {} },
      { provide: ReceiptService, useValue: {} },
      { provide: ReceiptAdminService, useValue: {} },
      { provide: EventService, useValue: {} },
      { provide: EventReportService, useValue: {} },
      { provide: EventCategoryService, useValue: {} },
      { provide: VenueProfileService, useValue: {} },
      { provide: PublicEventsService, useValue: {} },
      { provide: PublicRateLimit, useValue: {} },
      { provide: ReservationRequestService, useValue: {} },
      { provide: TicketHoldService, useValue: {} },
      { provide: TicketSlipService, useValue: {} },
      { provide: ETicketService, useValue: {} },
      { provide: TicketDoorService, useValue: {} },
      { provide: TicketReportService, useValue: {} },
      { provide: ReservationService, useValue: {} },
      { provide: ReservationConfirmService, useValue: {} },
      { provide: ReservationPaymentService, useValue: {} },
      { provide: ReservationSlipService, useValue: {} },
      { provide: WholeBarReservationService, useValue: {} },
      { provide: OrderService, useValue: {} },
      { provide: OrderAdjustmentService, useValue: {} },
      { provide: OrderQueryService, useValue: {} },
      { provide: TicketService, useValue: {} },
      { provide: SoldOutService, useValue: {} },
      { provide: StockOverrideService, useValue: {} },
      { provide: IdempotencyService, useValue: {} },
      { provide: BillService, useValue: {} },
      { provide: PaymentService, useValue: {} },
      { provide: ReportsService, useValue: {} },
      { provide: ShiftService, useValue: {} },
      { provide: ShiftCheckService, useValue: {} },
      { provide: ShiftReadService, useValue: {} },
      { provide: ExpenseCategoryService, useValue: {} },
      { provide: ExpenseService, useValue: {} },
      { provide: RecurringExpenseService, useValue: {} },
      { provide: PnlService, useValue: {} },
      { provide: ShiftRestockService, useValue: {} },
      { provide: GuestSessionService, useValue: {} },
      { provide: CustomerTabGateway, useValue: {} },
      { provide: CustomerMenuService, useValue: {} },
      { provide: CustomerPaymentService, useValue: {} },
      { provide: CustomerOrderService, useValue: {} },
      { provide: CustomerTabService, useValue: {} },
      { provide: CustomerCallService, useValue: {} },
      { provide: NotificationsService, useValue: {} },
      { provide: PushTokenService, useValue: {} },
      {
        provide: AppConfigService,
        useValue: { nodeEnv: 'test', frontendUrl: 'http://localhost:3000' },
      },
      {
        provide: JwtConfigService,
        useValue: { accessTtlSeconds: 900, refreshTtlSeconds: 604_800 },
      },
    ],
  }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  app.setGlobalPrefix('api');
  await app.init();
  try {
    return buildOpenApiDocument(app);
  } finally {
    await app.close();
  }
}
