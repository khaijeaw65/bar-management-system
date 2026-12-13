import { Alert } from 'heroui-native';
import type { SendAlertCopy } from '../../lib/order/send-copy';

export interface SendAlertProps {
  copy: SendAlertCopy;
}

/** Send failure in the cart sheet (CD-14 cart·5 / ·6 / ·7 / ·9 / ·11). No buttons: the action sits in the footer. */
export function SendAlert({ copy }: Readonly<SendAlertProps>) {
  return (
    <Alert testID="send-alert" status={copy.status} className="w-full">
      <Alert.Content className="gap-2">
        <Alert.Title className="text-sm font-sans-semibold">{copy.title}</Alert.Title>
        {copy.description && <Alert.Description className="text-sm font-sans">{copy.description}</Alert.Description>}
      </Alert.Content>
    </Alert>
  );
}
