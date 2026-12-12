import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Button, Chip, Input, cn, useBottomSheetAwareHandlers } from 'heroui-native';

export interface NamePickerProps {
  /** Names already used in this visit's cart — they live only in the cart (brief §2). */
  names: string[];
  value: string | null;
  onChange: (name: string | null) => void;
}

const NAME_MAX = 30;

interface NameChipProps {
  name: string;
  selected: boolean;
  onPress: () => void;
}

function NameChip({ name, selected, onPress }: Readonly<NameChipProps>) {
  return (
    <Chip
      accessibilityState={{ selected }}
      onPress={onPress}
      className={cn(
        'px-4 rounded-full border min-h-11',
        selected ? 'bg-accent-soft border-accent' : 'bg-surface-card border-line',
      )}
    >
      <Chip.Label className={cn('text-sm font-sans', selected ? 'text-text-accent' : 'text-text-muted')}>
        {name}
      </Chip.Label>
    </Chip>
  );
}

interface NewNameInputProps {
  value: string;
  onChange: (value: string) => void;
  onCommit: () => void;
}

function NewNameInput({ value, onChange, onCommit }: Readonly<NewNameInputProps>) {
  // Lifts the sheet above the keyboard (HeroUI's sheet-aware focus handlers; no direct gorhom import, DR-050).
  const keyboard = useBottomSheetAwareHandlers();
  return (
    <View className="flex-row gap-2 items-center">
      <Input
        autoFocus
        value={value}
        onChangeText={onChange}
        maxLength={NAME_MAX}
        placeholder="ชื่อลูกค้า"
        onFocus={keyboard.onFocus}
        onBlur={keyboard.onBlur}
        onSubmitEditing={onCommit}
        className="flex-1 min-h-11 font-sans"
      />
      <Button variant="secondary" className="min-h-11" onPress={onCommit}>
        <Button.Label className="font-sans">ตกลง</Button.Label>
      </Button>
    </View>
  );
}

/** "สั่งโดย" chips + "+ ชื่อใหม่"; tapping the chosen name again clears it. */
export function NamePicker({ names, value, onChange }: Readonly<NamePickerProps>) {
  const [draftName, setDraftName] = useState<string | null>(null);
  const shown = value && !names.includes(value) ? [...names, value] : names;
  const commit = () => {
    if (draftName === null) return;
    const name = draftName.trim();
    if (name.length > 0) onChange(name.slice(0, NAME_MAX));
    setDraftName(null);
  };
  return (
    <View className="gap-2">
      <Text className="text-sm font-sans-semibold text-text-muted">สั่งโดย</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-2"
        keyboardShouldPersistTaps="handled"
      >
        {shown.map((name) => (
          <NameChip
            key={name}
            name={name}
            selected={name === value}
            onPress={() => onChange(name === value ? null : name)}
          />
        ))}
        {draftName === null && (
          <Chip
            onPress={() => setDraftName('')}
            className="px-4 rounded-full border border-line min-h-11 bg-surface-card"
          >
            <Chip.Label className="text-sm font-sans text-text-muted">+ ชื่อใหม่</Chip.Label>
          </Chip>
        )}
      </ScrollView>
      {draftName !== null && <NewNameInput value={draftName} onChange={setDraftName} onCommit={commit} />}
    </View>
  );
}
