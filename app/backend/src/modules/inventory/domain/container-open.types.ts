/** P-2 input: Σ delta of the interval's usage / cancel / waste rows, the measured container and the venue threshold. */
export interface ILossInput {
  intervalDelta: string;
  containerSize: string;
  thresholdPct: string;
}

/** P-2 result, as stored on the new open and returned as `previous`: quantities 3 decimals, pct 2 decimals. */
export interface ILossMeasure {
  used: string;
  size: string;
  missing: string;
  pct: string;
  overThreshold: boolean;
  soldBeyond: boolean;
}

/** One `container_open` row (P-12). The numbers are null on an item's first open. */
export interface IContainerOpen {
  id: string;
  inventoryItemId: string;
  openedBy: string;
  openedAt: Date;
  clientKey: string;
  containerSizeSnapshot: string;
  usedSincePrevious: string | null;
  missing: string | null;
  missingPct: string | null;
  overThreshold: boolean;
  soldBeyond: boolean;
  undoneAt: Date | null;
}

export interface INewContainerOpen {
  inventoryItemId: string;
  openedBy: string;
  clientKey: string;
  containerSizeSnapshot: string;
}

/** Interval (previous.opened_at, current.opened_at], bounded by the rows themselves so no precision is lost (P-2). */
export interface IOpenInterval {
  inventoryItemId: string;
  previousOpenId: string;
  currentOpenId: string;
}
