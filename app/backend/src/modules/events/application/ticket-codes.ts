import { createHash, randomBytes, randomInt } from 'node:crypto';

// Ticket door codes and e-ticket link tokens (BRIEF-142 P-3.7, design *Rules*: only the hash is stored).

/** R1 / reviewer R1: A–Z without I and O, digits 2–9 — 32 symbols that read unambiguously at the door. */
export const TICKET_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TICKET_CODE_LENGTH = 6;
/** 32 random bytes in base64url (as `guest-token.ts`), so always 43 characters. */
const TICKET_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function newShortCode(): string {
  let code = '';
  for (let index = 0; index < TICKET_CODE_LENGTH; index += 1) {
    code += TICKET_CODE_ALPHABET.charAt(randomInt(TICKET_CODE_ALPHABET.length));
  }
  return code;
}

export function newTicketToken(): string {
  return randomBytes(32).toString('base64url');
}

/** SHA-256 hex — the only form of the token the database keeps (`ticket.code_hash`). */
export function tokenHash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** P-1: anything else is answered 404 without a query. */
export function isTicketToken(value: string): boolean {
  return TICKET_TOKEN_PATTERN.test(value);
}
