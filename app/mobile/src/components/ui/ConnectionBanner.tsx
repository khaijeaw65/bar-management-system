import { Alert } from 'heroui-native';

/** queue·6 / tables·7: socket down > 3 s. Same title everywhere, body says what may be stale. */
export function ConnectionBanner({ body, testID }: Readonly<{ body: string; testID?: string }>) {
  return (
    <Alert testID={testID} status="warning" className="w-full">
      <Alert.Content>
        <Alert.Title className="text-sm font-sans">การเชื่อมต่อขาด</Alert.Title>
        <Alert.Description className="text-xs font-sans">{body}</Alert.Description>
      </Alert.Content>
    </Alert>
  );
}
