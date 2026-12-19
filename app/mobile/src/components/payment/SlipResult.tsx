import { Text, View } from 'react-native';
import { Alert, Button } from 'heroui-native';
import type { SlipAction, SlipOutcome } from '../../lib/payments/slip-copy';

/** One rejection: an Alert over the paused camera (`alert`) or the whole result panel (`panel`). Never a confirm button. */
export function SlipResult({ outcome, onAction }: Readonly<{ outcome: SlipOutcome; onAction: (action: SlipAction) => void }>) {
  const { secondary, secondaryLabel } = outcome;
  return (
    <Alert status={outcome.tone === 'info' || outcome.tone === 'neutral' ? 'default' : outcome.tone} className="w-full">
      <Alert.Content>
        <Alert.Title className="text-base font-sans-semibold">{outcome.title}</Alert.Title>
        <Alert.Description className="text-sm font-sans">{outcome.body}</Alert.Description>
        {outcome.note ? <Text className="text-xs text-text-muted font-sans mt-2">{outcome.note}</Text> : null}
      </Alert.Content>
      <View className="gap-2 mt-3">
        <Button size="lg" variant="primary" onPress={() => onAction(outcome.primary)}>
          <Button.Label className="font-sans-semibold">{outcome.primaryLabel}</Button.Label>
        </Button>
        {secondary && secondaryLabel ? (
          <Button variant="ghost" onPress={() => onAction(secondary)}><Button.Label className="font-sans">{secondaryLabel}</Button.Label></Button>
        ) : null}
      </View>
    </Alert>
  );
}
