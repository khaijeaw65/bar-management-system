import { View } from 'react-native';
import { Alert, Button } from 'heroui-native';
import type { SendAlertCopy } from '../../lib/order/send-copy';

export interface SendAlertProps {
  copy: SendAlertCopy;
  onRetry: () => void;
  onBackToQueue: () => void;
}

/** Send failure in the cart sheet (CD-14 cart·5 / ·6 / ·7 / ·9 / ·11). */
export function SendAlert({ copy, onRetry, onBackToQueue }: Readonly<SendAlertProps>) {
  const action = copy.action;
  return (
    <Alert testID="send-alert" status={copy.status} className="w-full">
      <Alert.Content className="gap-2">
        <Alert.Title className="text-sm font-sans-semibold">{copy.title}</Alert.Title>
        {copy.description && <Alert.Description className="text-sm font-sans">{copy.description}</Alert.Description>}
        {action && (
          <View className="flex-row">
            <Button
              variant="secondary"
              className="min-h-11"
              onPress={action.kind === 'retry' ? onRetry : onBackToQueue}
            >
              <Button.Label className="font-sans-semibold">{action.label}</Button.Label>
            </Button>
          </View>
        )}
      </Alert.Content>
    </Alert>
  );
}
