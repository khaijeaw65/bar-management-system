import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { TICKET_CODE_ALPHABET, isTicketToken, newShortCode, newTicketToken, tokenHash } from './ticket-codes.js';

describe('ticket codes (BRIEF-142 P-3.7)', () => {
  it('uses the 32-symbol alphabet without I, O, 0 or 1', () => {
    expect(TICKET_CODE_ALPHABET).toHaveLength(32);
    expect(new Set(TICKET_CODE_ALPHABET).size).toBe(32);
    expect(TICKET_CODE_ALPHABET).not.toMatch(/[IO01]/);
  });

  it('makes 6-character codes from that alphabet only', () => {
    for (let round = 0; round < 500; round += 1) {
      expect(newShortCode()).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    }
  });

  it('makes 43-character base64url tokens that differ every time', () => {
    const tokens = Array.from({ length: 50 }, () => newTicketToken());
    for (const token of tokens) expect(isTicketToken(token)).toBe(true);
    expect(new Set(tokens).size).toBe(50);
  });

  it('hashes a token to its SHA-256 hex digest', () => {
    expect(tokenHash('abc')).toBe(createHash('sha256').update('abc').digest('hex'));
    expect(tokenHash('abc')).toMatch(/^[0-9a-f]{64}$/);
  });

  it('accepts only the token shape', () => {
    expect(isTicketToken('A'.repeat(43))).toBe(true);
    expect(isTicketToken('x')).toBe(false);
    expect(isTicketToken('A'.repeat(44))).toBe(false);
    expect(isTicketToken(`${'A'.repeat(42)}=`)).toBe(false);
  });
});
