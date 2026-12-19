import { useRef, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Input } from 'heroui-native';
import { TicketCodeSchema, type PublicEvent } from '@bar/contracts';
import { useDoorCheck } from '../../hooks/useDoorCheck';
import { DoorDeniedBody } from './DoorDenied';
import { DoorResultCard } from './DoorResultCard';

/** CD-23 app·8: type the 6-letter code; the result card follows the same rules as on the scan screen. */
export function DoorTypeBody({ event }: Readonly<{ event: PublicEvent }>) {
  const router = useRouter();
  const input = useRef<TextInput>(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const door = useDoorCheck(event.id, event.title, () => {
    setValue('');
    input.current?.focus();
  });

  const submit = () => {
    const parsed = TicketCodeSchema.safeParse(value);
    setError(parsed.success ? null : (parsed.error.issues[0]?.message ?? null));
    if (parsed.success) void door.check(parsed.data);
  };

  if (door.forbidden) return <DoorDeniedBody />;
  return (
    <View className="flex-1 gap-3">
      <Text className="text-xl font-sans-bold text-text-body">พิมพ์รหัส 6 ตัว</Text>
      <Text className="text-xs font-sans text-text-muted">ตัวพิมพ์ใหญ่อัตโนมัติ · รหัสไม่มี I, O, 0, 1</Text>
      <Input
        ref={input}
        accessibilityLabel="รหัสตั๋ว"
        placeholder="เช่น K7Q2MD"
        maxLength={6}
        autoCapitalize="characters"
        autoCorrect={false}
        value={value}
        onChangeText={(text) => setValue(text.toUpperCase())}
      />
      {error ? <Text className="text-xs font-sans text-text-danger">{error}</Text> : null}
      <Button variant="primary" className="min-h-[52px] rounded-xl" isDisabled={door.checking} onPress={submit}>
        <Button.Label className="font-sans-semibold">ตรวจ</Button.Label>
      </Button>
      <Button variant="secondary" className="min-h-[52px] rounded-xl" onPress={() => router.back()}>
        <Button.Label className="font-sans-semibold">กลับไปสแกน</Button.Label>
      </Button>
      {door.card ? <DoorResultCard card={door.card} onNext={door.next} onDismiss={door.dismiss} /> : null}
    </View>
  );
}
