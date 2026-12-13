import { View, Text } from 'react-native';
import type { OrderLine } from '@bar/contracts';
import { cancellationLine } from '../../lib/tickets/issue-copy';

/** One ticket line on detail: wraps fully (CD-08 §9), cancelled lines struck with who / why. */
export function DetailLine({ line }: Readonly<{ line: OrderLine }>) {
  const cancelled = cancellationLine(line);
  const isCancelled = line.cancelledAt !== null;
  const muted = isCancelled ? 'text-text-faint' : 'text-text-muted';

  return (
    <View testID={`detail-line-${line.id}`} className="bg-surface-card border border-line rounded-xl p-3 gap-1">
      <Text
        testID={isCancelled ? `cancelled-line-${line.id}` : undefined}
        className={`text-base font-semibold font-sans ${isCancelled ? 'line-through text-text-faint' : 'text-text-body'}`}
      >
        {line.quantity}× {line.name} · {line.variantName}
      </Text>
      {line.modifiers.length > 0 && (
        <Text className={`text-sm font-sans ${muted}`}>{line.modifiers.map((m) => m.name).join(', ')}</Text>
      )}
      {line.notes ? <Text className={`text-sm font-sans ${muted}`}>หมายเหตุ: {line.notes}</Text> : null}
      {line.orderedByName ? (
        <Text className={`text-xs font-sans ${muted}`}>สั่งโดย {line.orderedByName}</Text>
      ) : null}
      {cancelled ? <Text className="text-xs font-semibold text-text-danger font-sans">{cancelled}</Text> : null}
    </View>
  );
}
