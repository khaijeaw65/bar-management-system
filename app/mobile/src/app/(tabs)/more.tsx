import { useState } from 'react';
import { View, Text, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, ListGroup, Spinner } from 'heroui-native';
import { DoorShortcutCard } from '../../components/door/DoorShortcutCard';
import { useDoorAccess } from '../../hooks/useDoorAccess';
import { useDoorEvents } from '../../hooks/useDoorEvents';
import { useSession } from '../../lib/auth/session';
import { isPushAvailable, unregisterPushForLogout } from '../../lib/push/push';
import { PushToggle } from '../../components/more/PushToggle';
import { isTonight } from '../../lib/door/tonight';

export default function MoreScreen() {
  const router = useRouter();
  const { session, signOut } = useSession();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const canCheckIn = useDoorAccess() === 'allowed';
  const tonight = useDoorEvents().data?.find((e) => isTonight(e.startsAt, new Date()));

  const pushAvailable = isPushAvailable();

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      if (pushAvailable) {
        await unregisterPushForLogout().catch((error: unknown) => {
          console.warn('push token removal failed, logging out anyway', error);
        });
      }
      await signOut();
      router.replace('/login');
    } finally {
      setIsLoggingOut(false);
    }
  };

  const confirmLogout = () => {
    Alert.alert(
      'ออกจากระบบ?',
      'เครื่องนี้จะไม่ได้รับการแจ้งเตือนออเดอร์จนกว่าจะเข้าสู่ระบบอีกครั้ง',
      [
        { text: 'ยกเลิก', style: 'cancel' },
        { text: 'ออกจากระบบ', style: 'destructive', onPress: handleLogout },
      ],
    );
  };

  return (
    <View className="flex-1 bg-bg-app p-6 justify-between">
      <View className="gap-6 pt-12">
        <Text className="text-2xl font-sans-bold text-text-body">อื่นๆ</Text>
        <View className="bg-surface-card border border-line p-4 rounded-xl gap-1">
          <Text className="text-xs text-text-faint font-sans">พนักงาน</Text>
          <Text className="text-lg font-sans-bold text-text-body">
            {session?.staffName ?? 'พนักงาน'}
          </Text>
        </View>
        {pushAvailable && <PushToggle />}
        {canCheckIn && tonight ? (
          <DoorShortcutCard event={tonight} onOpen={() => router.push({ pathname: '/door/[eventId]', params: { eventId: tonight.id } })} />
        ) : null}
        {canCheckIn ? (
          <ListGroup>
            <ListGroup.Item onPress={() => router.push('/door')}>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle>ตรวจตั๋ว</ListGroup.ItemTitle>
                <ListGroup.ItemDescription>สแกน QR ตั๋วที่ประตู</ListGroup.ItemDescription>
              </ListGroup.ItemContent>
              <ListGroup.ItemSuffix />
            </ListGroup.Item>
          </ListGroup>
        ) : null}
      </View>

      <Button
        testID="logout-button"
        className="w-full bg-surface-raised border border-line rounded-xl items-center justify-center min-h-[52px]"
        isDisabled={isLoggingOut}
        onPress={confirmLogout}
      >
        {isLoggingOut ? (
          <Spinner size="sm" className="text-text-danger" />
        ) : (
          <Button.Label className="text-base font-sans-semibold text-text-danger">
            ออกจากระบบ
          </Button.Label>
        )}
      </Button>
    </View>
  );
}
