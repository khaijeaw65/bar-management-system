import type { PromptpayIdType } from '@bar/contracts';

/** Verified PromptPay destination read from the venue row (BRIEF-105 P-2). */
export interface IReadyPromptPay {
  id: string;
  idType: PromptpayIdType;
}

/** Generates an amount-locked PromptPay EMVCo QR payload using the venue's current payment settings (BRIEF-105 P-2). */
export abstract class IPromptPayQr {
  /** Locks the venue row `FOR SHARE`, verifies PromptPay mode/account, and returns the payload for `amount`. */
  public abstract payloadFor(amount: string): Promise<string>;
}
