import { View } from 'react-native';
import { Button, Dialog } from 'heroui-native';

export interface DiscardCartDialogProps {
  isOpen: boolean;
  onStay: () => void;
  onDiscard: () => void;
}

/** CD-14 leave copy, now the "ทิ้งตะกร้า" confirm (C2). */
export function DiscardCartDialog({ isOpen, onStay, onDiscard }: Readonly<DiscardCartDialogProps>) {
  return (
    <Dialog isOpen={isOpen} onOpenChange={(open) => !open && onStay()}>
      <Dialog.Portal>
        <Dialog.Overlay />
        <Dialog.Content className="gap-3 bg-surface-overlay">
          <Dialog.Title className="text-lg font-sans-bold text-text-body">ยกเลิกตะกร้า?</Dialog.Title>
          <Dialog.Description className="text-sm font-sans text-text-muted">รายการในตะกร้าจะไม่ถูกส่ง</Dialog.Description>
          <View className="flex-row justify-end gap-2">
            <Button testID="discard-cancel" variant="secondary" className="min-h-11" onPress={onStay}>
              <Button.Label className="font-sans-semibold">อยู่ต่อ</Button.Label>
            </Button>
            <Button testID="discard-confirm" variant="danger" className="min-h-11" onPress={onDiscard}>
              <Button.Label className="font-sans-semibold">ทิ้งตะกร้า</Button.Label>
            </Button>
          </View>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  );
}
