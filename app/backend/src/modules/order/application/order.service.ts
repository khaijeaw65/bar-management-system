import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { ClsService } from 'nestjs-cls';
import { ORDER_CREATED, VISIT_STATE_CHANGED, type Order } from '@bar/contracts';
import { MenuCatalogService } from '../../menu/application/menu-catalog.service.js';
import type { OrderableLookup } from '../../menu/application/menu-catalog.types.js';
import { Clock } from '../../../common/clock.js';
import { DomainException } from '../../../common/domain-exception.js';
import { StockDeductionService } from '../../inventory/application/stock-deduction.service.js';
import { StockBlockedError } from '../../inventory/domain/stock-availability.errors.js';
import { OrderRepository } from '../domain/order.repository.js';
import type { NewOrder, NewTicket, PricedLine, TicketBucket } from '../domain/order.types.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { VenueSettingsService } from '../../venue/application/venue-settings.service.js';
import { VisitService } from '../../venue/application/visit.service.js';
import { businessDateUnder } from './business-date.js';
import { bucketFor, priceLines, unavailable } from './order-lines.js';
import type { GuestOrderInput, PlacedOrder, PlaceOrderInput } from './order.types.js';
import { OrderQueryService } from './order-query.service.js';
import { StockEventsPublisher } from './stock-events.publisher.js';
import { NotificationRecipients } from '../../notifications/application/notification-recipients.js';

@Injectable()
export class OrderService {
  private readonly logger = new Logger(OrderService.name);

  public constructor(
    private readonly orders: OrderRepository,
    private readonly clock: Clock,
    private readonly visits: VisitService,
    private readonly venues: VenueSettingsService,
    private readonly menu: MenuCatalogService,
    private readonly notifications: NotificationsService,
    private readonly query: OrderQueryService,
    private readonly notificationRecipients: NotificationRecipients,
    private readonly stock: StockDeductionService,
    private readonly cls: ClsService,
    private readonly stockEvents: StockEventsPublisher,
  ) {}

  public async place(input: PlaceOrderInput): Promise<Order> {
    const outcome = await this.runInsert(() => this.insert(input));
    this.stock.logDeducted(outcome.deduction);
    const order = await this.query.getById(outcome.orderId);
    await this.publish(outcome, order);
    return order;
  }

  /** The guest path writes through the same code as staff (one order writer); only the visit resolution differs. */
  public async placeAsGuest(input: GuestOrderInput): Promise<Order> {
    const outcome = await this.runInsert(() => this.insertForGuest(input));
    this.stock.logDeducted(outcome.deduction);
    const order = await this.query.getById(outcome.orderId);
    await this.publish(outcome, order);
    return order;
  }

  // P-5: translate only StockBlockedError outside the rolled-back transaction (TX-3).
  private async runInsert(write: () => Promise<PlacedOrder>): Promise<PlacedOrder> {
    try {
      return await write();
    } catch (error) {
      if (error instanceof StockBlockedError) {
        throw unavailable(error.variantIds.map((variantId) => ({ variantId, reason: 'out_of_stock' })));
      }
      throw error;
    }
  }

  @Transactional()
  private async insert(input: PlaceOrderInput): Promise<PlacedOrder> {
    const now = this.clock.now();
    const lookup = await this.lockMenu(input, now);
    const claim = await this.visits.claimForOrder(input.visitId);
    const draft = await this.draft(input, lookup, now);
    const inserted = await this.orders.insert({ ...draft, visitId: input.visitId });
    // P-6: stock leaves in the order's own transaction, so an order and its deduction commit together (I-2).
    const deduction = await this.stock.deductForOrder(inserted.orderId, inserted.lines, this.actorId());
    return { ...claim, orderId: inserted.orderId, opened: false, deduction };
  }

  @Transactional()
  private async insertForGuest(input: GuestOrderInput): Promise<PlacedOrder> {
    const now = this.clock.now();
    const lookup = await this.lockMenu(input, now);
    // Charge lines (service charge, corkage…) are staff-only (CD-06 §9).
    if (lookup.found.some((variant) => variant.itemType === 'charge')) {
      throw new DomainException('VALIDATION_ERROR', 'รายการนี้สั่งเองไม่ได้ กรุณาติดต่อพนักงาน', 400);
    }
    const opened = input.visitId ? null : await this.visits.openForGuest(input.tableSeatId);
    const visitId = input.visitId ?? opened?.visitId;
    if (!visitId) throw new Error('guest order has no visit');
    const claim = await this.visits.claimForOrder(visitId);
    if (opened) await input.bindVisit(visitId);
    const draft = await this.draft(input, lookup, now);
    const inserted = await this.orders.insert({ ...draft, visitId, guestSessionId: input.guestSessionId });
    // A guest has no staff id: the usage rows carry no actor (P-6, P-10).
    const deduction = await this.stock.deductForOrder(inserted.orderId, inserted.lines, null);
    return { ...claim, orderId: inserted.orderId, opened: opened?.created ?? false, deduction };
  }

  // Menu rows before the visit, matching an 86 (menu → visit → ticket) so the two cannot deadlock.
  private lockMenu(input: PlaceOrderInput | GuestOrderInput, now: Date): Promise<OrderableLookup> {
    return this.menu.getOrderable(
      input.items.map((item) => item.variantId),
      now,
      { lock: 'share' },
    );
  }

  private async draft(
    input: PlaceOrderInput | GuestOrderInput,
    lookup: OrderableLookup,
    now: Date,
  ): Promise<Omit<NewOrder, 'visitId'>> {
    const settings = await this.venues.get();
    const date = businessDateUnder(now, await this.venues.businessDayRule());
    return {
      orderNumber: await this.orders.nextNumber(date),
      businessDate: date,
      tickets: this.groupTickets(priceLines(input.items, lookup), settings.kitchenDisplayEnabled),
      placedAt: now,
    };
  }

  // The order is committed: a failed announcement is logged, never turned into a failed order.
  private async publish(outcome: PlacedOrder, order: Order): Promise<void> {
    try {
      if (outcome.opened) await this.visits.announceOpened(outcome.tableSeatId, outcome.visitId);
      if (outcome.activated) this.emitActivated(outcome);
      this.notifications.emitToStaff(ORDER_CREATED, order);
      this.notifications.emitTabChanged(outcome.visitId);
      await this.stockEvents.publish({ crossings: outcome.deduction.crossings });
      await this.notifyNewOrder(order);
    } catch (error) {
      this.logger.warn(`order ${order.id} announce failed: ${error instanceof Error ? error.message : 'error'}`);
    }
  }

  private async notifyNewOrder(order: Order): Promise<void> {
    const seatLabel = order.tickets[0]?.seat.label ?? 'โต๊ะ';
    const count = order.tickets.flatMap((t) => t.items).reduce((sum, item) => sum + item.quantity, 0);
    const recipients = await this.notificationRecipients.orderNew(order.createdBy?.staffId ?? null);
    await this.notifications.notify('order_new', recipients, {
      title: `ออเดอร์ใหม่ · ${seatLabel}`,
      body: `${count} รายการ`,
      refType: 'order',
      refId: order.id,
    });
  }

  private emitActivated(outcome: PlacedOrder): void {
    this.notifications.emitToPos(VISIT_STATE_CHANGED, {
      visitId: outcome.visitId,
      tableSeatId: outcome.tableSeatId,
      state: 'active',
    });
  }

  // inventory_transaction is not a BaseEntity, so the ledger row carries the staff id itself (P-10).
  private actorId(): string | null {
    const userId: unknown = this.cls.get('userId');
    if (typeof userId !== 'string' || userId.length === 0) return null;
    return userId;
  }

  private groupTickets(lines: readonly PricedLine[], kitchenOn: boolean): NewTicket[] {
    const groups = new Map<TicketBucket, PricedLine[]>();
    for (const line of lines) {
      const bucket = bucketFor(line, kitchenOn);
      groups.set(bucket, [...(groups.get(bucket) ?? []), line]);
    }
    return [...groups.entries()].map(([bucket, grouped]) => ({ bucket, lines: grouped }));
  }
}
