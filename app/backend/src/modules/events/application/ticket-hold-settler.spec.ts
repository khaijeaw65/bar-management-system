import type { AuditLogService } from '../../../common/audit/audit-log.service.js';
import type { AuditRecord } from '../../../common/audit/audit-log.types.js';
import { Clock } from '../../../common/clock.js';
import type { ITicketHoldRepository } from '../domain/ports/ticket-hold.repository.port.js';
import type { IHoldPaidRecord, IHoldSlipRecord, ISlipHold } from '../domain/tickets.types.js';
import type { VerifiedSlip } from './reservation-payment.types.js';
import { TicketHoldSettler } from './ticket-hold-settler.js';

const NOW = new Date('2027-01-05T12:00:00.000Z');
const HOLD: ISlipHold = { id: 'h1', eventId: 'e1', qty: 2, amount: '600.00', status: 'held', slipTransRef: null };
const SLIP: VerifiedSlip = { kind: 'verified', transRef: 'RT-1', amount: '600.00', receiverMatch: 'matched' };

class FixedClock extends Clock {
  public now(): Date {
    return NOW;
  }
}

function harness(): { settler: TicketHoldSettler; paid: IHoldPaidRecord[]; rejected: IHoldSlipRecord[]; audits: AuditRecord[] } {
  const paid: IHoldPaidRecord[] = [];
  const rejected: IHoldSlipRecord[] = [];
  const audits: AuditRecord[] = [];
  const holds: Pick<ITicketHoldRepository, 'savePaid' | 'saveRejected'> = {
    savePaid: async (record) => {
      paid.push(record);
    },
    saveRejected: async (record) => {
      rejected.push(record);
    },
  };
  const audit: Pick<AuditLogService, 'record'> = {
    record: async (record) => {
      audits.push(record);
    },
  };
  const settler = new TicketHoldSettler(holds as ITicketHoldRepository, audit as AuditLogService, new FixedClock());
  return { settler, paid, rejected, audits };
}

describe('TicketHoldSettler', () => {
  it('marks the hold paid with the slip and the paid time, and audits held → paid (P-3.6)', async () => {
    const { settler, paid, audits } = harness();

    await settler.markPaid(HOLD, SLIP);

    expect(paid).toEqual([{ holdId: 'h1', slipTransRef: 'RT-1', slipAmount: '600.00', paidAt: NOW }]);
    expect(audits).toEqual([
      {
        entity: 'ticket_hold',
        entityId: 'h1',
        action: 'UPDATE',
        changedFields: {
          status: { from: 'held', to: 'paid' },
          transRef: { from: null, to: 'RT-1' },
          slipAmount: { from: null, to: '600.00' },
        },
      },
    ]);
  });

  it('marks a late hold rejected with the slip and one REJECT row naming HOLD_EXPIRED_SOLD_OUT (P-3.4)', async () => {
    const { settler, rejected, audits } = harness();

    await settler.markRejected(HOLD, SLIP);

    expect(rejected).toEqual([{ holdId: 'h1', slipTransRef: 'RT-1', slipAmount: '600.00' }]);
    expect(audits).toEqual([
      {
        entity: 'ticket_hold',
        entityId: 'h1',
        action: 'REJECT',
        changedFields: {
          reason: { from: null, to: 'HOLD_EXPIRED_SOLD_OUT' },
          transRef: { from: null, to: 'RT-1' },
          amount: { from: null, to: '600.00' },
        },
      },
    ]);
  });
});
