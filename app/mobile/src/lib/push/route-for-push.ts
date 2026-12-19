import { UuidSchema } from '@bar/contracts';
import { z } from 'zod';

export type PushRoute =
  | { kind: 'order'; orderId: string }
  | { kind: 'seat'; seatId: string }
  | { kind: 'orders' };

const PushDataSchema = z.object({ refType: z.string(), refId: UuidSchema });

/** The only routing decision for a tapped push (`data` = BRIEF-064 payload). Anything unknown lands on the orders tab. */
export function routeForPush(data: unknown): PushRoute {
  const parsed = PushDataSchema.safeParse(data);
  if (!parsed.success) return { kind: 'orders' };
  if (parsed.data.refType === 'order') return { kind: 'order', orderId: parsed.data.refId };
  if (parsed.data.refType === 'table_seat') return { kind: 'seat', seatId: parsed.data.refId };
  return { kind: 'orders' };
}
