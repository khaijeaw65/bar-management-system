import { View, ScrollView, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueries } from '@tanstack/react-query';
import { DoorDenied } from '../../components/door/DoorDenied';
import { DoorEventRow } from '../../components/door/DoorEventRow';
import { DoorHeader } from '../../components/door/DoorHeader';
import { DoorLoadError, DoorSpinner } from '../../components/door/DoorStates';
import { useDoorAccess } from '../../hooks/useDoorAccess';
import { useDoorEvents } from '../../hooks/useDoorEvents';
import { doorSummaryKey } from '../../hooks/useDoorSummary';
import { getDoorSummary } from '../../lib/api/ticket-door';
import { isTonight } from '../../lib/door/tonight';

/** CD-23 app·2: pick the event to check tickets for. */
export default function DoorEventsScreen() {
  const router = useRouter();
  const access = useDoorAccess();
  const events = useDoorEvents();
  const list = events.data ?? [];
  const sold = useQueries({
    queries: list.map((e) => ({ queryKey: doorSummaryKey(e.id), queryFn: () => getDoorSummary(e.id) })),
  });

  if (access === 'denied') return <DoorDenied />;
  const now = new Date();
  return (
    <View className="flex-1 bg-bg-app px-4 pb-6">
      <DoorHeader title="ตรวจตั๋ว" />
      {access === 'loading' || events.isPending ? <DoorSpinner /> : null}
      {events.isError ? <DoorLoadError onRetry={() => void events.refetch()} /> : null}
      {events.isSuccess ? (
        <ScrollView contentContainerClassName="gap-3">
          <Text className="text-xl font-sans-bold text-text-body">เลือกงานที่จะตรวจ</Text>
          {list.length === 0 ? (
            <Text className="text-sm font-sans text-text-muted">ยังไม่มีงานขายตั๋วที่ตรวจได้</Text>
          ) : (
            list.map((event, i) => (
              <DoorEventRow
                key={event.id}
                event={event}
                sold={sold[i]?.data?.sold}
                tonight={isTonight(event.startsAt, now)}
                onPress={() => router.push({ pathname: '/door/[eventId]', params: { eventId: event.id } })}
              />
            ))
          )}
        </ScrollView>
      ) : null}
    </View>
  );
}
