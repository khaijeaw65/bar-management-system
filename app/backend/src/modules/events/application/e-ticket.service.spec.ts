import { createHash } from 'node:crypto';
import { DomainException } from '../../../common/domain-exception.js';
import type { ITicketRepository } from '../domain/ports/ticket.repository.port.js';
import type { IETicketPurchase } from '../domain/tickets.types.js';
import { ETicketService } from './e-ticket.service.js';
import type { EventPhotoService } from './event-photo.service.js';

const TOKEN = 'A'.repeat(43);
const PURCHASE: IETicketPurchase = {
  eventId: 'e1',
  title: 'Vinyl Night',
  startsAt: new Date('2027-01-15T13:00:00.000Z'),
  endsAt: new Date('2027-01-15T18:00:00.000Z'),
  posterKey: 'events/e1/poster.jpg',
  buyerName: 'บี',
  tickets: [
    { id: 't1', shortCode: 'AAAAAA', checkedInAt: null },
    { id: 't2', shortCode: 'BBBBBB', checkedInAt: new Date('2027-01-15T13:30:00.000Z') },
  ],
};

function harness(purchase: IETicketPurchase | null): { service: ETicketService; lookups: string[] } {
  const lookups: string[] = [];
  const tickets: Pick<ITicketRepository, 'findPurchaseByTokenHash'> = {
    findPurchaseByTokenHash: async (codeHash) => {
      lookups.push(codeHash);
      return purchase;
    },
  };
  const photos: Pick<EventPhotoService, 'urlFor'> = {
    urlFor: async (key) => (key ? `https://cdn.test/${key}` : null),
  };
  return { service: new ETicketService(tickets as ITicketRepository, photos as EventPhotoService), lookups };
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

describe('ETicketService', () => {
  it('looks the purchase up by the SHA-256 of the token and answers event, buyer and tickets only (P-5)', async () => {
    const { service, lookups } = harness(PURCHASE);

    const page = await service.read(TOKEN);

    expect(lookups).toEqual([createHash('sha256').update(TOKEN).digest('hex')]);
    expect(page).toEqual({
      event: {
        id: 'e1',
        title: 'Vinyl Night',
        startsAt: '2027-01-15T13:00:00.000Z',
        endsAt: '2027-01-15T18:00:00.000Z',
        posterUrl: 'https://cdn.test/events/e1/poster.jpg',
      },
      buyerName: 'บี',
      tickets: [
        { shortCode: 'AAAAAA', checkedInAt: null },
        { shortCode: 'BBBBBB', checkedInAt: '2027-01-15T13:30:00.000Z' },
      ],
    });
  });

  it('answers a malformed token 404 without a lookup, and an unknown one 404 (P-1, PG3)', async () => {
    const malformed = harness(PURCHASE);
    expect(await refusalCode(() => malformed.service.read('x'))).toBe('NOT_FOUND');
    expect(malformed.lookups).toEqual([]);
    expect(await refusalCode(() => harness(null).service.read(TOKEN))).toBe('NOT_FOUND');
  });
});
