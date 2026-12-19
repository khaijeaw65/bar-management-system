import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { CameraView } from 'expo-camera';
import { withUniwind } from 'uniwind';

// CameraView is not a Uniwind component: without the wrapper `className` is dropped and the view collapses to 0×0.
const StyledCameraView = withUniwind(CameraView);

/** The scan camera (app·3): reads QR only while the route is focused; the hint sits over the picture. */
export function ScanCamera({ onRead }: Readonly<{ onRead: (text: string) => void }>) {
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  return (
    <View className="flex-1 overflow-hidden rounded-2xl bg-clay-1000">
      {focused ? (
        <StyledCameraView
          testID="door-camera"
          className="flex-1"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => onRead(data)}
        />
      ) : null}
      <View className="absolute left-0 right-0 top-4 items-center">
        <Text className="rounded-full bg-surface-card px-3 py-1 text-sm font-sans text-text-body">เล็ง QR บนหน้าจอลูกค้า</Text>
      </View>
    </View>
  );
}
