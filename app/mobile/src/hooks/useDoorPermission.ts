import { useEffect, useReducer, useRef } from 'react';
import { AppState } from 'react-native';
import { useCameraPermissions } from 'expo-camera';

/**
 * Camera permission for the door scan (P-5): asked once on entry while the system still allows it, read again when
 * the app returns to the foreground (it may have been granted in Settings). `denied` = refused for good.
 */
export function useDoorPermission(): 'loading' | 'granted' | 'denied' {
  const [permission, request, refresh] = useCameraPermissions();
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const asked = useRef(false);

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain && !asked.current) {
      asked.current = true;
      void request();
    }
  }, [permission, request]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh().then(rerender);
    });
    return () => sub.remove();
  }, [refresh]);

  if (!permission) return 'loading';
  if (permission.granted) return 'granted';
  return permission.canAskAgain ? 'loading' : 'denied';
}
