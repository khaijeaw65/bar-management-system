import { useState } from 'react';
import { FlagIssueRequestSchema, type FlagIssueRequest, type TicketIssueReason } from '@bar/contracts';
import { ISSUE_COPY } from '../lib/tickets/issue-copy';

/**
 * Report-issue sheet state (issue·1, issue·4). Validates with the server's own schema, so the
 * phone never sends what the API would refuse; the message is CD-08's wording, not the schema's.
 */
export function useIssueForm() {
  const [reason, setReasonValue] = useState<TicketIssueReason | null>(null);
  const [itemId, setItemId] = useState<string | null>(null);
  const [note, setNoteText] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);

  /** A new reason may no longer need a note — drop the old error with it. */
  const setReason = (value: TicketIssueReason) => {
    setReasonValue(value);
    setNoteError(null);
  };

  const setNote = (text: string) => {
    setNoteText(text);
    setNoteError(null);
  };

  /** The request body, or null (and the field error) when it would be refused. */
  const toRequest = (): FlagIssueRequest | null => {
    if (!reason) return null;
    const detail = note.trim();
    const body = { reason, ...(itemId ? { itemId } : {}), ...(detail ? { note: detail } : {}) };
    const parsed = FlagIssueRequestSchema.safeParse(body);
    if (parsed.success) return parsed.data;
    setNoteError(ISSUE_COPY.noteRequired);
    return null;
  };

  return { reason, setReason, itemId, setItemId, note, setNote, noteError, toRequest };
}
