import { PaymentSchema, type Payment, type VerifySlip } from '@bar/contracts';
import { apiClient } from './client';
import { verifyMockSlip } from '../../mocks/payments';

export async function verifySlip(paymentId: string, body: VerifySlip): Promise<Payment> {
  if (process.env.EXPO_PUBLIC_USE_MOCKS === '1') {
    return verifyMockSlip(paymentId, body);
  }
  const data = await apiClient.post(`/payments/${paymentId}/verify-slip`, body, { timeout: 15_000 });
  return PaymentSchema.parse(data);
}
