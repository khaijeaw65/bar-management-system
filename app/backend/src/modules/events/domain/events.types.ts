import type { EventKind, EventStatus } from '@bar/contracts';

/** Domain shapes for events E① (BRIEF-093). Money stays a NUMERIC string end to end. */

export interface IEventCategory {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}

export interface IEventCategoryPatch {
  name?: string;
  sortOrder?: number;
  isActive?: boolean;
}

export interface IEventRecord {
  id: string;
  kind: EventKind;
  categoryId: string | null;
  categoryName: string | null;
  title: string;
  posterKey: string | null;
  description: string | null;
  startsAt: Date;
  endsAt: Date;
  performer: string | null;
  performerFee: string | null;
  status: EventStatus;
  createdAt: Date;
  updatedAt: Date;
}

/** The writable fields of an event row (P-5), already checked. */
export interface IEventFields {
  kind: 'ticketed' | 'open';
  categoryId: string | null;
  title: string;
  posterKey: string | null;
  description: string | null;
  startsAt: Date;
  endsAt: Date;
  performer: string | null;
  performerFee: string | null;
}

export interface IEventWindow {
  startsAt: Date;
  endsAt: Date;
}
