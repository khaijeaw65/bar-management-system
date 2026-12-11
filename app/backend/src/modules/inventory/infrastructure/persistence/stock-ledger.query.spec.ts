import { In } from 'typeorm';
import { lockItemsQuery } from './stock-ledger.query.js';

describe('lockItemsQuery (P-9, BRIEF-090 P-5)', () => {
  it('reads full rows FOR UPDATE (pessimistic_write) in id order without restricting columns', () => {
    const query = lockItemsQuery(['b', 'a']);
    expect(query).toEqual({
      where: { id: In(['b', 'a']) },
      order: { id: 'ASC' },
      lock: { mode: 'pessimistic_write' },
    });
    expect(query.select).toBeUndefined();
  });
});
