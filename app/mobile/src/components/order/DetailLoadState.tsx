import { View } from 'react-native';
import { Alert, Button, Skeleton } from 'heroui-native';
import { ISSUE_COPY } from '../../lib/tickets/issue-copy';

/** Detail while the ticket is not known: skeletons, or the load-failed Alert (+ retry when there is one). */
export function DetailLoadState({ isError, onRetry }: Readonly<{ isError: boolean; onRetry?: () => void }>) {
  if (!isError) {
    return (
      <View testID="detail-loading" className="p-4 gap-3">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} isLoading className="h-20 rounded-xl bg-surface-card" />
        ))}
      </View>
    );
  }
  return (
    <View className="flex-1 justify-center items-center p-6 gap-4">
      <Alert status="danger" className="w-full">
        <Alert.Content>
          <Alert.Title className="text-sm font-sans">{ISSUE_COPY.loadFailed}</Alert.Title>
        </Alert.Content>
      </Alert>
      {onRetry ? (
        <Button variant="secondary" className="min-h-[44px] px-6 rounded-xl" onPress={onRetry}>
          <Button.Label className="text-sm font-semibold font-sans">{ISSUE_COPY.retry}</Button.Label>
        </Button>
      ) : null}
    </View>
  );
}
