import type {
  CapacityBelowSoldData,
  ErrorCode,
  EventReportUnavailableData,
  HoldLimitData,
  IamLockoutData,
  MenuItem,
  MissingPermissions,
  PaymentAttempt,
  PolicyInUseData,
  ReservationConflictData,
  ReservationNotOpenData,
  ShiftAlreadyOpenData,
  SoldOutData,
  TicketUsedData,
  TicketWrongEventData,
  UnavailableReason,
} from '@bar/contracts';

export type ErrorData =
  | null
  | {
      details: Array<{
        variantId: string;
        reason: UnavailableReason;
      }>;
    }
  | { details: PaymentAttempt }
  | { details: MenuItem }
  | MissingPermissions
  | IamLockoutData
  | PolicyInUseData
  | ReservationNotOpenData
  | ReservationConflictData
  | EventReportUnavailableData
  | ShiftAlreadyOpenData
  | CapacityBelowSoldData
  | HoldLimitData
  | SoldOutData
  | TicketUsedData
  | TicketWrongEventData;

export interface ErrorEnvelope {
  status: number;
  code: ErrorCode;
  message: string | string[];
  data: ErrorData;
}
