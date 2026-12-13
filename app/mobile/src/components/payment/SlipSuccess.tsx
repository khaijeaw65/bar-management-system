import { Text, View } from 'react-native';
import { Button } from 'heroui-native';
import type { Payment } from '@bar/contracts';
import { formatMoney } from '../../lib/order/money';

interface SlipSuccessProps {
  part: Payment;
  seat: string;
  /** Other parts of the bill still waiting for a transfer (split bill), amount summed. */
  remaining: { count: number; amount: string } | null;
  onBack: () => void;
}

/** scanner·7: the slip is confirmed. Closing the table stays on the POS (DR-027). */
export function SlipSuccess({ part, seat, remaining, onBack }: Readonly<SlipSuccessProps>) {
  const split = part.partCount > 1;
  const body = split && remaining
    ? `ส่วนที่ ${part.partNo}/${part.partCount} ชำระแล้ว · ${seat} ยังรอโอน ${formatMoney(remaining.amount)}`
    : `${seat} · ชำระแล้ว — ปิดโต๊ะที่ POS`;
  return (
    <View testID="slip-success" className="flex-1 items-center justify-center gap-3">
      <Text className="text-xl font-sans-semibold text-success text-center">{`ยืนยันสลิปแล้ว · ${formatMoney(part.amount)}`}</Text>
      <Text className="text-base font-sans text-success">ชำระแล้ว</Text>
      <Text className="text-sm font-sans text-text-muted text-center">{body}</Text>
      {split && remaining ? <Text className="text-xs font-sans text-text-muted text-center">สแกนส่วนที่เหลือได้จากสรุปโต๊ะเมื่อลูกค้าโอน</Text> : null}
      <Button size="lg" variant="primary" className="min-h-13 rounded-xl self-stretch" onPress={onBack}>
        <Button.Label className="font-sans-semibold">กลับไปที่โต๊ะ</Button.Label>
      </Button>
    </View>
  );
}
