import { useLocalSearchParams } from 'expo-router';
import { DoorEventScope } from '../../../components/door/DoorEventScope';
import { DoorTypeBody } from '../../../components/door/DoorTypeBody';

/** CD-23 app·8: the typed-code fallback for the door scan. */
export default function DoorTypeScreen() {
  const { eventId = '' } = useLocalSearchParams<{ eventId: string }>();
  return <DoorEventScope eventId={eventId} title="ตรวจตั๋ว · สแกน">{(event) => <DoorTypeBody event={event} />}</DoorEventScope>;
}
