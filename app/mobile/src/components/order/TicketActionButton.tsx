import { Button, Spinner } from 'heroui-native';
import type { Ticket } from '@bar/contracts';
import { ACTION_LABEL, type NextAction } from '../../lib/tickets/next-action';

export interface TicketActionButtonProps {
  ticket: Pick<Ticket, 'id'>;
  action: NextAction;
  isPending: boolean;
  onPress: () => void;
  /** `card`: bottom-left, ≤ 190 px (R7, CD-08 §7). `footer`: detail footer, flex 1.4, 52 px (CD-08 §7). */
  variant?: 'card' | 'footer';
}

const LOOK = {
  card: { testID: (id: string) => `ticket-action-${id}`, root: 'self-start max-w-[190px] min-h-[44px] mt-1 px-5 rounded-xl', label: 'text-sm font-semibold font-sans' },
  footer: { testID: () => 'detail-action', root: 'flex-[1.4] min-h-[52px] rounded-xl', label: 'font-semibold font-sans' },
} as const;

/** One status step. The caller owns the mutation, so the card's screen-reader action and the detail footer run the same one. */
export function TicketActionButton({ ticket, action, isPending, onPress, variant = 'card' }: Readonly<TicketActionButtonProps>) {
  const look = LOOK[variant];
  return (
    <Button
      testID={look.testID(ticket.id)}
      variant="primary"
      size="md"
      isDisabled={isPending}
      accessibilityState={{ busy: isPending, disabled: isPending }}
      className={look.root}
      onPress={onPress}
    >
      {isPending && <Spinner size="sm" />}
      <Button.Label className={look.label}>{ACTION_LABEL[action]}</Button.Label>
    </Button>
  );
}
