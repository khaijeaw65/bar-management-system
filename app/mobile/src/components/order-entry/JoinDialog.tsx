import { Text, View } from 'react-native';
import { Button, Dialog } from 'heroui-native';
import type { JoinOffer } from '../../hooks/useOpenSeat';
import { formatClock } from '../../lib/utils/format';

export interface JoinDialogProps {
  offer: JoinOffer | null;
  onJoin: () => void;
  onChooseOther: () => void;
}

/** CD-14 J2·4b / §9: never join a table silently. Rows the server did not send (`openedBy`, `guestLabel`) are left out. */
function JoinBody({ offer, onJoin, onChooseOther }: Readonly<{ offer: JoinOffer } & Omit<JoinDialogProps, 'offer'>>) {
  const { visit } = offer;
  const guestLabel = visit.guestLabel;
  return (
    <>
      <Dialog.Title className="text-lg font-sans-bold text-text-body">{`${offer.seat.label} เพิ่งถูกเปิดไปแล้ว`}</Dialog.Title>
      <View className="gap-1">
        {visit.openedBy ? <Text className="text-sm font-sans text-text-body">{`เปิดโดย ${visit.openedBy.displayName}`}</Text> : null}
        <Text className="text-sm font-sans text-text-body">{`เวลา ${formatClock(visit.openedAt)}`}</Text>
        {guestLabel ? <Text className="text-sm font-sans text-text-body">{`แขก ${guestLabel}`}</Text> : null}
      </View>
      <Dialog.Description className="text-sm font-sans text-text-muted">
        ถ้าเป็นลูกค้ากลุ่มเดียวกัน ออเดอร์จะเข้าบิลเดียวกัน — ถ้าเป็นคนละกลุ่ม ให้เลือกโต๊ะอื่น
      </Dialog.Description>
      <View className="gap-2">
        <Button testID="join-confirm" variant="primary" size="lg" className="min-h-13" onPress={onJoin}>
          <Button.Label className="font-sans-semibold">{guestLabel ? `สั่งเข้าโต๊ะเดิม (กลุ่ม${guestLabel})` : 'สั่งเข้าโต๊ะเดิม'}</Button.Label>
        </Button>
        <Button testID="join-other" variant="secondary" size="lg" className="min-h-13" onPress={onChooseOther}>
          <Button.Label className="font-sans-semibold">เลือกโต๊ะอื่น</Button.Label>
        </Button>
      </View>
    </>
  );
}

export function JoinDialog({ offer, onJoin, onChooseOther }: Readonly<JoinDialogProps>) {
  return (
    <Dialog isOpen={offer !== null} onOpenChange={(open) => !open && onChooseOther()}>
      <Dialog.Portal>
        <Dialog.Overlay />
        <Dialog.Content className="gap-3 bg-surface-overlay">{offer && <JoinBody offer={offer} onJoin={onJoin} onChooseOther={onChooseOther} />}</Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  );
}
