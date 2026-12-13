import { DomainException } from '../../../common/domain-exception.js';
import type { ISlipLedger, SpentSlip } from '../../payment/domain/ports/slip-ledger.port.js';
import type { IEventRecord, ITicketCounts } from '../domain/events.types.js';
import type { IEventRepository } from '../domain/ports/event.repository.port.js';
import type { ITicketHoldRepository } from '../domain/ports/ticket-hold.repository.port.js';
import type { IIssuedTicket, ILockedSlipHold, ISlipHold } from '../domain/tickets.types.js';
import type { VerifiedSlip } from './reservation-payment.types.js';
import type { TicketHoldSettler } from './ticket-hold-settler.js';
import { TicketIssueWriter } from './ticket-issue-writer.js';
import type { TicketIssuer } from './ticket-issuer.js';

vi.mock('@nestjs-cls/transactional', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@nestjs-cls/transactional')>()),
  Transactional: () => (_target: unknown, _key: string, descriptor: PropertyDescriptor) => descriptor,
}));

const NOW = new Date('2027-01-05T12:00:00.000Z');

const EVENT: IEventRecord = {
  id: 'e1',
  kind: 'ticketed',
  categoryId: null,
  categoryName: null,
  title: 'Vinyl Night',
  posterKey: null,
  description: null,
  startsAt: new Date('2027-01-15T13:00:00.000Z'),
  endsAt: new Date('2027-01-15T18:00:00.000Z'),
  performer: null,
  performerFee: null,
  status: 'published',
  createdAt: NOW,
  updatedAt: NOW,
  ticketPrice: '300.00',
  earlyBirdPrice: null,
  earlyBirdUntil: null,
  capacity: 80,
  maxPerOrder: 6,
  maxPerPhone: 10,
};

const TARGET: ISlipHold = { id: 'h1', eventId: 'e1', qty: 2, amount: '600.00', status: 'held', slipTransRef: null };
const HELD: ILockedSlipHold = { ...TARGET, isExpired: false, isCountedAsHeld: true };
const SLIP: VerifiedSlip = { kind: 'verified', transRef: 'RT-1', amount: '600.00', receiverMatch: 'matched' };
const TICKETS: IIssuedTicket[] = [
  { ticketId: 't1', shortCode: 'AAAAAA', checkedInAt: null, token: 'token-a' },
  { ticketId: 't2', shortCode: 'BBBBBB', checkedInAt: null, token: 'token-b' },
];

interface IScenario {
  event?: IEventRecord | null;
  hold?: ILockedSlipHold | null;
  counts?: ITicketCounts;
  spentAlready?: boolean;
}

interface IHarness {
  writer: TicketIssueWriter;
  steps: string[];
  spent: SpentSlip[];
}

function harness(scenario: IScenario = {}): IHarness {
  const steps: string[] = [];
  const spent: SpentSlip[] = [];
  const events: Pick<IEventRepository, 'lockById' | 'ticketCounts'> = {
    lockById: async () => {
      steps.push('lock-event');
      return scenario.event === undefined ? EVENT : scenario.event;
    },
    ticketCounts: async () => {
      steps.push('counts');
      return scenario.counts ?? { sold: 0, held: 0 };
    },
  };
  const holds: Pick<ITicketHoldRepository, 'lockHold'> = {
    lockHold: async () => {
      steps.push('lock-hold');
      return scenario.hold === undefined ? HELD : scenario.hold;
    },
  };
  const ledger: ISlipLedger = {
    spend: async (slip) => {
      steps.push('spend');
      if (scenario.spentAlready) throw new DomainException('SLIP_ALREADY_USED', 'ใช้แล้ว', 409);
      spent.push(slip);
    },
  };
  const settler: Pick<TicketHoldSettler, 'markPaid' | 'markRejected'> = {
    markPaid: async () => {
      steps.push('paid');
    },
    markRejected: async () => {
      steps.push('rejected');
    },
  };
  const issuer: Pick<TicketIssuer, 'issue' | 'rotate'> = {
    issue: async () => {
      steps.push('issue');
      return TICKETS;
    },
    rotate: async () => {
      steps.push('rotate');
      return TICKETS;
    },
  };
  const writer = new TicketIssueWriter(
    events as IEventRepository,
    holds as ITicketHoldRepository,
    ledger,
    settler as TicketHoldSettler,
    issuer as TicketIssuer,
  );
  return { writer, steps, spent };
}

async function refusalCode(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (error) {
    if (!(error instanceof DomainException)) throw error;
    return error.code;
  }
  throw new Error('expected a refusal');
}

describe('TicketIssueWriter', () => {
  it('locks the event then the hold, spends the slip, marks it paid and issues the tickets', async () => {
    const { writer, steps, spent } = harness();

    const outcome = await writer.issue(TARGET, SLIP);

    expect(outcome).toEqual({ kind: 'issued', holdId: 'h1', qty: 2, tickets: TICKETS });
    expect(steps).toEqual(['lock-event', 'lock-hold', 'spend', 'paid', 'issue']);
    expect(spent).toEqual([{ transRef: 'RT-1', ownerType: 'ticket_hold', ownerId: 'h1' }]);
  });

  it('re-tokens the tickets when the same slip comes back for the hold it paid (P-4)', async () => {
    const { writer, steps, spent } = harness({ hold: { ...HELD, status: 'paid', slipTransRef: 'RT-1', isExpired: true } });

    expect(await writer.issue(TARGET, SLIP)).toEqual({ kind: 'reissued', holdId: 'h1', tickets: TICKETS });
    expect(steps).toEqual(['lock-event', 'lock-hold', 'rotate']);
    expect(spent).toEqual([]);
  });

  it('refuses a hold paid by another slip, and a rejected hold, without spending (P-3.2)', async () => {
    const paid = harness({ hold: { ...HELD, status: 'paid', slipTransRef: 'RT-X' } });
    expect(await refusalCode(() => paid.writer.issue(TARGET, SLIP))).toBe('INVALID_STATE_TRANSITION');
    expect(paid.steps).not.toContain('spend');
    const rejected = harness({ hold: { ...HELD, status: 'rejected', slipTransRef: 'RT-OLD' } });
    expect(await refusalCode(() => rejected.writer.issue(TARGET, SLIP))).toBe('INVALID_STATE_TRANSITION');
  });

  it('refuses another receiver, an unclear receiver and any other amount (P-3.3, PS3)', async () => {
    expect(await refusalCode(() => harness().writer.issue(TARGET, { ...SLIP, receiverMatch: 'not_matched' }))).toBe('SLIP_WRONG_RECEIVER');
    expect(await refusalCode(() => harness().writer.issue(TARGET, { ...SLIP, receiverMatch: 'unknown' }))).toBe('SLIP_RECEIVER_UNCLEAR');
    for (const amount of ['500.00', '700.00', '600.01', '599.99']) {
      const { writer, steps } = harness();
      expect(await refusalCode(() => writer.issue(TARGET, { ...SLIP, amount }))).toBe('SLIP_AMOUNT_MISMATCH');
      expect(steps).not.toContain('spend');
    }
  });

  it('accepts the same amount written differently', async () => {
    const { writer } = harness();
    expect((await writer.issue(TARGET, { ...SLIP, amount: '600' })).kind).toBe('issued');
  });

  it('does not count seats for an unexpired hold — its seats are already reserved', async () => {
    const { writer, steps } = harness({ counts: { sold: 80, held: 0 } });
    expect((await writer.issue(TARGET, SLIP)).kind).toBe('issued');
    expect(steps).not.toContain('counts');
  });

  it('issues a late slip while seats are free (R2): 70 sold + 6 held + 2 ≤ 80', async () => {
    const { writer, steps } = harness({ hold: { ...HELD, isExpired: true, isCountedAsHeld: false }, counts: { sold: 70, held: 6 } });
    expect((await writer.issue(TARGET, SLIP)).kind).toBe('issued');
    expect(steps).toEqual(['lock-event', 'lock-hold', 'counts', 'spend', 'paid', 'issue']);
  });

  it('rejects a late slip with the seats gone, recording and spending the slip (P-3.4)', async () => {
    const { writer, steps, spent } = harness({ hold: { ...HELD, isExpired: true, isCountedAsHeld: false }, counts: { sold: 79, held: 0 } });

    expect(await writer.issue(TARGET, SLIP)).toEqual({ kind: 'rejected' });
    expect(steps).toEqual(['lock-event', 'lock-hold', 'counts', 'spend', 'rejected']);
    expect(spent).toHaveLength(1);
  });

  it('does not count a late hold twice when the seat count still includes it', async () => {
    const counted = harness({ hold: { ...HELD, isExpired: true, isCountedAsHeld: true }, counts: { sold: 78, held: 2 } });
    expect((await counted.writer.issue(TARGET, SLIP)).kind).toBe('issued');
  });

  it('treats a NULL capacity as no free seat for a late slip (Rev 2)', async () => {
    const { writer, steps } = harness({ event: { ...EVENT, capacity: null }, hold: { ...HELD, isExpired: true, isCountedAsHeld: false } });
    expect(await writer.issue(TARGET, SLIP)).toEqual({ kind: 'rejected' });
    expect(steps).not.toContain('counts');
  });

  it('lets SLIP_ALREADY_USED from the ledger roll back before anything is marked (I-3)', async () => {
    const { writer, steps } = harness({ spentAlready: true });
    expect(await refusalCode(() => writer.issue(TARGET, SLIP))).toBe('SLIP_ALREADY_USED');
    expect(steps).toEqual(['lock-event', 'lock-hold', 'spend']);
    const late = harness({ spentAlready: true, hold: { ...HELD, isExpired: true, isCountedAsHeld: false }, counts: { sold: 79, held: 0 } });
    expect(await refusalCode(() => late.writer.issue(TARGET, SLIP))).toBe('SLIP_ALREADY_USED');
    expect(late.steps).not.toContain('rejected');
  });

  it('answers NOT_FOUND when the event or the hold is gone', async () => {
    expect(await refusalCode(() => harness({ event: null }).writer.issue(TARGET, SLIP))).toBe('NOT_FOUND');
    expect(await refusalCode(() => harness({ hold: null }).writer.issue(TARGET, SLIP))).toBe('NOT_FOUND');
  });
});
