import { Chip } from 'heroui-native';
import { useVisit } from '../../hooks/useVisit';
import { formatMoney } from '../../lib/order/money';
import { pendingPromptPayParts, pendingPromptPayTotal } from '../../lib/payments/pending-parts';

/**
 * CD-29 U4 chip in the sheet header (`Screen.dc.html:33`): "รอโอน ฿…" once the visit loads, "รอโอน" while it
 * loads or after a failure, and no chip when the loaded visit has 0 offered parts (brief §2 Rev 7).
 */
export function SummaryPaymentChip({ visitId }: Readonly<{ visitId: string }>) {
  const visit = useVisit(visitId);
  const offered = visit.data ? pendingPromptPayParts(visit.data) : null;
  if (offered?.length === 0) return null;
  const label = offered ? `รอโอน ${formatMoney(pendingPromptPayTotal(offered))}` : 'รอโอน';
  return (
    <Chip testID="summary-payment-chip" className="rounded-full">
      <Chip.Label className="text-xs font-sans">{label}</Chip.Label>
    </Chip>
  );
}
