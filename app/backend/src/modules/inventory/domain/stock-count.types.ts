import type { InventoryUnit, StockCountResult } from '@bar/contracts';
import type { ILedgerItem } from './ports/stock-ledger.repository.port.js';
import type { StockChange } from './stock-ledger.types.js';

export type StockCountStatus = 'draft' | 'submitted' | 'confirmed';

export interface IStockCount {
  id: string;
  status: StockCountStatus;
  countedBy: string;
  submittedAt: Date | null;
  confirmedBy: string | null;
  confirmedAt: Date | null;
}

/** P-1: a line as the client sent it; null = left blank. */
export interface ICountLineInput {
  inventoryItemId: string;
  countedQty: string | null;
}

/** P-1: a draft line as shown back — never a system quantity. */
export interface IDraftLine {
  inventoryItemId: string;
  name: string;
  unit: InventoryUnit;
  countedQty: string | null;
}

/** A counted line (counted_qty not null); systemQty is null until submit freezes it. */
export interface ICountedLine {
  inventoryItemId: string;
  countedQty: string;
  systemQty: string | null;
}

/** P-4: a submitted line with the item's live average cost. */
export interface IVarianceLine {
  inventoryItemId: string;
  name: string;
  unit: InventoryUnit;
  countedQty: string;
  systemQty: string;
  averageCost: string | null;
}

/** P-5: one `count` ledger row of a confirmed count, read back for the result. */
export interface ICountLedgerRow {
  deltaQuantity: string;
  unitCostSnapshot: string | null;
}

export interface IFrozenQty {
  inventoryItemId: string;
  systemQty: string;
}

/** P-5: C = claimedQty, O = systemQtyAtClaim, S = frozenSystemQty, N = countedQty. */
export interface IClaimInput {
  claimedQty: string | null;
  systemQtyAtClaim: string;
  frozenSystemQty: string;
  countedQty: string;
}

export interface IClaimSettlement {
  status: 'met' | 'unmet';
  unmetQty: string | null;
}

/** P-5: the counted lines whose open claims settle at this count. */
export interface ICountResolution {
  countId: string;
  lines: Array<{ inventoryItemId: string; frozenSystemQty: string; countedQty: string }>;
}

/** An open override of a counted item, as P-5 needs it. */
export interface IOverrideToSettle {
  id: string;
  inventoryItemId: string;
  claimedQty: string | null;
  systemQty: string;
}

export interface IOverrideSettlement {
  id: string;
  status: 'met' | 'unmet';
  unmetQty: string | null;
}

/** P-5: what the confirm transaction hands back; the change is published after commit. */
export interface IConfirmOutcome {
  result: StockCountResult;
  change: StockChange;
}

export interface IDraftOutcome {
  count: IStockCount;
  lines: IDraftLine[];
}

/** P-5: a counted line whose locked item is still countable, with its frozen system qty. */
export interface ICountableLine {
  line: ICountedLine;
  item: ILedgerItem;
  systemQty: string;
}
