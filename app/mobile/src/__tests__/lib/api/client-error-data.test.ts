import { AxiosError, type AxiosResponse } from 'axios';
import { apiClient, ApiError } from '../../../lib/api/client';
import * as tokenStorage from '../../../lib/auth/token-storage';

describe('ApiError.data (BRIEF-075 step 1)', () => {
  beforeEach(async () => {
    await tokenStorage.clearTokens();
  });

  it('carries the error envelope data (ITEM_UNAVAILABLE details)', async () => {
    const details = [{ variantId: 'f4000001-0000-4000-8000-000000000001', reason: 'sold_out' }];
    apiClient.defaults.adapter = async (config) => {
      const response: AxiosResponse = {
        status: 409,
        statusText: 'Conflict',
        headers: {},
        config,
        data: { status: 409, code: 'ITEM_UNAVAILABLE', message: 'หมด', data: { details } },
      };
      throw new AxiosError('Request failed', '409', config, undefined, response);
    };

    const error: unknown = await apiClient.post('/visits/x/orders', {}).catch((err: unknown) => err);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: 'ITEM_UNAVAILABLE', data: { details } });
  });

  it('is undefined when the request never got a response', async () => {
    apiClient.defaults.adapter = async (config) => {
      throw new AxiosError('timeout of 15000ms exceeded', 'ECONNABORTED', config);
    };
    const error: unknown = await apiClient.get('/x').catch((err: unknown) => err);
    expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR', data: undefined });
  });
});
