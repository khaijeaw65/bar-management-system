import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { RestockChecklistResult } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import { RestockRequestService } from '../../inventory/application/restock-request.service.js';
import { IShiftRepository } from '../domain/ports/shift.repository.port.js';
import type { IShiftRecord } from '../domain/shift.types.js';
import type { ISentRestock } from './shift.types.js';

const BANGKOK_OFFSET_MS = 7 * 3600 * 1000;
const THAI_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

/** Restock checklist at close (BRIEF-128 P-4): sends ticked items to the purchasing reorder list. */
@Injectable()
export class ShiftRestockService {
  private readonly logger = new Logger(ShiftRestockService.name);

  public constructor(
    private readonly shiftRepository: IShiftRepository,
    private readonly restockRequestService: RestockRequestService,
  ) {}

  public async send(itemIds: readonly string[]): Promise<RestockChecklistResult> {
    const sent = await this.sendLocked(itemIds);
    this.logSent(sent);
    return sent.result;
  }

  // The open-shift lock serializes every checklist call (read-then-insert is atomic, TX-1) and orders it with close.
  @Transactional()
  private async sendLocked(itemIds: readonly string[]): Promise<ISentRestock> {
    const shift = await this.lockOpenShift();
    const result = await this.restockRequestService.requestRestock({ itemIds, note: this.buildNote(shift) });
    return { shiftId: shift.id, result };
  }

  private async lockOpenShift(): Promise<IShiftRecord> {
    const shift = await this.shiftRepository.lockOpen();
    if (!shift) throw new DomainException('NO_OPEN_SHIFT', 'ไม่มีกะที่เปิดอยู่', 409);
    return shift;
  }

  // PS1 label "ปิดกะ HH:mm · d <month>": Bangkok has no DST, so a fixed +7 h offset avoids an ICU dependency.
  private buildNote(shift: IShiftRecord): string {
    const local = new Date(shift.openedAt.getTime() + BANGKOK_OFFSET_MS);
    const time = `${this.twoDigits(local.getUTCHours())}:${this.twoDigits(local.getUTCMinutes())}`;
    const [, month, day] = shift.businessDate.split('-');
    return `ปิดกะ ${time} · ${Number(day)} ${this.monthLabel(Number(month))}`;
  }

  private twoDigits(value: number): string {
    return String(value).padStart(2, '0');
  }

  private monthLabel(month: number): string {
    const label = THAI_MONTHS[month - 1];
    if (!label) throw new Error(`Invalid business_date month: ${month}`);
    return label;
  }

  private logSent(sent: ISentRestock): void {
    this.logger.log(
      `shift.restock_requested shiftId=${sent.shiftId} requested=${sent.result.requested.length} alreadyRequested=${sent.result.alreadyRequested.length}`,
    );
  }
}
