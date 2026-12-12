import { Pressable, Text, View } from 'react-native';
import { Checkbox, FieldError, RadioGroup, cn } from 'heroui-native';
import type { MenuModifierGroup, MenuModifierOption } from '@bar/contracts';
import { groupLabel, groupMaxNote, isOptionDisabled, type ItemDraft } from '../../lib/order/item-draft';
import { formatMoney } from '../../lib/order/money';

export interface OptionGroupProps {
  group: MenuModifierGroup;
  draft: ItemDraft;
  error: string | null;
  onToggle: (optionId: string) => void;
}

function priceNote(option: MenuModifierOption): string | null {
  return option.priceDelta === '0.00' ? null : `+${formatMoney(option.priceDelta)}`;
}

function rowClass(selected: boolean, invalid: boolean) {
  return cn(
    'min-h-12 px-3 rounded-xl border flex-row items-center gap-3',
    selected ? 'bg-accent-soft border-line-accent' : invalid ? 'border-danger' : 'border-line',
  );
}

function OptionText({ option }: Readonly<{ option: MenuModifierOption }>) {
  const note = priceNote(option);
  return (
    <>
      <Text className={cn('flex-1 text-base font-sans', option.isAvailable ? 'text-text-body' : 'text-text-faint')}>
        {option.isAvailable ? option.name : `${option.name} (หมด)`}
      </Text>
      {note && <Text className="text-sm font-sans text-text-muted tabular-nums">{note}</Text>}
    </>
  );
}

/** One modifier group: RadioGroup when maxSelect = 1, otherwise Checkbox rows (no CheckboxGroup in 1.0.10). */
export function OptionGroup({ group, draft, error, onToggle }: Readonly<OptionGroupProps>) {
  const chosen = group.options.find((option) => draft.optionIds.includes(option.id));
  const maxNote = groupMaxNote(draft, group);
  return (
    <View className="gap-2" testID={`option-group-${group.id}`}>
      <Text className="text-sm font-sans-semibold text-text-muted">{`${group.name} · ${groupLabel(group)}`}</Text>
      {group.maxSelect === 1 ? (
        <RadioGroup value={chosen?.id} onValueChange={onToggle} isInvalid={error !== null} className="gap-2">
          {group.options.map((option) => (
            <RadioGroup.Item
              key={option.id}
              value={option.id}
              isDisabled={isOptionDisabled(draft, group, option)}
              className={rowClass(chosen?.id === option.id, error !== null)}
            >
              <OptionText option={option} />
            </RadioGroup.Item>
          ))}
        </RadioGroup>
      ) : (
        group.options.map((option) => {
          const selected = draft.optionIds.includes(option.id);
          const disabled = isOptionDisabled(draft, group, option);
          return (
            <Pressable
              key={option.id}
              disabled={disabled}
              onPress={() => onToggle(option.id)}
              className={cn(rowClass(selected, error !== null), disabled && 'opacity-50')}
            >
              <Checkbox isSelected={selected} isDisabled={disabled} onSelectedChange={() => onToggle(option.id)} />
              <OptionText option={option} />
            </Pressable>
          );
        })
      )}
      {maxNote && <Text className="text-xs font-sans text-text-muted">{maxNote}</Text>}
      {error && <FieldError isInvalid>{error}</FieldError>}
    </View>
  );
}
