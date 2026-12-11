import type { EventStatus } from '@bar/contracts';
import type { IEventFields, IEventRecord, IEventWindow } from '../events.types.js';

export abstract class IEventRepository {
  /** Newest first (`starts_at DESC, id DESC`), at most 200. */
  public abstract list(status: EventStatus | undefined): Promise<IEventRecord[]>;
  public abstract findById(id: string): Promise<IEventRecord | null>;
  /** `SELECT … FOR UPDATE` on the event row (P-17). */
  public abstract lockById(id: string): Promise<IEventRecord | null>;
  public abstract insert(id: string, fields: IEventFields): Promise<void>;
  public abstract update(id: string, fields: IEventFields): Promise<void>;
  public abstract markPublished(id: string): Promise<void>;
  /** PS4: a confirmed (`booked` / `arrived`) whole-bar booking overlaps the window. */
  public abstract overlapsWholeBarBooking(window: IEventWindow): Promise<boolean>;
}
