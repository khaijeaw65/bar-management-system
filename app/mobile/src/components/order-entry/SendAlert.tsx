import { View } from 'react-native';
import { Alert, Button } from 'heroui-native';
import type { SendAlertCopy } from '../../lib/order/send-copy';

export interface SendAlertProps {
  copy: SendAlertCopy;
  onBackToQueue: () => void;
}

/** Send failure in the cart sheet (CD-14 cart·5 / ·6 / ·7 / ·9 / ·11). The cart·6 retry lives in the footer. */
export function SendAlert({ copy, onBackToQueue }: Readonly<SendAlertProps>) {
  const action = copy.action?.kind === 'back' ? copy.action : null;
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
              onPress={onBackToQueue}
            >
              <Button.Label className="font-sans-semibold">{action.label}</Button.Label>
            </Button>
          </View>
        )}
      </Alert.Content>
    </Alert>
  );
}
