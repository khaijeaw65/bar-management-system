import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Spinner } from 'heroui-native';
import type { PublicEvent } from '@bar/contracts';
import { useDoorCheck } from '../../hooks/useDoorCheck';
import { useDoorPermission } from '../../hooks/useDoorPermission';
import { useScanGate } from '../../hooks/useScanGate';
import { CameraDenied } from './CameraDenied';
import { DoorCounter } from './DoorCounter';
import { DoorDeniedBody } from './DoorDenied';
import { DoorResultCard } from './DoorResultCard';
import { ScanCamera } from './ScanCamera';

/** CD-23 app·3–9: event row + counter, the camera with its result card, and the way to type a code. */
export function DoorScanBody({ event }: Readonly<{ event: PublicEvent }>) {
  const router = useRouter();
  const permission = useDoorPermission();
  const gate = useScanGate();
  const door = useDoorCheck(event.id, event.title, gate.release);
  const toType = () => router.push({ pathname: '/door/[eventId]/type', params: { eventId: event.id } });
  const onRead = (text: string) => {
    const read = text.trim().toUpperCase();
    if (gate.tryStart(read)) void door.check(read);
  };

  if (door.forbidden) return <DoorDeniedBody />;
  return (
    <View className="flex-1 gap-3">
      <View className="flex-row items-center justify-between">
        <Text className="flex-1 text-base font-sans-semibold text-text-body" numberOfLines={1}>{event.title}</Text>
        <DoorCounter eventId={event.id} />
      </View>
      <View className="flex-1">
        {permission === 'loading' ? <View testID="door-camera-loading" className="flex-1 items-center justify-center"><Spinner /></View> : null}
        {permission === 'granted' ? <ScanCamera onRead={onRead} /> : null}
        {permission === 'denied' ? <CameraDenied onType={toType} /> : null}
        {door.checking ? <View testID="door-checking" className="absolute inset-0 items-center justify-center"><Spinner /></View> : null}
        {door.card ? <DoorResultCard card={door.card} onNext={door.next} onDismiss={door.dismiss} /> : null}
      </View>
      {permission === 'granted' ? (
        <Button variant="secondary" className="min-h-[52px] rounded-xl" onPress={toType}>
          <Button.Label className="font-sans-semibold">พิมพ์รหัส</Button.Label>
        </Button>
      ) : null}
    </View>
  );
}
