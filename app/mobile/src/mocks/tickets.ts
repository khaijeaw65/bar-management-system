import type { FlagIssueRequest, OrderLine, ResolveIssueRequest, Ticket, TicketList } from '@bar/contracts';
import { ApiError } from '../lib/api/client';
import { getMockVenue } from './venue';

const sharedOrderId = '11111111-1111-4111-8111-111111111111';
const staffBeam = { staffId: '00000000-0000-4000-8000-000000000001', displayName: 'บีม' };

export const minutesAgo = (mins: number) => new Date(Date.now() - mins * 60 * 1000).toISOString();

let mockError = false;
let mockDelayMs = process.env.NODE_ENV === 'test' ? 0 : 300;

export function setMockTicketsError(error: boolean): void {
  mockError = error;
}

export function setMockDelayMs(ms: number): void {
  mockDelayMs = ms;
}

export function getFreshMockTickets(): TicketList {
  return {
    items: [
      // Ticket 1: Pending, Bar, Table T1 (shares orderId with Ticket 2)
      {
        id: 'a0000001-0000-4000-8000-000000000001',
        orderId: sharedOrderId,
        orderNumber: 42,
        station: 'bar',
        status: 'pending',
        seat: {
          id: 'e0000001-0000-4000-8000-000000000001',
          label: 'T1',
          kind: 'table',
        },
        items: [
          {
            id: 'b0000001-0000-4000-8000-000000000001',
            variantId: 'c0000001-0000-4000-8000-000000000001',
            name: 'ช้างดราฟต์',
            variantName: 'Pint',
            quantity: 2,
            unitPrice: '160.00',
            modifiers: [],
            lineTotal: '320.00',
            orderedByName: 'ต้น',
            notes: null,
            cancelledAt: null,
            cancellation: null,
            comp: null,
          },
        ],
        issue: null,
        acceptedBy: null,
        sentAt: null,
        createdAt: minutesAgo(2),
        updatedAt: minutesAgo(2),
      },
      // Ticket 2: Pending, Food, Table T1 (shares orderId with Ticket 1)
      {
        id: 'a0000001-0000-4000-8000-000000000002',
        orderId: sharedOrderId,
        orderNumber: 42,
        station: 'food',
        status: 'pending',
        seat: {
          id: 'e0000001-0000-4000-8000-000000000001',
          label: 'T1',
          kind: 'table',
        },
        items: [
          {
            id: 'b0000001-0000-4000-8000-000000000002',
            variantId: 'c0000001-0000-4000-8000-000000000002',
            name: 'ข้อไก่ทอด',
            variantName: 'จานปกติ',
            quantity: 1,
            unitPrice: '120.00',
            modifiers: [],
            lineTotal: '120.00',
            orderedByName: 'ต้น',
            notes: null,
            cancelledAt: null,
            cancellation: null,
            comp: null,
          },
        ],
        issue: null,
        acceptedBy: null,
        sentAt: null,
        createdAt: minutesAgo(2),
        updatedAt: minutesAgo(2),
      },
    // Ticket 3: Pending, Bar, Counter C2, orderedByName: null (1st without orderedByName)
    {
      id: 'a0000001-0000-4000-8000-000000000003',
      orderId: '22222222-2222-4222-8222-222222222222',
      orderNumber: 43,
      station: 'bar',
      status: 'pending',
      seat: {
        id: 'e0000001-0000-4000-8000-000000000002',
        label: 'C2',
        kind: 'counter',
      },
      items: [
        {
          id: 'b0000001-0000-4000-8000-000000000003',
          variantId: 'c0000001-0000-4000-8000-000000000003',
          name: 'สิงห์',
          variantName: 'ขวด',
          quantity: 1,
          unitPrice: '140.00',
          modifiers: [],
          lineTotal: '140.00',
          orderedByName: null,
          notes: null,
          cancelledAt: null,
          cancellation: null,
          comp: null,
        },
        {
          id: 'b0000001-0000-4000-8000-000000000004',
          variantId: 'c0000001-0000-4000-8000-000000000004',
          name: 'ไฮเนเก้น',
          variantName: 'ขวด',
          quantity: 2,
          unitPrice: '150.00',
          modifiers: [],
          lineTotal: '300.00',
          orderedByName: null,
          notes: null,
          cancelledAt: null,
          cancellation: null,
          comp: null,
        },
      ],
      issue: null,
      acceptedBy: null,
      sentAt: null,
      createdAt: minutesAgo(5),
      updatedAt: minutesAgo(5),
    },
    // Ticket 4: Accepted, Bar, Table T3, 4 lines (1 cancelled line) -> tests >3 lines (+ 1 รายการ) and cancelled strike-through
    {
      id: 'a0000001-0000-4000-8000-000000000004',
      orderId: '33333333-3333-4333-8333-333333333333',
      orderNumber: 44,
      station: 'bar',
      status: 'accepted',
      seat: {
        id: 'e0000001-0000-4000-8000-000000000003',
        label: 'T3',
        kind: 'table',
      },
      items: [
        {
          id: 'b0000001-0000-4000-8000-000000000005',
          variantId: 'c0000001-0000-4000-8000-000000000005',
          name: 'จินโทนิค',
          variantName: 'แก้ว',
          quantity: 1,
          unitPrice: '220.00',
          modifiers: [],
          lineTotal: '220.00',
          orderedByName: 'เจน',
          notes: null,
          cancelledAt: null,
          cancellation: null,
          comp: null,
        },
        {
          id: 'b0000001-0000-4000-8000-000000000006',
          variantId: 'c0000001-0000-4000-8000-000000000006',
          name: 'วิสกี้โซดา',
          variantName: 'แก้ว',
          quantity: 2,
          unitPrice: '240.00',
          modifiers: [],
          lineTotal: '480.00',
          orderedByName: 'เจน',
          notes: null,
          cancelledAt: null,
          cancellation: null,
          comp: null,
        },
        {
          id: 'b0000001-0000-4000-8000-000000000007',
          variantId: 'c0000001-0000-4000-8000-000000000007',
          name: 'โมฮิโต้',
          variantName: 'แก้ว',
          quantity: 1,
          unitPrice: '260.00',
          modifiers: [],
          lineTotal: '260.00',
          orderedByName: 'เจน',
          notes: null,
          cancelledAt: minutesAgo(10),
          cancellation: {
            at: minutesAgo(10),
            reason: 'guest_changed',
            by: staffBeam,
            system: false,
            approvedBy: null,
            selfApproved: true,
          },
          comp: null,
        },
        {
          id: 'b0000001-0000-4000-8000-000000000008',
          variantId: 'c0000001-0000-4000-8000-000000000008',
          name: 'มาการิต้า',
          variantName: 'แก้ว',
          quantity: 1,
          unitPrice: '280.00',
          modifiers: [],
          lineTotal: '280.00',
          orderedByName: 'เจน',
          notes: null,
          cancelledAt: null,
          cancellation: null,
          comp: null,
        },
      ],
      issue: null,
      acceptedBy: staffBeam,
      sentAt: null,
      createdAt: minutesAgo(15),
      updatedAt: minutesAgo(15),
    },
    // Ticket 5: Accepted, Food, Counter C5, orderedByName: null (2nd without orderedByName)
    {
      id: 'a0000001-0000-4000-8000-000000000005',
      orderId: '44444444-4444-4444-8444-444444444444',
      orderNumber: 45,
      station: 'food',
      status: 'accepted',
      seat: {
        id: 'e0000001-0000-4000-8000-000000000004',
        label: 'C5',
        kind: 'counter',
      },
      items: [
        {
          id: 'b0000001-0000-4000-8000-000000000009',
          variantId: 'c0000001-0000-4000-8000-000000000009',
          name: 'เฟรนช์ฟรายส์',
          variantName: 'จาน',
          quantity: 1,
          unitPrice: '100.00',
          modifiers: [],
          lineTotal: '100.00',
          orderedByName: null,
          notes: null,
          cancelledAt: null,
          cancellation: null,
          comp: null,
        },
        {
          id: 'b0000001-0000-4000-8000-000000000010',
          variantId: 'c0000001-0000-4000-8000-000000000010',
          name: 'ปีกไก่ทอด',
          variantName: 'จาน',
          quantity: 2,
          unitPrice: '140.00',
          modifiers: [],
          lineTotal: '280.00',
          orderedByName: null,
          notes: null,
          cancelledAt: null,
          cancellation: null,
          comp: null,
        },
        {
          id: 'b0000001-0000-4000-8000-000000000011',
          variantId: 'c0000001-0000-4000-8000-000000000011',
          name: 'ยำวุ้นเส้น',
          variantName: 'จาน',
          quantity: 1,
          unitPrice: '160.00',
          modifiers: [],
          lineTotal: '160.00',
          orderedByName: null,
          notes: null,
          cancelledAt: null,
          cancellation: null,
          comp: null,
        },
      ],
      issue: null,
      acceptedBy: staffBeam,
      sentAt: null,
      createdAt: minutesAgo(25),
      updatedAt: minutesAgo(25),
    },
    // Ticket 6: Ready, Bar, Table T4
    {
      id: 'a0000001-0000-4000-8000-000000000006',
      orderId: '55555555-5555-4555-8555-555555555555',
      orderNumber: 46,
      station: 'bar',
      status: 'ready',
      seat: {
        id: 'e0000001-0000-4000-8000-000000000005',
        label: 'T4',
        kind: 'table',
      },
      items: [
        {
          id: 'b0000001-0000-4000-8000-000000000012',
          variantId: 'c0000001-0000-4000-8000-000000000012',
          name: 'เนโกรนี',
          variantName: 'แก้ว',
          quantity: 1,
          unitPrice: '280.00',
          modifiers: [],
          lineTotal: '280.00',
          orderedByName: 'พีท',
          notes: null,
          cancelledAt: null,
          cancellation: null,
          comp: null,
        },
        {
          id: 'b0000001-0000-4000-8000-000000000013',
          variantId: 'c0000001-0000-4000-8000-000000000013',
          name: 'โอลด์แฟชั่น',
          variantName: 'แก้ว',
          quantity: 1,
          unitPrice: '300.00',
          modifiers: [],
          lineTotal: '300.00',
          orderedByName: 'พีท',
          notes: null,
          cancelledAt: null,
          cancellation: null,
          comp: null,
        },
      ],
      issue: null,
      acceptedBy: staffBeam,
      sentAt: null,
      createdAt: minutesAgo(40),
      updatedAt: minutesAgo(40),
    },
    // Ticket 7: Ready, Food, Counter C1
    {
      id: 'a0000001-0000-4000-8000-000000000007',
      orderId: '66666666-6666-4666-8666-666666666666',
      orderNumber: 47,
      station: 'food',
      status: 'ready',
      seat: {
        id: 'e0000001-0000-4000-8000-000000000006',
        label: 'C1',
        kind: 'counter',
      },
      items: [
        {
          id: 'b0000001-0000-4000-8000-000000000014',
          variantId: 'c0000001-0000-4000-8000-000000000014',
          name: 'หมูมะนาว',
          variantName: 'จาน',
          quantity: 1,
          unitPrice: '150.00',
          modifiers: [],
          lineTotal: '150.00',
          orderedByName: 'กอล์ฟ',
          notes: null,
          cancelledAt: null,
          cancellation: null,
          comp: null,
        },
      ],
      issue: null,
      acceptedBy: staffBeam,
      sentAt: null,
      createdAt: minutesAgo(55),
      updatedAt: minutesAgo(55),
    },
    // Ticket 8: Issue, Bar, Table T2 (issue filled)
    {
      id: 'a0000001-0000-4000-8000-000000000008',
      orderId: '77777777-7777-4777-8777-777777777777',
      orderNumber: 48,
      station: 'bar',
      status: 'issue',
      seat: {
        id: 'e0000001-0000-4000-8000-000000000007',
        label: 'T2',
        kind: 'table',
      },
      items: [
        {
          id: 'b0000001-0000-4000-8000-000000000015',
          variantId: 'c0000001-0000-4000-8000-000000000015',
          name: 'โมฮิโต้',
          variantName: 'แก้ว',
          quantity: 2,
          unitPrice: '260.00',
          modifiers: [],
          lineTotal: '520.00',
          orderedByName: 'มิน',
          notes: 'หวานน้อย',
          cancelledAt: null,
          cancellation: null,
          comp: null,
        },
      ],
      issue: {
        reason: 'out_of_stock',
        itemId: null,
        note: 'ใบสะระแหน่หมด',
        reportedBy: staffBeam,
        escalatedAt: null,
      },
      acceptedBy: staffBeam,
      sentAt: null,
      createdAt: minutesAgo(75),
      updatedAt: minutesAgo(75),
    },
  ],
  };
}

export const mockTickets: TicketList = getFreshMockTickets();

let mockState: TicketList | null = null;

function currentMockState(): TicketList {
  mockState ??= getFreshMockTickets();
  return mockState;
}

/** Every ticket the mock knows, `sent` included — `GET /orders/:id` reads from here. */
export function mockTicketSnapshot(): TicketList {
  return currentMockState();
}

/** Back to the fixtures — tests call this so transitions never leak between cases. */
export function resetMockTickets(): void {
  mockState = null;
}

export async function fetchMockTickets(): Promise<TicketList> {
  if (mockDelayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, mockDelayMs));
  }
  if (mockError) {
    throw new Error('โหลดออเดอร์ไม่สำเร็จ');
  }
  return { items: currentMockState().items.filter((t) => t.status !== 'sent') };
}

/** Every mock ticket of one seat, served ones included — the table summary reads this. */
export function mockTicketsForSeat(seatId: string): Ticket[] {
  return currentMockState().items.filter((t) => t.seat.id === seatId);
}

type MockTransition ='accept' | 'ready' | 'send';

/** Mirrors the server rule (ticket-transition.ts) so mock mode behaves like the API. */
function nextMockStatus(ticket: Ticket, action: MockTransition): Ticket['status'] | null {
  const kitchenOn = getMockVenue().kitchenDisplayEnabled;
  if (action === 'accept') return ticket.status === 'pending' ? 'accepted' : null;
  if (action === 'ready') {
    const allowed = ticket.status === 'accepted' && kitchenOn && ticket.seat.kind === 'table';
    return allowed ? 'ready' : null;
  }
  const skipReady = !kitchenOn || ticket.seat.kind === 'counter';
  const allowed = ticket.status === 'ready' || (ticket.status === 'accepted' && skipReady);
  return allowed ? 'sent' : null;
}

export async function transitionMockTicket(id: string, action: MockTransition): Promise<Ticket> {
  if (mockDelayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, mockDelayMs));
  }
  const state = currentMockState();
  const ticket = state.items.find((t) => t.id === id);
  if (!ticket) {
    throw new ApiError(404, 'NOT_FOUND', 'ไม่พบออเดอร์');
  }
  const status = nextMockStatus(ticket, action);
  if (!status) {
    throw new ApiError(409, 'INVALID_STATE_TRANSITION', 'สถานะออเดอร์เปลี่ยนไปแล้ว');
  }
  const now = new Date().toISOString();
  const updated: Ticket = {
    ...ticket,
    status,
    acceptedBy: action === 'accept' ? staffBeam : ticket.acceptedBy,
    sentAt: status === 'sent' ? now : ticket.sentAt,
    updatedAt: now,
  };
  mockState = { items: state.items.map((t) => (t.id === id ? updated : t)) };
  return updated;
}

async function mockDelay(): Promise<void> {
  if (mockDelayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, mockDelayMs));
  }
}

function saveMockTicket(updated: Ticket): Ticket {
  const state = currentMockState();
  mockState = { items: state.items.map((t) => (t.id === updated.id ? updated : t)) };
  return updated;
}

function findMockTicket(id: string): Ticket {
  const ticket = currentMockState().items.find((t) => t.id === id);
  if (!ticket) throw new ApiError(404, 'NOT_FOUND', 'ไม่พบออเดอร์');
  return ticket;
}

/** Mirrors `issueStatus('flag', …)` (ticket-transition.ts): only pending / accepted / ready can be flagged. */
export async function flagMockTicketIssue(id: string, body: FlagIssueRequest): Promise<Ticket> {
  await mockDelay();
  const ticket = findMockTicket(id);
  if (!['pending', 'accepted', 'ready'].includes(ticket.status)) {
    throw new ApiError(409, 'INVALID_STATE_TRANSITION', 'สถานะออเดอร์เปลี่ยนไปแล้ว');
  }
  const itemId = body.itemId ?? null;
  if (itemId && !ticket.items.some((l) => l.id === itemId && l.cancelledAt === null)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'รายการนี้ไม่อยู่ในใบงาน');
  }
  const issue = { reason: body.reason, itemId, note: body.note ?? null, reportedBy: staffBeam, escalatedAt: null };
  // The server clears the acceptor on flag (BRIEF-017); the resolver becomes it again on substitute.
  return saveMockTicket({ ...ticket, status: 'issue', issue, acceptedBy: null, updatedAt: new Date().toISOString() });
}

/** Mirrors `issueStatus(resolution, …)`: substitute → accepted (issue cleared) · escalate once → stays issue. */
export async function resolveMockTicketIssue(id: string, body: ResolveIssueRequest): Promise<Ticket> {
  await mockDelay();
  const ticket = findMockTicket(id);
  if (ticket.status !== 'issue' || !ticket.issue) {
    throw new ApiError(409, 'INVALID_STATE_TRANSITION', 'สถานะออเดอร์เปลี่ยนไปแล้ว');
  }
  const now = new Date().toISOString();
  if (body.resolution === 'substitute') {
    return saveMockTicket({ ...ticket, status: 'accepted', issue: null, acceptedBy: staffBeam, updatedAt: now });
  }
  if (ticket.issue.escalatedAt) {
    throw new ApiError(409, 'INVALID_STATE_TRANSITION', 'ใบงานนี้ส่งให้ POS แล้ว');
  }
  return saveMockTicket({ ...ticket, issue: { ...ticket.issue, escalatedAt: now }, updatedAt: now });
}

/** 20:41 in Bangkok — the fixed time every BRIEF-060 variant uses (tests format it with `formatClock`). */
export const FIXTURE_AT = '2026-12-11T13:41:00.000Z';

function freshByNumber(orderNumber: number): Ticket {
  const t = getFreshMockTickets().items.find((x) => x.orderNumber === orderNumber);
  if (!t) throw new Error(`fixture #${orderNumber} missing`);
  return t;
}

function cancelledAt(line: OrderLine, at: string, reason: string | null, system: boolean): OrderLine {
  return {
    ...line,
    cancelledAt: at,
    cancellation: { at, reason, by: system ? null : staffBeam, system, approvedBy: null, selfApproved: !system },
  };
}

/**
 * BRIEF-060 §6 variants with fixed ISO times, kept apart so `getFreshMockTickets()` keeps its 8 tickets.
 * Built fresh on each call — tests may change them freely.
 */
export function getTicketDetailFixtures() {
  const t43 = freshByNumber(43);
  const t44 = freshByNumber(44);
  const t48 = freshByNumber(48);
  const [singha, heineken] = t43.items;
  const [gin, whisky, mojito, margarita] = t44.items;
  const [mojito48] = t48.items;
  if (!singha || !heineken || !gin || !whisky || !mojito || !margarita || !mojito48) {
    throw new Error('fixture lines missing');
  }
  const escalatedAt = '2026-12-11T13:30:00.000Z';
  const issue48 = { reason: 'out_of_stock' as const, itemId: mojito48.id, note: null, reportedBy: staffBeam, escalatedAt };
  const secondLine48: OrderLine = { ...gin, id: 'b0000001-0000-4000-8000-000000000016', variantId: 'c0000001-0000-4000-8000-000000000016', orderedByName: 'มิน' };
  return {
    /** #0044 T3: โมฮิโต้ cancelled by the POS at 20:41 (guest changed), มาการิต้า with no reason. */
    posCancelled: {
      ...t44,
      items: [gin, whisky, cancelledAt(mojito, FIXTURE_AT, 'guest_changed', false), cancelledAt(margarita, FIXTURE_AT, null, false)],
    },
    /** #0043 C2: ไฮเนเก้น ×1 auto-cancelled as sold out. */
    soldOut: {
      ...t43,
      items: [singha, cancelledAt({ ...heineken, quantity: 1, lineTotal: '130.00' }, FIXTURE_AT, 'ของหมด', true)],
    },
    /** #0044 served at 20:41. */
    sent: { ...t44, status: 'sent' as const, sentAt: FIXTURE_AT },
    /** #0048 T2 with two lines, escalated to the POS at 20:30. */
    escalated: { ...t48, items: [mojito48, secondLine48], issue: issue48 },
    /** The POS cancel that fixes #0048: 20:35, after the escalation. */
    posFixAt: '2026-12-11T13:35:00.000Z',
    escalatedAt,
  } satisfies Record<string, Ticket | string>;
}
