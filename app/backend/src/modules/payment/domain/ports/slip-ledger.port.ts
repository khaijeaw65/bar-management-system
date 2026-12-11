export type SlipOwnerType = 'payment' | 'reservation_payment' | 'ticket_hold';

export interface SpentSlip {
  transRef: string;
  ownerType: SlipOwnerType;
  ownerId: string;
}

/** DR-041: a transfer slip pays once across bills, reservation payments and ticket holds. */
export abstract class ISlipLedger {
  /** Throws `SLIP_ALREADY_USED` (409) when the reference is already spent. Call inside the owner's transaction. */
  public abstract spend(slip: SpentSlip): Promise<void>;
}
