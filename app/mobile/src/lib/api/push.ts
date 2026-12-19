import type { RegisterPushToken } from '@bar/contracts';
import { apiClient } from './client';

/** `PUT /notifications/push-tokens` — upsert by token, refreshes `last_seen_at` (any staff). */
export async function registerPushToken(body: RegisterPushToken): Promise<void> {
  await apiClient.put('/notifications/push-tokens', body);
}

/** `DELETE /notifications/push-tokens/:token` — own token only; unknown is 204. */
export async function unregisterPushToken(token: string): Promise<void> {
  await apiClient.delete(`/notifications/push-tokens/${encodeURIComponent(token)}`);
}
