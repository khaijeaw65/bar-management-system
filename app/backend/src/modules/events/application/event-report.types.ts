import type { EventReportWeek } from '@bar/contracts';
import type { IReportEvent } from '../domain/ports/event-report.queries.port.js';

export interface IEventReportParts {
  event: IReportEvent;
  revenue: string;
  weeks: EventReportWeek[];
  openBills: number;
}
