import type {
  ErrorCode,
  IamLockoutData,
  MenuItem,
  MissingPermissions,
  PaymentAttempt,
  PolicyInUseData,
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
  | ReservationNotOpenData;

export interface ErrorEnvelope {
  status: number;
  code: ErrorCode;
  message: string | string[];
  data: ErrorData;
}
