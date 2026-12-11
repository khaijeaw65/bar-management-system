import { Injectable } from '@nestjs/common';
import { StaffUserService } from '../../iam/application/staff-user.service.js';

/** BRIEF-094 P-13: display names through IamModule, one lookup per distinct staff id per response. */
@Injectable()
export class StaffNamesService {
  public constructor(private readonly staffUserService: StaffUserService) {}

  /** Unknown ids map to null. */
  public async namesOf(staffIds: ReadonlyArray<string | null>): Promise<Map<string, string | null>> {
    const ids = this.distinctIds(staffIds);
    const found = await Promise.all(ids.map((id) => this.staffUserService.findById(id)));
    return this.buildNameMap(ids, found);
  }

  private distinctIds(staffIds: ReadonlyArray<string | null>): string[] {
    return [...new Set(staffIds.filter((id): id is string => id !== null))].sort();
  }

  private buildNameMap(
    ids: readonly string[],
    found: ReadonlyArray<{ displayName: string } | null>,
  ): Map<string, string | null> {
    const names = new Map<string, string | null>();
    ids.forEach((id, index) => {
      const staff = found[index];
      names.set(id, staff ? staff.displayName : null);
    });
    return names;
  }
}
