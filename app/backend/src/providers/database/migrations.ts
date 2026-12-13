import { AuditLog1762300000000 } from './migrations/1762300000000-AuditLog.js';
import { InitExtensions1758662400000 } from './migrations/1758662400000-InitExtensions.js';
import { StaffIdentity1760659200000 } from './migrations/1760659200000-StaffIdentity.js';
import { ModifierGroupArchive1762600000000 } from './migrations/1762600000000-ModifierGroupArchive.js';
import { AuditRejectAction1762800000000 } from './migrations/1762800000000-AuditRejectAction.js';
import { CategoryNameUnique1762700000000 } from './migrations/1762700000000-CategoryNameUnique.js';
import { OrderLineSnapshots1762400000000 } from './migrations/1762400000000-OrderLineSnapshots.js';
import { GuestSession1762900000000 } from './migrations/1762900000000-GuestSession.js';
import { CustomerOrderCallStaff1763000000000 } from './migrations/1763000000000-CustomerOrderCallStaff.js';
import { IamCore1763200000000 } from './migrations/1763200000000-IamCore.js';
import { NotificationFeed1763300000000 } from './migrations/1763300000000-NotificationFeed.js';
import { StaffPushToken1763400000000 } from './migrations/1763400000000-StaffPushToken.js';
import { TableSeatLabelUnique1763500000000 } from './migrations/1763500000000-TableSeatLabelUnique.js';
import { OrderItemAdjustment1763600000000 } from './migrations/1763600000000-OrderItemAdjustment.js';
import { StockCore1763700000000 } from './migrations/1763700000000-StockCore.js';
import { SlipLedger1763800000000 } from './migrations/1763800000000-SlipLedger.js';
import { PurchasingCore1763900000000 } from './migrations/1763900000000-PurchasingCore.js';
import { MlInsightCore1764000000000 } from './migrations/1764000000000-MlInsightCore.js';
import { EventsCore1764100000000 } from './migrations/1764100000000-EventsCore.js';
import { ShiftCore1764200000000 } from './migrations/1764200000000-ShiftCore.js';
import { FinanceCore1764300000000 } from './migrations/1764300000000-FinanceCore.js';
import { ShiftOpenTabCount1764400000000 } from './migrations/1764400000000-ShiftOpenTabCount.js';
import { TicketingCore1764500000000 } from './migrations/1764500000000-TicketingCore.js';
import { FinanceEventPerformerCategory1764600000000 } from './migrations/1764600000000-FinanceEventPerformerCategory.js';
import { CustomerPayment1763100000000 } from './migrations/1763100000000-CustomerPayment.js';
import { Orders1762100000000 } from './migrations/1762100000000-Orders.js';
import { UpdatedAtTrigger1762500000000 } from './migrations/1762500000000-UpdatedAtTrigger.js';
import { Payments1762200000000 } from './migrations/1762200000000-Payments.js';
import { VenueAndMenu1762000000000 } from './migrations/1762000000000-VenueAndMenu.js';
import { VenueTables1761187200000 } from './migrations/1761187200000-VenueTables.js';

export const migrations = [
  InitExtensions1758662400000,
  StaffIdentity1760659200000,
  VenueTables1761187200000,
  VenueAndMenu1762000000000,
  Orders1762100000000,
  Payments1762200000000,
  AuditLog1762300000000,
  OrderLineSnapshots1762400000000,
  UpdatedAtTrigger1762500000000,
  ModifierGroupArchive1762600000000,
  CategoryNameUnique1762700000000,
  AuditRejectAction1762800000000,
  GuestSession1762900000000,
  CustomerOrderCallStaff1763000000000,
  CustomerPayment1763100000000,
  IamCore1763200000000,
  NotificationFeed1763300000000,
  StaffPushToken1763400000000,
  TableSeatLabelUnique1763500000000,
  OrderItemAdjustment1763600000000,
  StockCore1763700000000,
  SlipLedger1763800000000,
  PurchasingCore1763900000000,
  MlInsightCore1764000000000,
  EventsCore1764100000000,
  ShiftCore1764200000000,
  FinanceCore1764300000000,
  ShiftOpenTabCount1764400000000,
  TicketingCore1764500000000,
  FinanceEventPerformerCategory1764600000000,
];

