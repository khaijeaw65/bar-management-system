import { Text, View } from 'react-native';
import { Button, Chip } from 'heroui-native';
import type { DoorCard, DoorTone } from '../../lib/door/copy';

const TONE: Record<DoorTone, { border: string; chip: string; label: string }> = {
  success: { border: 'border-success', chip: 'bg-success-bg', label: 'text-success-fg' },
  warning: { border: 'border-warning', chip: 'bg-warning-bg', label: 'text-warning-fg' },
  danger: { border: 'border-danger', chip: 'bg-danger-bg', label: 'text-danger-fg' },
  neutral: { border: 'border-line-strong', chip: 'bg-status-neutral-bg', label: 'text-status-neutral-fg' },
};

interface DoorResultCardProps {
  card: DoorCard;
  onNext: () => void;
  onDismiss: () => void;
}

/** Bottom card over the camera (app·4–7): border colour and badge text both carry the outcome. */
export function DoorResultCard({ card, onNext, onDismiss }: Readonly<DoorResultCardProps>) {
  const tone = TONE[card.tone];
  const valid = card.tone === 'success';
  return (
    <View className={`absolute bottom-0 left-0 right-0 gap-2 rounded-2xl border-2 bg-surface-card p-4 ${tone.border}`}>
      <View className="flex-row items-center justify-between">
        <Chip className={tone.chip}>
          <Chip.Label className={tone.label}>{card.badge}</Chip.Label>
        </Chip>
        <Text className="text-xl font-sans-bold text-text-body">{card.code}</Text>
      </View>
      {card.title ? <Text className="text-base font-sans-semibold text-text-body">{card.title}</Text> : null}
      {card.sub ? <Text className="text-base font-sans-semibold text-text-body">{card.sub}</Text> : null}
      <Text className="text-sm font-sans text-text-muted">{card.body}</Text>
      {card.next ? (
        <Button variant="primary" className="min-h-[52px] rounded-xl" onPress={onNext}>
          <Button.Label className="font-sans-semibold">{`ใบถัดไป (${card.next})`}</Button.Label>
        </Button>
      ) : null}
      {valid ? (
        <Text className="text-center text-xs font-sans text-text-faint">กลับไปสแกนใน 2 วิ</Text>
      ) : (
        <Button variant="secondary" className="min-h-[52px] rounded-xl" onPress={onDismiss}>
          <Button.Label className="font-sans-semibold">สแกนใบถัดไป</Button.Label>
        </Button>
      )}
    </View>
  );
}
