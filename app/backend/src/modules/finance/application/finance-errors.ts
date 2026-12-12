import { DomainException } from '../../../common/domain-exception.js';
import { ExpenseNotManualError, SystemCategoryError } from '../domain/finance.errors.js';

/** Domain errors leave the (rolled-back) transaction and become envelope errors here (NEST-14). */
export function toFinanceDomainError(error: unknown): unknown {
  if (error instanceof SystemCategoryError) {
    return new DomainException('SYSTEM_CATEGORY', 'หมวดระบบแก้ไขหรือลบไม่ได้', 409);
  }
  if (error instanceof ExpenseNotManualError) {
    return new DomainException('EXPENSE_NOT_MANUAL', 'รายการนี้มาจากต้นทางอื่น แก้ไขหรือลบที่นี่ไม่ได้', 409);
  }
  return error;
}

export function categoryNotFound(): DomainException {
  return new DomainException('NOT_FOUND', 'ไม่พบหมวดค่าใช้จ่าย', 404);
}
