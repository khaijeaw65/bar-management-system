import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import {
  configureForegroundHandler,
  getPushPreference,
  isPushAvailable,
  syncPushRegistration,
} from '../lib/push/push';
import { handlePushResponse } from '../lib/push/tap-routing';

/**
 * Signed-in push wiring: refresh the token every start (AC-2), show the first-run screen once (AC-1),
 * route a tapped push — warm or from a cold start (AC-5). Does nothing in mocks mode (AC-8).
 */
export function usePushBootstrap(signedIn: boolean): void {
  const router = useRouter();

  useEffect(() => {
    if (!signedIn || !isPushAvailable()) return;
    configureForegroundHandler();
    let handledId: string | null = null;
    const route = (response: Notifications.NotificationResponse) => {
      const id = response.notification.request.identifier;
      if (id === handledId) return;
      handledId = id;
      void handlePushResponse(response, router);
    };

    void (async () => {
      const preference = await getPushPreference();
      if (preference === 'unset') {
        router.replace('/notifications-onboarding');
        return;
      }
      await syncPushRegistration();
      const last = await Notifications.getLastNotificationResponseAsync();
      if (last) route(last);
    })();

    const subscription = Notifications.addNotificationResponseReceivedListener(route);
    return () => subscription.remove();
  }, [signedIn, router]);
}
