import type {
  ErrorCode,
  EventReportUnavailableData,
  IamLockoutData,
  MenuItem,
  MissingPermissions,
  PaymentAttempt,
  PolicyInUseData,
  ReservationConflictData,
  ReservationNotOpenData,
  ShiftAlreadyOpenData,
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
  | ShiftAlreadyOpenData;

export interface ErrorEnvelope {
  status: number;
  code: ErrorCode;
  message: string | string[];
  data: ErrorData;
}
