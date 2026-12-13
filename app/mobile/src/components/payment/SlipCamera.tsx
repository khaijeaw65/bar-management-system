import { useRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CameraView } from 'expo-camera';
import { Button } from 'heroui-native';
import { withUniwind } from 'uniwind';
import { resizeSlipImage } from '../../lib/payments/resize-slip-image';
import type { SlipMode } from '../../hooks/useSlipScanner';

// CameraView is not a Uniwind component: without the wrapper `className` is dropped and the view collapses to 0×0,
// which makes takePictureAsync fail with "width and height must be > 0".
const StyledCameraView = withUniwind(CameraView);

interface SlipCameraProps {
  mode: SlipMode;
  checking: boolean;
  onModeChange: (mode: SlipMode) => void;
  onPayload: (payload: string) => void;
  onImage: (base64: string) => void;
  onCaptureError: () => void;
}

/** Camera area of the scanner (CD-29 scanner·2 / photo mode). QR scanning is off in photo mode and while checking. */
export function SlipCamera({ mode, checking, onModeChange, onPayload, onImage, onCaptureError }: Readonly<SlipCameraProps>) {
  const camera = useRef<CameraView>(null);

  const capture = async () => {
    try {
      const shot = await camera.current?.takePictureAsync();
      if (!shot) throw new Error('camera returned no picture');
      onImage(await resizeSlipImage(shot.uri, shot.width, shot.height));
    } catch {
      onCaptureError();
    }
  };

  const photo = mode === 'photo';
  return (
    <View className="gap-3">
      {photo ? <Text className="text-base text-center text-text-body font-sans-semibold">ถ่ายให้เห็นสลิปทั้งใบ</Text> : null}
      <StyledCameraView
        testID="slip-camera-view"
        ref={camera}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={photo || checking ? undefined : ({ data }) => onPayload(data)}
        className="h-80 rounded-2xl bg-clay-1000"
      />
      {photo ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="ถ่ายรูปสลิป"
          accessibilityState={{ disabled: checking }}
          disabled={checking}
          className="min-h-16 rounded-xl bg-accent items-center justify-center"
          onPress={() => { void capture(); }}
        >
          <Text className="text-base font-sans-semibold text-text-inverse">ถ่ายรูปสลิป</Text>
        </Pressable>
      ) : (
        <Text className="text-sm text-center text-text-muted font-sans">ส่องกล้องที่ QR บนสลิป</Text>
      )}
      <Button variant="secondary" size="md" isDisabled={checking} onPress={() => onModeChange(photo ? 'qr' : 'photo')}>
        <Button.Label className="font-sans">{photo ? 'สแกน QR แทน' : 'ถ่ายรูปแทน'}</Button.Label>
      </Button>
    </View>
  );
}
