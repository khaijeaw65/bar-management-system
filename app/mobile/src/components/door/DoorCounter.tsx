import { Text } from 'react-native';
import { useDoorSummary } from '../../hooks/useDoorSummary';

/** "เข้างาน 72 / 80" — empty until the summary answers. */
export function DoorCounter({ eventId }: Readonly<{ eventId: string }>) {
  const { data } = useDoorSummary(eventId);
  if (!data) return null;
  return <Text className="text-sm font-sans-semibold text-text-body">{`เข้างาน ${data.checkedIn} / ${data.sold}`}</Text>;
}
