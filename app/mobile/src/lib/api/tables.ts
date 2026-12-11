import { TableListSchema, type TableList } from '@bar/contracts';
import { apiClient } from './client';
import { fetchMockTables } from '../../mocks/tables';

export async function getTables(): Promise<TableList> {
  if (process.env.EXPO_PUBLIC_USE_MOCKS === '1') return fetchMockTables();
  const data = await apiClient.get('/tables');
  return TableListSchema.parse(data);
}
