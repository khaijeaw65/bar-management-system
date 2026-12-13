import { Logger } from '@nestjs/common';
import type { CreateTicketHold, TicketHold } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import type { IdempotencyService } from '../../../common/idempotency/idempotency.service.js';
import type { IdempotencyBegin, IdempotencyGate } from '../../../common/idempotency/idempotency.types.js';
import { ITurnstileVerifier } from '../domain/ports/turnstile-verifier.port.js';
import type { ITicketHoldCommand, ITicketHoldRequest } from '../domain/tickets.types.js';
import { HoldLimitException } from './hold-limit.exception.js';
import type { PublicRateLimit } from './public-rate-limit.js';
import type { IRateLimitResult } from './public-rate-limit.types.js';
import { RateLimitedException } from './rate-limited.exception.js';
import { soldOut } from './ticket-errors.js';
import type { TicketHoldWriter } from './ticket-hold-writer.js';
import { TicketHoldService } from './ticket-hold.service.js';

const IP = '203.0.113.7';
const EXPIRES_AT = new Date('2027-01-05T12:15:00.000Z');

const INPUT: CreateTicketHold = {
  buyerName: 'บี',
  buyerPhone: '+66 81 234 5678',
  qty: 2,
  consent: true,
  turnstileToken: 'token-1',
};

const STORED: TicketHold = {
  id: 'h0',
  eventId: 'e1',
  qty: 2,
  unitPrice: '300.00',
  amount: '600.00',
  qrPayload: 'qr',
  expiresAt: EXPIRES_AT.toISOString(),
  status: 'held',
};

class ScriptedVerifier extends ITurnstileVerifier {
  public pass = true;
  public readonly calls: Array<{ token: string; ip: string }> = [];

  public async verify(token: string, ip: string): Promise<boolean> {
    this.calls.push({ token, ip });
    return this.pass;
  }
}

interface IScenario {
  ip?: IRateLimitResult;
  phone?: IRateLimitResult;
  gate?: IdempotencyGate<TicketHold>;
  writerError?: Error;
}

interface IHarness {
  service: TicketHoldService;
  verifier: ScriptedVerifier;
  steps: string[];
  written: ITicketHoldRequest[];
  begun: IdempotencyBegin[];
  finished: TicketHold[];
  cancelled: Array<string | null>;
  logs: string[];
}

function harness(scenario: IScenario = {}): IHarness {
  const steps: string[] = [];
  const written: ITicketHoldRequest[] = [];
  const begun: IdempotencyBegin[] = [];
  const finished: TicketHold[] = [];
  const cancelled: Array<string | null> = [];
  const logs: string[] = [];
  vi.spyOn(Logger.prototype, 'log').mockImplementation((message: unknown) => {
    logs.push(String(message));
  });
  const verifier = new ScriptedVerifier();
  const rateLimit: Pick<PublicRateLimit, 'hitPostIp' | 'hitHoldPhone'> = {
    hitPostIp: async (ip) => {
      steps.push(`ip:${ip}`);
      return scenario.ip ?? { allowed: true };
    },
    hitHoldPhone: async (phone) => {
      steps.push(`phone:${phone}`);
      return scenario.phone ?? { allowed: true };
    },
  };
  const writer: Pick<TicketHoldWriter, 'insert'> = {
    insert: async (request) => {
      steps.push('insert');
      written.push(request);
      if (scenario.writerError) throw scenario.writerError;
      return { id: 'h1', eventId: request.eventId, qty: request.qty, unitPrice: '300.00', amount: '600.00', qrPayload: 'qr', expiresAt: EXPIRES_AT, status: 'held' };
    },
  };
  const idempotency: Pick<IdempotencyService, 'begin' | 'finish' | 'cancel'> = {
    begin: async <T>(input: IdempotencyBegin): Promise<IdempotencyGate<T>> => {
      begun.push(input);
      const gate = scenario.gate ?? { kind: 'skip' };
      return gate as IdempotencyGate<T>;
    },
    finish: async (input) => {
      finished.push(input.body as TicketHold);
    },
    cancel: async (_scope, key) => {
      cancelled.push(key);
    },
  };
  const service = new TicketHoldService(
    verifier,
    rateLimit as PublicRateLimit,
    writer as TicketHoldWriter,
    idempotency as IdempotencyService,
  );
  return { service, verifier, steps, written, begun, finished, cancelled, logs };
}

function command(overrides: Partial<ITicketHoldCommand> = {}): ITicketHoldCommand {
  return { eventId: 'e1', input: INPUT, ip: IP, idempotencyKey: 'k1', ...overrides };
}

async function refusal(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
  } catch (error) {
    return error;
  }
  throw new Error('expected a refusal');
}

describe('TicketHoldService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('checks IP → bot → phone, then writes with the normalised phone and returns the contract shape', async () => {
    const { service, verifier, steps, written, finished, logs } = harness();

    const hold = await service.create(command());

    expect(steps).toEqual([`ip:${IP}`, 'phone:0812345678', 'insert']);
    expect(verifier.calls).toEqual([{ token: 'token-1', ip: IP }]);
    expect(written).toEqual([{ eventId: 'e1', buyerName: 'บี', buyerPhone: '0812345678', qty: 2 }]);
    expect(hold).toEqual({ ...STORED, id: 'h1' });
    expect(finished).toEqual([hold]);
    expect(logs).toEqual(['ticket.hold eventId=e1 qty=2 result=created']);
  });

  it('replays a stored hold before any counter or bot check', async () => {
    const { service, verifier, steps, finished } = harness({ gate: { kind: 'replay', body: STORED } });
    expect(await service.create(command())).toBe(STORED);
    expect(steps).toEqual([]);
    expect(verifier.calls).toEqual([]);
    expect(finished).toEqual([]);
  });

  it('hashes event, name, phone and qty but not the single-use Turnstile token', async () => {
    const first = harness();
    await first.service.create(command());
    const second = harness();
    await second.service.create(command({ input: { ...INPUT, turnstileToken: 'token-2' } }));
    const third = harness();
    await third.service.create(command({ input: { ...INPUT, qty: 3 } }));

    expect(first.begun[0]).toMatchObject({ scope: 'ticket-hold', key: 'k1' });
    expect(second.begun[0]?.hash).toBe(first.begun[0]?.hash);
    expect(third.begun[0]?.hash).not.toBe(first.begun[0]?.hash);
  });

  it('stops at the IP limit before the bot check, and frees the key', async () => {
    const { service, verifier, steps, cancelled } = harness({ ip: { allowed: false, retryAfterSeconds: 300 } });
    const error = await refusal(() => service.create(command()));
    expect(error).toBeInstanceOf(RateLimitedException);
    expect(verifier.calls).toEqual([]);
    expect(steps).toEqual([`ip:${IP}`]);
    expect(cancelled).toEqual(['k1']);
  });

  it('fails closed on the bot check, before the phone limit, and logs result=bot', async () => {
    const { service, verifier, steps, logs } = harness();
    verifier.pass = false;
    const error = await refusal(() => service.create(command()));
    expect(error).toBeInstanceOf(DomainException);
    expect(error).toMatchObject({ code: 'BOT_CHECK_FAILED' });
    expect(steps).toEqual([`ip:${IP}`]);
    expect(logs).toEqual(['ticket.hold eventId=e1 qty=2 result=bot']);
  });

  it('turns the phone hold limit into HOLD_LIMIT rate with Retry-After seconds', async () => {
    const { service, steps, logs } = harness({ phone: { allowed: false, retryAfterSeconds: 1200 } });
    const error = await refusal(() => service.create(command()));
    expect(error).toBeInstanceOf(HoldLimitException);
    expect(error).toMatchObject({ code: 'HOLD_LIMIT', errorData: { reason: 'rate', remaining: 0 }, retryAfterSeconds: 1200 });
    expect(steps).not.toContain('insert');
    expect(logs).toEqual(['ticket.hold eventId=e1 qty=2 result=limit_rate']);
  });

  it('logs sold_out from the writer, frees the key and rethrows', async () => {
    const { service, cancelled, logs } = harness({ writerError: soldOut(3) });
    const error = await refusal(() => service.create(command()));
    expect(error).toMatchObject({ code: 'SOLD_OUT', errorData: { available: 3 } });
    expect(cancelled).toEqual(['k1']);
    expect(logs).toEqual(['ticket.hold eventId=e1 qty=2 result=sold_out']);
  });

  it('never logs the name or the phone', async () => {
    const { service, logs } = harness();
    await service.create(command());
    for (const secret of ['บี', '0812345678', '812345678']) {
      expect(logs.filter((line) => line.includes(secret))).toEqual([]);
    }
  });
});
