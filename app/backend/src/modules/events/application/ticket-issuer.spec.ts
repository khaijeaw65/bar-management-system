import { createHash } from 'node:crypto';
import type { ITicketRepository } from '../domain/ports/ticket.repository.port.js';
import type { INewTicket, ISlipHold, ITicketRecord, ITicketTokenRotation } from '../domain/tickets.types.js';
import { TicketIssuer } from './ticket-issuer.js';

const HOLD: ISlipHold = { id: 'h1', eventId: 'e1', qty: 3, amount: '900.00', status: 'held', slipTransRef: null };

interface IFakeTickets {
  repository: ITicketRepository;
  inserted: INewTicket[];
  rotations: ITicketTokenRotation[];
  checks: string[][];
}

/** `taken` answers each existing-codes check in turn: how many of the asked codes the event already uses. */
function fakeTickets(taken: number[] = [], stored: ITicketRecord[] = []): IFakeTickets {
  const inserted: INewTicket[] = [];
  const rotations: ITicketTokenRotation[] = [];
  const checks: string[][] = [];
  const repository: ITicketRepository = {
    existingCodes: async (_eventId, codes) => {
      checks.push([...codes]);
      return codes.slice(0, taken[checks.length - 1] ?? 0);
    },
    insertTickets: async (tickets) => {
      inserted.push(...tickets);
    },
    ticketsOfHold: async () => stored,
    rotateTokens: async (items) => {
      rotations.push(...items);
    },
    findPurchaseByTokenHash: async () => null,
    // The door methods (BRIEF-143) are never called by the issuer.
    findDoorTicket: async () => null,
    findOtherEvent: async () => null,
    markCheckedIn: async () => null,
    findCheckIn: async () => ({ checkedInAt: new Date(0), checkedInByName: null }),
    isWithinDoorWindow: async () => false,
    doorSummary: async () => ({ sold: 0, checkedIn: 0 }),
    search: async () => [],
  };
  return { repository, inserted, rotations, checks };
}

function sha(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

describe('TicketIssuer', () => {
  it('issues qty tickets ordered by code, each row storing only the hash of its token', async () => {
    const fake = fakeTickets();

    const tickets = await new TicketIssuer(fake.repository).issue(HOLD);

    expect(tickets).toHaveLength(3);
    const codes = tickets.map((ticket) => ticket.shortCode);
    expect([...codes].sort()).toEqual(codes);
    expect(new Set(codes).size).toBe(3);
    expect(fake.inserted).toEqual(
      tickets.map((ticket) => ({ id: ticket.ticketId, eventId: 'e1', holdId: 'h1', shortCode: ticket.shortCode, codeHash: sha(ticket.token) })),
    );
    expect(fake.checks).toHaveLength(1);
  });

  it('redraws only the codes the event already uses (P-3.7)', async () => {
    const fake = fakeTickets([1, 0]);

    const tickets = await new TicketIssuer(fake.repository).issue(HOLD);

    expect(fake.checks).toHaveLength(2);
    const [collided] = fake.checks[0] ?? [];
    expect(fake.checks[1]).not.toContain(collided);
    expect(fake.checks[1]).toEqual(expect.arrayContaining((fake.checks[0] ?? []).slice(1)));
    expect(tickets.map((ticket) => ticket.shortCode)).not.toContain(collided);
  });

  it('gives up after 5 rounds of collisions and inserts nothing', async () => {
    const fake = fakeTickets([1, 1, 1, 1, 1]);

    await expect(new TicketIssuer(fake.repository).issue(HOLD)).rejects.toThrow('ticket codes still collide after 5 rounds');
    expect(fake.checks).toHaveLength(5);
    expect(fake.inserted).toEqual([]);
  });

  it('re-tokens every stored ticket of the hold and keeps codes and check-ins (P-4)', async () => {
    const checkedInAt = new Date('2027-01-15T13:30:00.000Z');
    const fake = fakeTickets([], [
      { id: 't1', shortCode: 'AAAAAA', checkedInAt },
      { id: 't2', shortCode: 'BBBBBB', checkedInAt: null },
    ]);

    const tickets = await new TicketIssuer(fake.repository).rotate('h1');

    expect(tickets.map((ticket) => [ticket.ticketId, ticket.shortCode, ticket.checkedInAt])).toEqual([
      ['t1', 'AAAAAA', checkedInAt],
      ['t2', 'BBBBBB', null],
    ]);
    expect(fake.rotations).toEqual(tickets.map((ticket) => ({ ticketId: ticket.ticketId, codeHash: sha(ticket.token) })));
    expect(tickets[0]?.token).not.toBe(tickets[1]?.token);
  });
});
