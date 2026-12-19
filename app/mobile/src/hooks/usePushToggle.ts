import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { disablePush, enablePush, getPushPreference } from '../lib/push/push';

/** State of อื่นๆ › การแจ้งเตือน: `on` is null until the stored preference is read. */
export function usePushToggle() {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void getPushPreference().then((preference) => setOn(preference === 'on'));
  }, []);

  const toggle = async () => {
    setBusy(true);
    try {
      if (on) {
        await disablePush();
        setOn(false);
      } else {
        const result = await enablePush();
        setOn(result === 'enabled');
        // The OS no longer asks once refused — send the staff to the phone settings (CD-08).
        if (result === 'denied') void Linking.openSettings();
      }
    } catch (error) {
      console.warn('push toggle failed', error);
    } finally {
      setBusy(false);
    }
  };

  return { on, busy, toggle };
}
