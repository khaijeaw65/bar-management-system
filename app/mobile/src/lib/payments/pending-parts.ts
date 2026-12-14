import type { Payment, VisitDetail } from '@bar/contracts';
import { toSatang, fromSatang } from '../order/money';

/**
 * Parts the guest can still transfer: PromptPay, pending, with a QR. A held deposit part (DR-053) has
 * `qrPayload: null` and the server would answer 409, so it is never offered. Ordered by `partNo`.
 */
export function pendingPromptPayParts(visit: VisitDetail): Payment[] {
  return visit.payments
    .flatMap((attempt) => attempt.parts)
    .filter((part) => part.method === 'promptpay' && part.status === 'pending' && part.qrPayload !== null)
    .sort((a, b) => a.partNo - b.partNo);
}

/** Sum of the offered parts as a 2-decimal string, for the "รอโอน ฿…" chip. */
export function pendingPromptPayTotal(parts: readonly Payment[]): string {
  return fromSatang(parts.reduce((sum, part) => sum + toSatang(part.amount), 0));
}
