import { formatPoNo } from './po-number.js';

describe('formatPoNo', () => {
  it('pads 1..9999 to 4 digits and keeps 5+ digits intact', () => {
    expect(formatPoNo(1)).toBe('PO-0001');
    expect(formatPoNo('12')).toBe('PO-0012');
    expect(formatPoNo(9999)).toBe('PO-9999');
    expect(formatPoNo('10000')).toBe('PO-10000');
  });
});
