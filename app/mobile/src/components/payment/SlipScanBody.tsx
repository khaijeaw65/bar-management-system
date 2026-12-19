import { Text, View } from 'react-native';
import { Spinner } from 'heroui-native';
import type { useSlipScanner } from '../../hooks/useSlipScanner';
import type { SlipAction } from '../../lib/payments/slip-copy';
import { SlipCamera } from './SlipCamera';
import { SlipChecking } from './SlipChecking';
import { SlipPermissionDenied } from './SlipPermissionDenied';
import { SlipResult } from './SlipResult';

interface SlipScanBodyProps {
  permission: { loading: boolean; granted: boolean };
  scanner: ReturnType<typeof useSlipScanner>;
  onAction: (action: SlipAction) => void;
}

/**
 * Scanner body before success: camera starting (scanner·1, no camera view until permission is known), permission
 * denied (·4), a full result panel, or the camera with the checking state (·5 / ·6) or an alert over it.
 */
export function SlipScanBody({ permission, scanner, onAction }: Readonly<SlipScanBodyProps>) {
  const { phase, checking } = scanner;
  if (permission.loading) {
    return (
      <View testID="slip-camera-starting" className="gap-3 items-center mt-12">
        <Spinner size="lg" accessibilityLabel="กำลังเปิดกล้อง" />
        <Text className="text-sm font-sans text-text-muted">กำลังเปิดกล้อง…</Text>
      </View>
    );
  }
  if (!permission.granted) return <SlipPermissionDenied />;
  if (phase.kind === 'result' && phase.outcome.kind === 'panel') {
    return <SlipResult outcome={phase.outcome} onAction={onAction} />;
  }
  return (
    <View className="gap-3">
      <SlipCamera
        mode={scanner.mode}
        checking={checking}
        onModeChange={scanner.setMode}
        onPayload={(payload) => {
          void scanner.send({ payload });
        }}
        onImage={(image) => {
          void scanner.send({ image });
        }}
        onCaptureError={scanner.captureFailed}
      />
      {phase.kind === 'checking' ? <SlipChecking source={phase.source} /> : null}
      {phase.kind === 'result' ? <SlipResult outcome={phase.outcome} onAction={onAction} /> : null}
    </View>
  );
}
