import { In } from 'typeorm';
import { lockItemsQuery } from './stock-ledger.query.js';

describe('lockItemsQuery (P-9)', () => {
  it('reads the items FOR UPDATE (pessimistic_write) in id order', () => {
    expect(lockItemsQuery(['b', 'a'])).toEqual({
      where: { id: In(['b', 'a']) },
      order: { id: 'ASC' },
      lock: { mode: 'pessimistic_write' },
    });
  });
});
