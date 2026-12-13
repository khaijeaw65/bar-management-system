import { View } from 'react-native';
import { Alert, Chip } from 'heroui-native';
import type { Ticket } from '@bar/contracts';
import { ISSUE_COPY, issueSummary } from '../../lib/tickets/issue-copy';

/** Issue state (issue·2 / issue·3): what is wrong, and the "ส่งให้ POS แล้ว" badge once escalated. */
export function IssueAlert({ ticket }: Readonly<{ ticket: Ticket }>) {
  const issue = ticket.issue;
  if (ticket.status !== 'issue' || !issue) return null;
  const summary = issueSummary(ticket);

  return (
    <View className="gap-2">
      <Alert testID="detail-issue-alert" status="warning" className="w-full">
        <Alert.Content>
          <Alert.Title className="text-sm font-bold font-sans">{ISSUE_COPY.alertTitle}</Alert.Title>
          {summary ? <Alert.Description className="text-sm font-sans">{summary}</Alert.Description> : null}
          {issue.note ? <Alert.Description className="text-xs font-sans">{issue.note}</Alert.Description> : null}
        </Alert.Content>
      </Alert>
      {issue.escalatedAt ? (
        <Chip testID="detail-escalated-badge" className="self-start px-2 py-0.5 rounded-full bg-status-making-bg">
          <Chip.Label className="text-xs font-semibold font-sans text-status-making-fg">{ISSUE_COPY.escalated}</Chip.Label>
        </Chip>
      ) : null}
    </View>
  );
}
