import type { IEventCategory, IEventCategoryPatch } from '../events.types.js';

export abstract class IEventCategoryRepository {
  /** All categories, active and inactive, by sort order then name. */
  public abstract list(): Promise<IEventCategory[]>;
  public abstract findById(id: string): Promise<IEventCategory | null>;
  public abstract lockById(id: string): Promise<IEventCategory | null>;
  /** Appends after the highest sort order. Throws EventCategoryNameTakenError on an active name clash. */
  public abstract insert(name: string): Promise<IEventCategory>;
  /** Throws EventCategoryNameTakenError on an active name clash. */
  public abstract update(id: string, patch: IEventCategoryPatch): Promise<IEventCategory>;
}
