import type { AuditLogService } from '../../../common/audit/audit-log.service.js';
import type { AuditRecord } from '../../../common/audit/audit-log.types.js';
import { DomainException } from '../../../common/domain-exception.js';
import type { SlipVerifier, SlipVerifyResult } from '../../payment/domain/ports/slip-verifier.port.js';
import type { ITicketHoldRepository } from '../domain/ports/ticket-hold.repository.port.js';
import type { ISlipHold, TicketIssueOutcome } from '../domain/tickets.types.js';
import type { PublicRateLimit } from './public-rate-limit.js';
import type { IRateLimitResult } from './public-rate-limit.types.js';
import { RateLimitedException } from './rate-limited.exception.js';
import type { TicketIssueWriter } from './ticket-issue-writer.js';
import { TicketSlipService } from './ticket-slip.service.js';

vi.mock('@nestjs-cls/transactional', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@nestjs-cls/transactional')>()),
  Transactional: () => (_target: unknown, _key: string, descriptor: PropertyDescriptor) => descriptor,
}));

const HOLD: ISlipHold = { id: 'h1', eventId: 'e1', qty: 2, amount: '600.00', status: 'held', slipTransRef: null };
const VERIFIED: SlipVerifyResult = { kind: 'verified', transRef: 'RT-1', amount: '600.00', receiverMatch: 'matched' };
const ISSUED: TicketIssueOutcome = {
  kind: 'issued',
  holdId: 'h1',
  qty: 2,
  tickets: [
    { ticketId: 't1', shortCode: 'AAAAAA', checkedInAt: null, token: 'token-a' },
    { ticketId: 't2', shortCode: 'BBBBBB', checkedInAt: new Date('2027-01-15T13:30:00.000Z'), token: 'token-b' },
  ],
};
const COMMAND = { holdId: 'h1', slip: { payload: 'slip-qr' }, ip: '203.0.113.7' };

interface IScenario {
  limit?: IRateLimitResult;
  hold?: ISlipHold | null;
  verify?: SlipVerifyResult;
  issue?: () => Promise<TicketIssueOutcome>;
}

interface IHarness {
  service: TicketSlipService;
  steps: string[];
  audits: AuditRecord[];
  expectedAmounts: string[];
}

function harness(scenario: IScenario = {}): IHarness {
  const steps: string[] = [];
  const audits: AuditRecord[] = [];
  const expectedAmounts: string[] = [];
  const holds: Pick<ITicketHoldRepository, 'findSlipHold'> = {
    findSlipHold: async () => {
      steps.push('load');
      return scenario.hold === undefined ? HOLD : scenario.hold;
    },
  };
  const limit: Pick<PublicRateLimit, 'hitSlipIp'> = {
    hitSlipIp: async () => {
      steps.push('limit');
      return scenario.limit ?? { allowed: true };
    },
  };
  const verifier: SlipVerifier = {
    verify: async (_slip, context) => {
      steps.push('verify');
      expectedAmounts.push(context.expectedAmount);
      return scenario.verify ?? VERIFIED;
    },
  };
  const writer: Pick<TicketIssueWriter, 'issue'> = {
    issue: async () => {
      steps.push('issue');
      return await (scenario.issue ?? (async () => ISSUED))();
    },
  };
  const audit: Pick<AuditLogService, 'record'> = {
    record: async (record) => {
      audits.push(record);
    },
  };
  const service = new TicketSlipService(
    holds as ITicketHoldRepository,
    limit as PublicRateLimit,
    verifier,
    writer as TicketIssueWriter,
    audit as AuditLogService,
  );
  return { service, steps, audits, expectedAmounts };
}

function refusing(code: string, status: number): () => Promise<TicketIssueOutcome> {
  return async () => {
    throw new DomainException(code as 'CONFLICT', 'refused', status);
  };
}

async function refusal(run: () => Promise<unknown>): Promise<{ code: string; status: number; message: string }> {
  try {
    await run();
  } catch (error) {
    if (!(error instanceof DomainException)) throw error;
    return { code: error.code, status: error.getStatus(), message: error.message };
  }
  throw new Error('expected a refusal');
}

describe('TicketSlipService', () => {
  it('limits, loads, verifies against the hold amount, then issues — answering with the first token (P-2, P-3.8)', async () => {
    const { service, steps, audits, expectedAmounts } = harness();

    const purchase = await service.submit(COMMAND);

    expect(steps).toEqual(['limit', 'load', 'verify', 'issue']);
    expect(expectedAmounts).toEqual(['600.00']);
    expect(purchase).toEqual({
      holdId: 'h1',
      eTicketToken: 'token-a',
      tickets: [
        { shortCode: 'AAAAAA', checkedInAt: null },
        { shortCode: 'BBBBBB', checkedInAt: '2027-01-15T13:30:00.000Z' },
      ],
    });
    expect(audits).toEqual([]);
  });

  it('answers a repeat slip with the re-tokened tickets (P-4)', async () => {
    const reissued: TicketIssueOutcome = { kind: 'reissued', holdId: 'h1', tickets: [{ ticketId: 't1', shortCode: 'AAAAAA', checkedInAt: null, token: 'token-new' }] };
    const { service } = harness({ issue: async () => reissued });
    expect((await service.submit(COMMAND)).eTicketToken).toBe('token-new');
  });

  it('stops at the IP limit before reading the hold or calling EasySlip', async () => {
    const { service, steps } = harness({ limit: { allowed: false, retryAfterSeconds: 120 } });
    await expect(service.submit(COMMAND)).rejects.toBeInstanceOf(RateLimitedException);
    expect(steps).toEqual(['limit']);
  });

  it('answers an unknown hold 404 and a rejected hold 409 HOLD_EXPIRED_SOLD_OUT, both without EasySlip', async () => {
    const unknown = harness({ hold: null });
    expect(await refusal(() => unknown.service.submit(COMMAND))).toMatchObject({ code: 'NOT_FOUND', status: 404 });
    expect(unknown.steps).toEqual(['limit', 'load']);
    const rejected = harness({ hold: { ...HOLD, status: 'rejected', slipTransRef: 'RT-OLD' } });
    expect(await refusal(() => rejected.service.submit(COMMAND))).toEqual({
      code: 'HOLD_EXPIRED_SOLD_OUT',
      status: 409,
      message: 'ที่เต็มแล้ว — ออกตั๋วไม่ได้ กรุณาติดต่อร้านเพื่อคืนเงิน',
    });
    expect(rejected.steps).toEqual(['limit', 'load']);
  });

  it('turns provider refusals into their codes with no audit row and no transaction (P-2)', async () => {
    const cases: Array<[SlipVerifyResult, string, number]> = [
      [{ kind: 'invalid' }, 'SLIP_INVALID', 422],
      [{ kind: 'pending' }, 'SLIP_PENDING', 409],
      [{ kind: 'unavailable' }, 'SLIP_SERVICE_UNAVAILABLE', 503],
    ];
    for (const [verify, code, status] of cases) {
      const { service, steps, audits } = harness({ verify });
      expect(await refusal(() => service.submit(COMMAND))).toMatchObject({ code, status });
      expect(steps).not.toContain('issue');
      expect(audits).toEqual([]);
    }
  });

  it('audits each in-transaction refusal once with the slip ref and amount, then rethrows it (TX-3)', async () => {
    for (const code of ['SLIP_WRONG_RECEIVER', 'SLIP_RECEIVER_UNCLEAR', 'SLIP_AMOUNT_MISMATCH', 'SLIP_ALREADY_USED', 'INVALID_STATE_TRANSITION']) {
      const { service, audits } = harness({ issue: refusing(code, 409) });
      expect((await refusal(() => service.submit(COMMAND))).code).toBe(code);
      expect(audits).toEqual([
        {
          entity: 'ticket_hold',
          entityId: 'h1',
          action: 'REJECT',
          changedFields: { reason: { from: null, to: code }, transRef: { from: null, to: 'RT-1' }, amount: { from: null, to: '600.00' } },
        },
      ]);
    }
  });

  it('does not audit other failures from the transaction', async () => {
    const { service, audits } = harness({ issue: refusing('NOT_FOUND', 404) });
    expect((await refusal(() => service.submit(COMMAND))).code).toBe('NOT_FOUND');
    const crash = harness({
      issue: async () => {
        throw new Error('deadlock');
      },
    });
    await expect(crash.service.submit(COMMAND)).rejects.toThrow('deadlock');
    expect([...audits, ...crash.audits]).toEqual([]);
  });

  it('throws HOLD_EXPIRED_SOLD_OUT after the writer committed a rejected late hold, without a second audit row', async () => {
    const { service, audits } = harness({ issue: async () => ({ kind: 'rejected' }) });
    expect(await refusal(() => service.submit(COMMAND))).toMatchObject({ code: 'HOLD_EXPIRED_SOLD_OUT', status: 409 });
    expect(audits).toEqual([]);
  });
});
