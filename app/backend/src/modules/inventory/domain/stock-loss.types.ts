import type { InvTxType, InventoryUnit, LossReason } from '@bar/contracts';

/** The venue values loss work needs, read by inventory's own SQL — no VenueModule import (BRIEF-094 P-13). */
export interface IVenueLossRules {
  lossThresholdPct: string;
  /** venue.business_day_cutoff as stored, HH:MM:SS. */
  businessDayCutoff: string;
}

/** P-6 window: [businessDayStart(from), businessDayStart(to + 1)). */
export interface ILossWindow {
  start: Date;
  end: Date;
}

export interface ILossListQuery extends ILossWindow {
  flaggedOnly: boolean;
}

export interface IItemLossQuery extends ILossWindow {
  inventoryItemId: string;
}

/** P-6 list row; quantities 3 decimals, value 2 decimals (NEST-42). */
export interface IStockLossRow {
  inventoryItemId: string;
  name: string;
  unit: InventoryUnit;
  opens: number;
  used: string;
  missing: string;
  explained: string;
  unmetQty: string;
  unaccounted: string;
  unaccountedValue: string;
  flagged: boolean;
  /** BRIEF-106 P-1: any measured open in the range was over the threshold / sold beyond. */
  overThreshold: boolean;
  soldBeyond: boolean;
}

export interface ILossItem {
  id: string;
  name: string;
  unit: InventoryUnit;
  containerName: string | null;
  containerSize: string | null;
}

/** One measured open; `size` is the snapshot of the open it measured. */
export interface ILossOpenRow {
  id: string;
  openedAt: Date;
  openedBy: string;
  size: string;
  used: string;
  missing: string;
  pct: string;
  overThreshold: boolean;
  soldBeyond: boolean;
}

export interface IExplanationRow {
  id: string;
  containerOpenId: string;
  qty: string;
  reason: LossReason;
  note: string | null;
  createdBy: string;
  createdAt: Date;
}

export interface INewExplanation {
  containerOpenId: string;
  qty: string;
  reason: LossReason;
  note: string | null;
  createdBy: string;
}

export interface ILossOverrideRow {
  id: string;
  menuItemId: string;
  claimedQty: string | null;
  status: 'open' | 'met' | 'unmet';
  unmetQty: string | null;
  createdAt: Date;
}

/** P-6 detail before display names are attached. */
export interface IStockLossDetail {
  item: ILossItem;
  opens: ILossOpenRow[];
  explanations: IExplanationRow[];
  overrides: ILossOverrideRow[];
}

export interface IExplainCommand {
  openId: string;
  qty: string;
  reason: LossReason;
  note: string | null;
  staffId: string;
}

export interface IAdjustCommand {
  inventoryItemId: string;
  direction: 'in' | 'out';
  qty: string;
  reason: LossReason;
  note: string | null;
  clientKey: string;
  staffId: string;
}

export interface IAdjustResult {
  transactionId: string;
  quantityOnHand: string;
}

/** P-9 page request; cursorId is the decoded id of the last row of the page before. */
export interface IHistoryPageQuery {
  inventoryItemId: string | null;
  txType: InvTxType | null;
  cursorId: string | null;
  limit: number;
}

export interface IHistoryRow {
  id: string;
  inventoryItemId: string;
  itemName: string;
  txType: InvTxType;
  deltaQuantity: string;
  reason: string | null;
  notes: string | null;
  unitCostSnapshot: string | null;
  referenceType: string | null;
  referenceId: string | null;
  createdBy: string | null;
  createdAt: Date;
}
