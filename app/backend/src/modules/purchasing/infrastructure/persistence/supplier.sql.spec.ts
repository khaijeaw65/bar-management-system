import { QueryFailedError } from 'typeorm';
import { isNameCollision } from './supplier.sql.js';

function queryError(driver: { code: string; constraint: string }): QueryFailedError {
  return new QueryFailedError('INSERT INTO supplier', [], Object.assign(new Error('duplicate key'), driver));
}

describe('isNameCollision', () => {
  it('is true only for 23505 on uq_supplier_name_active', () => {
    expect(isNameCollision(queryError({ code: '23505', constraint: 'uq_supplier_name_active' }))).toBe(true);
    expect(isNameCollision(queryError({ code: '23505', constraint: 'supplier_pkey' }))).toBe(false);
    expect(isNameCollision(queryError({ code: '23503', constraint: 'uq_supplier_name_active' }))).toBe(false);
    expect(isNameCollision(new Error('connection lost'))).toBe(false);
  });
});
