import { OpenVisitResponseSchema, type OpenVisitRequest, type OpenVisitResponse } from '@bar/contracts';
import { apiClient } from './client';
import { openMockVisit } from '../../mocks/tables';

/**
 * `POST /visits` (`visits:open`). First write wins: `attached:false` = this call opened the seat, `attached:true` =
 * someone already had — read the flag, never the HTTP status (the client interceptor returns only the body).
 */
export async function openVisit(body: OpenVisitRequest): Promise<OpenVisitResponse> {
  if (process.env.EXPO_PUBLIC_USE_MOCKS === '1') {
    return openMockVisit(body);
  }
  const data = await apiClient.post('/visits', body);
  return OpenVisitResponseSchema.parse(data);
}
