import type { OrderLine, Ticket, TicketList } from '@bar/contracts';
import { changeNotices } from '../../../lib/tickets/change-notices';
import { getTicketDetailFixtures } from '../../../mocks/tickets';

const posCancel = (line: OrderLine, at: string): OrderLine => ({
  ...line,
  cancelledAt: at,
  cancellation: { at, reason: 'out_of_stock', by: null, system: false, approvedBy: null, selfApproved: true },
});

const list = (...items: Ticket[]): TicketList => ({ items });

/** #0048 T2, 2 lines, escalated at 20:30; the POS cancels โมฮิโต้ at 20:35 and resumes it. */
function scenario() {
  const { escalated, posFixAt } = getTicketDetailFixtures();
  const [mojito, second] = escalated.items;
  if (!mojito || !second) throw new Error('fixture lines');
  const resumed = (items: OrderLine[]): Ticket => ({ ...escalated, status: 'accepted', issue: null, items });
  return { escalated, mojito, second, posFixAt, resumed };
}

const fixed = { variant: 'default', label: 'POS แก้ #0048 แล้ว', description: 'โมฮิโต้ ถูกยกเลิก — แจ้งลูกค้าโต๊ะ T2' };

describe('BRIEF-060 §6 — changeNotices, POS-fixed rule R12 (AC 8a – 8c)', () => {
  it('8a: escalated issue → accepted with a line cancelled by the POS after the escalation → one info notice', () => {
    const { escalated, mojito, second, posFixAt, resumed } = scenario();
    expect(changeNotices(list(escalated), list(resumed([posCancel(mojito, posFixAt), second])))).toEqual([fixed]);
  });

  it('8b: the cancelled line already in `before` → same notice (rule is at > escalatedAt)', () => {
    const { escalated, mojito, second, posFixAt, resumed } = scenario();
    const before: Ticket = { ...escalated, items: [posCancel(mojito, posFixAt), second] };
    expect(changeNotices(list(before), list(resumed([posCancel(mojito, posFixAt), second])))).toEqual([fixed]);
  });

  it('8b: accepted with no newly cancelled line → "POS แก้ #0048 แล้ว" only', () => {
    const { escalated, mojito, second, resumed } = scenario();
    expect(changeNotices(list(escalated), list(resumed([mojito, second])))).toEqual([
      { variant: 'default', label: 'POS แก้ #0048 แล้ว' },
    ]);
  });

  it('8b: `before` not escalated → none', () => {
    const { escalated, mojito, second, posFixAt, resumed } = scenario();
    const notEscalated: Ticket = { ...escalated, issue: escalated.issue ? { ...escalated.issue, escalatedAt: null } : null };
    expect(changeNotices(list(notEscalated), list(resumed([posCancel(mojito, posFixAt), second])))).toEqual([]);
  });

  it('a cancel before the escalation is not named; several items are joined with ", "; a ticket gone from `after` → none', () => {
    const { escalated, mojito, second, posFixAt, resumed } = scenario();
    const early = posCancel(mojito, '2026-12-11T13:00:00.000Z');
    expect(changeNotices(list(escalated), list(resumed([early, second])))).toEqual([
      { variant: 'default', label: 'POS แก้ #0048 แล้ว' },
    ]);
    expect(changeNotices(list(escalated), list(resumed([posCancel(mojito, posFixAt), posCancel(second, posFixAt)])))).toEqual([
      { ...fixed, description: `โมฮิโต้, ${second.name} ถูกยกเลิก — แจ้งลูกค้าโต๊ะ T2` },
    ]);
    expect(changeNotices(list(escalated), list())).toEqual([]);
  });

  it('8c: `before` undefined → [] · `before` deep-equals `after` → []', () => {
    const { escalated, mojito, second, posFixAt, resumed } = scenario();
    const after = list(resumed([posCancel(mojito, posFixAt), second]));
    expect(changeNotices(undefined, after)).toEqual([]);
    expect(changeNotices(list(escalated), list(structuredClone(escalated)))).toEqual([]);
  });
});
