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
  | EventReportUnavailableData;

export interface ErrorEnvelope {
  status: number;
  code: ErrorCode;
  message: string | string[];
  data: ErrorData;
}
