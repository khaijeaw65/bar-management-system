import type { PaymentMethod } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import type { VenuePaymentAccount } from '../../venue/domain/venue.repository.js';
import type { NewPayment } from '../domain/payment.types.js';
import type { IAttemptSlot } from './deposit-checkout.types.js';
import type { CreatePaymentInput, IDraftContext } from './payment.types.js';
import { promptPayPayload } from './promptpay-payload.js';

/** Moved out of PaymentService unchanged (BRIEF-109) so the file stays under NEST-70. */
export function rejectMode(account: VenuePaymentAccount, method: PaymentMethod): void {
  if (account.paymentMode === 'gateway') {
    throw new DomainException('PAYMENT_MODE_UNAVAILABLE', 'โหมดการชำระเงินนี้ยังไม่พร้อม', 409);
  }
  if (method === 'promptpay' && !hasPromptPay(account)) {
    throw new DomainException('PROMPTPAY_NOT_SET', 'ยังไม่ได้ตั้งพร้อมเพย์', 409);
  }
}

/** A part paid by the request method: a PromptPay QR (pending) or cash (completed at once). */
export function draftPart(input: CreatePaymentInput, slot: IAttemptSlot, context: IDraftContext): NewPayment {
  const promptpay = input.method === 'promptpay';
  return {
    visitId: input.visitId,
    attemptId: slot.attemptId,
    partNo: slot.partNo,
    partCount: slot.partCount,
    amount: slot.amount,
    method: input.method,
    status: promptpay ? 'pending' : 'completed',
    confirmedVia: promptpay ? null : 'cash',
    statusReason: null,
    statusNote: null,
    qrPayload: promptpay ? qr(context.account, slot.amount) : null,
    expiresAt: promptpay ? new Date(context.now.getTime() + context.ttlSeconds * 1000) : null,
    paidAt: promptpay ? null : context.now,
    guestSessionId: input.guestSessionId ?? null,
  };
}

function qr(account: VenuePaymentAccount, amount: string): string {
  if (!account.promptpayId || !account.promptpayIdType) {
    throw new DomainException('PROMPTPAY_NOT_SET', 'ยังไม่ได้ตั้งพร้อมเพย์', 409);
  }
  return promptPayPayload(account.promptpayId, account.promptpayIdType, amount);
}

function hasPromptPay(account: VenuePaymentAccount): boolean {
  return account.promptpayId !== null && account.promptpayIdType !== null;
}
