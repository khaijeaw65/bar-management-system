import { AcknowledgeCallResultSchema, TableListSchema, type AcknowledgeCallResult, type TableList } from '@bar/contracts';
import { apiClient } from './client';
import { acknowledgeMockCall, fetchMockTables } from '../../mocks/tables';

function mocksEnabled(): boolean {
  return process.env.EXPO_PUBLIC_USE_MOCKS === '1';
}

export async function getTables(): Promise<TableList> {
  if (mocksEnabled()) {
    return fetchMockTables();
  }
  const data = await apiClient.get('/tables');
  return TableListSchema.parse(data);
}

/** Clears the seat's call-staff bell; idempotent, the server logs who answered (BRIEF-061). */
export async function acknowledgeCall(seatId: string): Promise<AcknowledgeCallResult> {
  if (mocksEnabled()) {
    return acknowledgeMockCall(seatId);
  }
  const data = await apiClient.post(`/tables/${seatId}/acknowledge-call`);
  return AcknowledgeCallResultSchema.parse(data);
}
