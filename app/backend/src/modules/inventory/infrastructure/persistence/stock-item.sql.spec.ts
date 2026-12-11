import { QueryFailedError } from 'typeorm';
import { containsPattern, isNameCollision } from './stock-item.sql.js';

function queryError(driver: { code: string; constraint: string }): QueryFailedError {
  return new QueryFailedError('INSERT INTO inventory_item', [], Object.assign(new Error('duplicate key'), driver));
}

describe('isNameCollision', () => {
  it('is true only for 23505 on uq_inventory_item_name_active', () => {
    expect(isNameCollision(queryError({ code: '23505', constraint: 'uq_inventory_item_name_active' }))).toBe(true);
    expect(isNameCollision(queryError({ code: '23505', constraint: 'inventory_item_pkey' }))).toBe(false);
    expect(isNameCollision(queryError({ code: '23503', constraint: 'uq_inventory_item_name_active' }))).toBe(false);
    expect(isNameCollision(new Error('connection lost'))).toBe(false);
  });
});

describe('containsPattern', () => {
  it('wraps the text and escapes LIKE wildcards and the escape character', () => {
    expect(containsPattern('jam')).toBe('%jam%');
    expect(containsPattern('50%_off\\')).toBe('%50\\%\\_off\\\\%');
  });
});
