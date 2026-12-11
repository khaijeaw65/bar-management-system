import type { OrderLine, Ticket, TicketList } from '@bar/contracts';
import { changeNotices, departedPending } from '../../../lib/tickets/change-notices';
import { getFreshMockTickets } from '../../../mocks/tickets';

const staffBeam = { staffId: '00000000-0000-4000-8000-000000000001', displayName: 'บีม' };
const now = '2026-12-11T14:05:00.000Z';

function fixture(orderNumber: number): Ticket {
  const t = getFreshMockTickets().items.find((x) => x.orderNumber === orderNumber);
  if (!t) throw new Error(`fixture #${orderNumber} missing`);
  return t;
}

const cancel = (line: OrderLine, system: boolean): OrderLine => ({
  ...line,
  cancelledAt: now,
  cancellation: {
    at: now,
    reason: 'out_of_stock',
    by: system ? null : staffBeam,
    system,
    approvedBy: null,
    selfApproved: false,
  },
});

const withLine = (t: Ticket, index: number, map: (l: OrderLine) => OrderLine): Ticket => ({
  ...t,
  items: t.items.map((l, i) => (i === index ? map(l) : l)),
});

const list = (...items: Ticket[]): TicketList => ({ items });

/** #0044 T3 accepted (line 0 = จินโทนิค, line 2 already cancelled by POS). */
const t44 = fixture(44);
/** #0048 T2 issue (line 0 = โมฮิโต้), escalated to the POS. */
const t48: Ticket = {
  ...fixture(48),
  issue: {
    reason: 'out_of_stock',
    itemId: null,
    note: null,
    reportedBy: staffBeam,
    escalatedAt: now,
  },
};

describe('changeNotices (BRIEF-060 AC-8)', () => {
  it('(a) B2: a ticket that left the queue is diffed through its final state → warning Toast', () => {
    const t43 = fixture(43);
    const gone: Ticket = { ...t43, status: 'cancelled', items: t43.items.map((l) => cancel(l, true)) };
    expect(changeNotices(list(t43, t44), list(t44), [gone])).toEqual([
      { variant: 'warning', label: 'สิงห์ หมด — ยกเลิกอัตโนมัติ 1 รายการ', description: '#0043 · แจ้งลูกค้าโต๊ะ C2' },
      { variant: 'warning', label: 'ไฮเนเก้น หมด — ยกเลิกอัตโนมัติ 1 รายการ', description: '#0043 · แจ้งลูกค้าโต๊ะ C2' },
    ]);
  });

  it('B2: departedPending lists only pending tickets that left the queue (sold-out voids only those)', () => {
    const t43 = fixture(43);
    expect(departedPending(list(t43, t44), list())).toEqual([t43]);
    expect(departedPending(list(t43, t44), list(t43, t44))).toEqual([]);
    expect(departedPending(undefined, list())).toEqual([]);
  });

  it('(a) a line newly cancelled by the system → one warning Toast naming seat + item', () => {
    const before = list(t44);
    const after = list(withLine(t44, 0, (l) => cancel(l, true)));
    expect(changeNotices(before, after)).toEqual([
      { variant: 'warning', label: 'จินโทนิค หมด — ยกเลิกอัตโนมัติ 1 รายการ', description: '#0044 · แจ้งลูกค้าโต๊ะ T3' },
    ]);
  });

  it('(a) on a split order the sold-out Toast names the station (R18)', () => {
    const food: Ticket = { ...fixture(45), orderId: t44.orderId, station: 'food' };
    const before = list(t44, food);
    const after = list(withLine(t44, 0, (l) => cancel(l, true)), food);
    expect(changeNotices(before, after)).toEqual([
      { variant: 'warning', label: 'จินโทนิค หมด — ยกเลิกอัตโนมัติ 1 รายการ', description: '#0044 · บาร์ · แจ้งลูกค้าโต๊ะ T3' },
    ]);
  });

  it('(a) a line cancelled by the POS (system=false) on a normal ticket → no sold-out Toast', () => {
    const before = list(t44);
    const after = list(withLine(t44, 0, (l) => cancel(l, false)));
    expect(changeNotices(before, after)).toEqual([]);
  });

  it('(b) escalated issue → accepted with a newly cancelled line → one info Toast "POS แก้ #n แล้ว" naming item + seat', () => {
    const before = list(t48);
    const resolved: Ticket = withLine({ ...t48, status: 'accepted', issue: null }, 0, (l) => cancel(l, false));
    expect(changeNotices(before, list(resolved))).toEqual([
      { variant: 'default', label: 'POS แก้ #0048 แล้ว', description: 'โมฮิโต้ ถูกยกเลิก — แจ้งลูกค้าโต๊ะ T2' },
    ]);
  });

  it('(b) escalated issue → accepted without a cancelled line → "POS แก้ #n แล้ว" only', () => {
    const before = list(t48);
    const after = list({ ...t48, status: 'accepted', issue: null });
    expect(changeNotices(before, after)).toEqual([{ variant: 'default', label: 'POS แก้ #0048 แล้ว' }]);
  });

  it('(b) a non-escalated issue that goes back to accepted (the phone fixed it) → no Toast', () => {
    const notEscalated: Ticket = { ...t48, issue: t48.issue ? { ...t48.issue, escalatedAt: null } : null };
    expect(changeNotices(list(notEscalated), list({ ...notEscalated, status: 'accepted', issue: null }))).toEqual([]);
  });

  it('(c) first load (no before) → no notices', () => {
    const after = list(withLine(t44, 0, (l) => cancel(l, true)), { ...t48, status: 'accepted', issue: null });
    expect(changeNotices(undefined, after)).toEqual([]);
  });

  it('(d) the same refetch twice → no duplicate Toast', () => {
    const before = list(t44);
    const after = list(withLine(t44, 0, (l) => cancel(l, true)));
    expect(changeNotices(before, after)).toHaveLength(1);
    expect(changeNotices(after, after)).toEqual([]);
    expect(changeNotices(after, { items: after.items.map((t) => ({ ...t })) })).toEqual([]);
  });

  it('an already-cancelled line and a brand-new ticket never notify', () => {
    const fresh = withLine(fixture(46), 0, (l) => cancel(l, true));
    expect(changeNotices(list(t44), list(t44, fresh))).toEqual([]);
  });
});
