import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useCameraPermissions } from 'expo-camera';

/**
 * Camera permission for the scanner: asked on first open; read again whenever the app returns to the foreground
 * (the user may have granted it in Settings — CD-29 scanner·4).
 */
export function useSlipPermission() {
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [, setChecked] = useState(0);

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
  }, [permission, requestPermission]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void getPermission().then(() => setChecked((n) => n + 1));
    });
    return () => sub.remove();
  }, [getPermission]);

  return { loading: permission === null, granted: permission?.granted === true };
}
