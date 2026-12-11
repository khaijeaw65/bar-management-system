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
