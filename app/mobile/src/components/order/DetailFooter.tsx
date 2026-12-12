import type { ReactNode } from 'react';
import { View, Text } from 'react-native';
import { Button, Spinner } from 'heroui-native';
import { router } from 'expo-router';
import type { Ticket } from '@bar/contracts';
import { useTicketAction } from '../../hooks/useTicketAction';
import { useIssueActions } from '../../hooks/useIssueActions';
import { ACTION_LABEL, nextAction } from '../../lib/tickets/next-action';
import { ISSUE_COPY } from '../../lib/tickets/issue-copy';
import { formatClock } from '../../lib/utils';

export interface DetailFooterProps {
  ticket: Ticket;
  canAct: boolean;
  readOnly: boolean;
  /** Venue mode, or null while unknown (no status step until known). */
  kitchenOn: boolean | null;
  onReport: () => void;
}

const BTN = 'min-h-[52px] rounded-xl';

function Bar({ children }: Readonly<{ children: ReactNode }>) {
  return <View className="absolute bottom-0 left-0 right-0 bg-surface-overlay border-t border-line px-4 pt-3 pb-7 gap-2">{children}</View>;
}

function Note({ text }: Readonly<{ text: string }>) {
  return <Text className="text-sm text-text-muted font-sans text-center">{text}</Text>;
}

/**
 * M3 status step + "รายงานปัญหา" (danger flex 1 + primary flex 1.4, CD-08 §7). "เสิร์ฟแล้ว" here
 * goes back to the queue; the served Toast is useTicketAction's (H4).
 */
function WorkingButtons({ ticket, kitchenOn, onReport }: Readonly<Omit<DetailFooterProps, 'canAct' | 'readOnly'>>) {
  const { mutate, isPending } = useTicketAction(ticket.id);
  const action = kitchenOn === null ? null : nextAction(ticket, kitchenOn);
  return (
    <View className="flex-row gap-3">
      <Button testID="detail-report-issue" variant="danger-soft" className={`flex-1 ${BTN}`} onPress={onReport}>
        <Button.Label className="font-semibold font-sans">{ISSUE_COPY.report}</Button.Label>
      </Button>
      {action ? (
        <Button testID="detail-action" variant="primary" isDisabled={isPending} className={`flex-[1.4] ${BTN}`} onPress={() => mutate(action, { onSuccess: () => action === 'send' && router.back() })}>
          {isPending ? <Spinner size="sm" /> : null}
          <Button.Label className="font-semibold font-sans">{ACTION_LABEL[action]}</Button.Label>
        </Button>
      ) : null}
    </View>
  );
}

/** Issue state (J2 E4): fix it here, or hand it to the POS — once. */
function IssueButtons({ ticket }: Readonly<{ ticket: Ticket }>) {
  const { resolve } = useIssueActions(ticket.id);
  const escalated = Boolean(ticket.issue?.escalatedAt);
  return (
    <>
      <View className="flex-row gap-3">
        {escalated ? null : (
          <Button testID="detail-resolve-escalate" variant="secondary" isDisabled={resolve.isPending} className={`flex-1 ${BTN}`} onPress={() => resolve.mutate({ resolution: 'escalate' })}>
            <Button.Label className="font-semibold font-sans">{ISSUE_COPY.escalate}</Button.Label>
          </Button>
        )}
        <Button testID="detail-resolve-substitute" variant="primary" isDisabled={resolve.isPending} className={`flex-[1.4] ${BTN}`} onPress={() => resolve.mutate({ resolution: 'substitute' })}>
          <Button.Label className="font-semibold font-sans">{ISSUE_COPY.substitute}</Button.Label>
        </Button>
      </View>
      <Note text={escalated ? ISSUE_COPY.substituteHint : ISSUE_COPY.posOnlyHint} />
    </>
  );
}

/** Sticky footer by state (detail·1–9, issue·2–3). */
export function DetailFooter({ ticket, canAct, readOnly, kitchenOn, onReport }: Readonly<DetailFooterProps>) {
  if (ticket.status === 'sent') {
    const at = ticket.sentAt ? ISSUE_COPY.sentAt(formatClock(ticket.sentAt)) : null;
    return <Bar><Note text={[at, ISSUE_COPY.noFurtherWork].filter(Boolean).join(' · ')} /></Bar>;
  }
  if (readOnly) return <Bar><Note text={ISSUE_COPY.readOnly} /></Bar>;
  if (!canAct || ticket.status === 'cancelled') return null;
  if (ticket.status === 'issue') return <Bar><IssueButtons ticket={ticket} /></Bar>;
  return <Bar><WorkingButtons ticket={ticket} kitchenOn={kitchenOn} onReport={onReport} /></Bar>;
}
