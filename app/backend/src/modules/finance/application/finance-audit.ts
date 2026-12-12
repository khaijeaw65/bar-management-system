import type { AuditRecord } from '../../../common/audit/audit-log.types.js';
import type { IFinanceApproval } from './finance-service.types.js';

/** The audit row of a soft delete (P-6): `audit_action` has no DELETE, so it is an UPDATE of deleted_at. */
export function softDeleteAudit(entity: 'expense' | 'expense_category', entityId: string, approval: IFinanceApproval): AuditRecord {
  return {
    entity,
    entityId,
    action: 'UPDATE',
    changedFields: {
      deleted_at: { from: null, to: approval.approvedAt.toISOString() },
      approved_by: { from: null, to: approval.approvedBy },
    },
  };
}
