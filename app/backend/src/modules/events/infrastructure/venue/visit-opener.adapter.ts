import { Injectable } from '@nestjs/common';
import { VisitService } from '../../../venue/application/visit.service.js';
import type { IReservedVisit } from '../../domain/reservations.types.js';
import { IVisitOpener } from '../../domain/ports/visit-opener.port.js';

/** Delegates to the venue module, which owns every visit transition (NEST-92). Arrive is a POS action (P-8). */
@Injectable()
export class VisitOpenerAdapter implements IVisitOpener {
  public constructor(private readonly visitService: VisitService) {}

  public async openReserved(visit: IReservedVisit): Promise<string> {
    return await this.visitService.openReserved({
      tableSeatId: visit.tableSeatId,
      guestLabel: visit.guestLabel,
      via: 'pos',
      staffId: visit.staffId,
    });
  }

  public async announceOpened(tableSeatId: string, visitId: string): Promise<void> {
    await this.visitService.announceOpened(tableSeatId, visitId);
  }
}
