import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, FieldError, Label, RadioGroup, TextArea, TextField } from 'heroui-native';
import { TicketIssueReasonSchema, type Ticket } from '@bar/contracts';
import { useIssueForm } from '../../hooks/useIssueForm';
import { useIssueActions } from '../../hooks/useIssueActions';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { ISSUE_COPY, ISSUE_REASON_LABEL } from '../../lib/tickets/issue-copy';

export interface IssueSheetProps {
  ticket: Ticket;
  visible: boolean;
  onClose: () => void;
}

const REASONS = TicketIssueReasonSchema.options;

type Form = ReturnType<typeof useIssueForm>;

/** สาเหตุ + รายการที่มีปัญหา (ไม่บังคับ): only lines still to make can be picked. */
function ChoiceFields({ ticket, form }: Readonly<{ ticket: Ticket; form: Form }>) {
  const lines = ticket.items.filter((l) => l.cancelledAt === null);
  const pickReason = (value: string) => {
    const parsed = TicketIssueReasonSchema.safeParse(value);
    if (parsed.success) form.setReason(parsed.data);
  };
  return (
    <>
      <Label className="font-semibold font-sans">{ISSUE_COPY.reasonLabel}</Label>
      <RadioGroup value={form.reason ?? undefined} onValueChange={pickReason} className="gap-2">
        {REASONS.map((r) => (
          <RadioGroup.Item key={r} value={r} testID={`issue-reason-${r}`} className="min-h-[44px]">
            {ISSUE_REASON_LABEL[r]}
          </RadioGroup.Item>
        ))}
      </RadioGroup>
      <Label className="font-semibold font-sans mt-2">{ISSUE_COPY.itemLabel}</Label>
      <RadioGroup value={form.itemId ?? undefined} onValueChange={form.setItemId} className="gap-2">
        {lines.map((l) => (
          <RadioGroup.Item key={l.id} value={l.id} testID={`issue-item-${l.id}`} className="min-h-[44px]">
            {`${l.quantity}× ${l.name}`}
          </RadioGroup.Item>
        ))}
      </RadioGroup>
    </>
  );
}

/** The sheet's body is mounted only while open, so every opening starts from an empty form. */
function SheetBody({ ticket, onClose }: Readonly<Omit<IssueSheetProps, 'visible'>>) {
  const form = useIssueForm();
  const keyboard = useKeyboardInset();
  const { flag } = useIssueActions(ticket.id);
  // On 409 / network the sheet stays open with its input; the hook shows the M3 Toast (AC-7).
  const submit = () => {
    const body = form.toRequest();
    if (body) flag.mutate(body, { onSuccess: onClose });
  };

  // Inset on the full-screen container, so the sheet's 90% cap is taken from the space above the keyboard.
  return (
    <View className="flex-1 justify-end" style={{ paddingBottom: keyboard }}>
      <Pressable accessibilityLabel={ISSUE_COPY.cancel} className="absolute inset-0 bg-bg-sunken opacity-70" onPress={onClose} />
      <View testID="issue-sheet" className="bg-surface-overlay rounded-t-xl px-4 pt-3 pb-7 max-h-[90%]">
        <View className="self-center w-9 h-1 rounded-full bg-line-strong mb-3" />
        <Text className="text-lg font-bold text-text-body font-sans mb-2">{ISSUE_COPY.report}</Text>
        {/* Only the choices scroll: the note, its error and the buttons stay above the keyboard (CD-08 issue·4). */}
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-2 pb-2">
          <ChoiceFields ticket={ticket} form={form} />
        </ScrollView>
        <TextField isInvalid={form.noteError !== null} className="mt-2">
          <Label className="font-semibold font-sans">{ISSUE_COPY.noteLabel}</Label>
          <TextArea testID="issue-note" value={form.note} onChangeText={form.setNote} maxLength={500} placeholder={ISSUE_COPY.notePlaceholder} />
          <FieldError isInvalid={form.noteError !== null}>{form.noteError}</FieldError>
        </TextField>
        <View className="flex-row gap-3 pt-2">
          <Button testID="issue-cancel" variant="ghost" className="flex-1 min-h-[52px] rounded-xl" onPress={onClose}>
            <Button.Label className="font-semibold font-sans">{ISSUE_COPY.cancel}</Button.Label>
          </Button>
          <Button testID="issue-submit" variant="danger" isDisabled={!form.reason || flag.isPending} className="flex-[1.4] min-h-[52px] rounded-xl" onPress={submit}>
            <Button.Label className="font-semibold font-sans">{ISSUE_COPY.report}</Button.Label>
          </Button>
        </View>
      </View>
    </View>
  );
}

/** Report-issue sheet (issue·1, issue·4). RN `Modal`: HeroUI Native's BottomSheet needs @gorhom/bottom-sheet, not installed (brief §7). The body lifts itself by the keyboard height. */
export function IssueSheet({ ticket, visible, onClose }: Readonly<IssueSheetProps>) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {visible ? <SheetBody ticket={ticket} onClose={onClose} /> : null}
    </Modal>
  );
}
