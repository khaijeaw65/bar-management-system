import { Injectable } from '@nestjs/common';
import { DomainException } from '../../../common/domain-exception.js';
import { IRestockRequestRepository } from '../domain/ports/restock-request.repository.port.js';
import type { IRestockRequestInput, IRestockRequestResult } from '../domain/restock-request.types.js';

const ITEM_NOT_FOUND = 'ไม่พบรายการสต็อก';

/**
 * Exported port for shift-cash-close (BRIEF-128 P-3): puts items on the purchasing reorder list.
 * Joins the caller's transaction (no @Transactional here); the caller serializes checklist calls.
 * `created_by` comes from AuditSubscriber, so no staff id is passed.
 */
@Injectable()
export class RestockRequestService {
  public constructor(private readonly restockRequestRepository: IRestockRequestRepository) {}

  public async requestRestock(input: IRestockRequestInput): Promise<IRestockRequestResult> {
    const lockedIds = await this.lockActiveItems(input.itemIds);
    const openIds = await this.restockRequestRepository.findOpenItemIds(lockedIds);
    const newIds = this.withoutOpen(lockedIds, openIds);
    await this.restockRequestRepository.insertPending({ itemIds: newIds, note: input.note });
    return this.toResult(input.itemIds, newIds);
  }

  // Unknown or archived ids → 404 before anything is written; the lock also blocks an archive until commit.
  private async lockActiveItems(itemIds: readonly string[]): Promise<string[]> {
    const lockedIds = await this.restockRequestRepository.lockActiveItems(itemIds);
    if (lockedIds.length !== itemIds.length) throw new DomainException('NOT_FOUND', ITEM_NOT_FOUND, 404);
    return lockedIds;
  }

  // Keeps the locked (id) order, so rows are inserted in id order (P-3 step 3).
  private withoutOpen(lockedIds: readonly string[], openIds: readonly string[]): string[] {
    const open = new Set(openIds);
    return lockedIds.filter((id) => !open.has(id));
  }

  private toResult(itemIds: readonly string[], newIds: readonly string[]): IRestockRequestResult {
    const requested = new Set(newIds);
    return {
      requested: itemIds.filter((id) => requested.has(id)),
      alreadyRequested: itemIds.filter((id) => !requested.has(id)),
    };
  }
}
