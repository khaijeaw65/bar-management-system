import type { ReactNode } from 'react';
import { View } from 'react-native';
import { UuidSchema, type PublicEvent } from '@bar/contracts';
import { useDoorAccess } from '../../hooks/useDoorAccess';
import { useDoorEvents } from '../../hooks/useDoorEvents';
import { DoorDenied } from './DoorDenied';
import { DoorHeader } from './DoorHeader';
import { DoorLoadError, DoorNotFound, DoorSpinner } from './DoorStates';

/** Access, event list and event lookup for the scan and type screens (P-2); `children` gets the picked event. */
export function DoorEventScope({ eventId, title, children }: Readonly<{ eventId: string; title: string; children: (event: PublicEvent) => ReactNode }>) {
  const access = useDoorAccess();
  const events = useDoorEvents();
  const event = events.data?.find((e) => e.id === eventId);

  if (access === 'denied') return <DoorDenied />;
  if (!UuidSchema.safeParse(eventId).success || (events.isSuccess && !event)) return <DoorNotFound />;
  return (
    <View className="flex-1 bg-bg-app px-4 pb-6">
      <DoorHeader title={title} />
      {access === 'loading' || events.isPending ? <DoorSpinner /> : null}
      {events.isError ? <DoorLoadError onRetry={() => void events.refetch()} /> : null}
      {access === 'allowed' && event ? children(event) : null}
    </View>
  );
}
