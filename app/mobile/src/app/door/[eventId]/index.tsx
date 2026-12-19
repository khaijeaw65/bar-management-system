import { useLocalSearchParams } from 'expo-router';
import { DoorEventScope } from '../../../components/door/DoorEventScope';
import { DoorScanBody } from '../../../components/door/DoorScanBody';

/** CD-23 app·3: scan an e-ticket QR at the door. */
export default function DoorScanScreen() {
  const { eventId = '' } = useLocalSearchParams<{ eventId: string }>();
  return <DoorEventScope eventId={eventId} title="ตรวจตั๋ว · สแกน">{(event) => <DoorScanBody event={event} />}</DoorEventScope>;
}
