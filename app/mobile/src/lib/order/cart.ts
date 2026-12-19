import type { z } from 'zod';
import type { MenuItem, PlaceOrderItemSchema, PlaceOrderRequest, UnavailableLine, UnavailableReason } from '@bar/contracts';
import { formatMoney, fromSatang, toSatang } from './money';

type PlaceOrderItem = z.infer<typeof PlaceOrderItemSchema>;

/** One cart line before it gets an id; the send fields match PlaceOrderItemSchema (BRIEF-075). */
export interface NewCartLine {
  itemId: string;
  itemName: string;
  /** Set for charge items (cart chip "ค่าบริการ"); other items may leave it out. */
  itemType?: MenuItem['itemType'];
  variantId: string;
  variantName: string;
  modifierOptionIds: string[];
  modifierNames: string[];
  orderedByName: string | null;
  notes: string | null;
  quantity: number;
  unitPrice: string;
}

export interface CartLine extends NewCartLine {
  id: string;
  /** Void line after a 409 ITEM_UNAVAILABLE; send stays blocked until it is removed. */
  unavailable: UnavailableReason | null;
}

/** Why the last send failed (brief §2 failure table). `network` is ambiguous: retry with the same key. */
export type SendFailure =
  | { kind: 'network' }
  | { kind: 'unavailable'; lines: UnavailableLine[] }
  | { kind: 'closed' }
  | { kind: 'forbidden' }
  | { kind: 'rejected'; message: string };

/** Lines are newest-first (CD-14 §9). */
export interface CartState {
  nextId: number;
  lines: CartLine[];
  /** Idempotency-Key of this cart's send; null until the first send and after any edit (CD-14 §4). */
  idempotencyKey: string | null;
  sending: boolean;
  failure: SendFailure | null;
}

export type CartAction =
  | { type: 'add'; line: NewCartLine }
  | { type: 'quantity'; id: string; quantity: number }
  | { type: 'remove'; id: string }
  | { type: 'sendStart'; key: string }
  | { type: 'sendFailed'; failure: SendFailure; dropKey?: boolean }
  | { type: 'clearFailure' }
  | { type: 'markUnavailable'; lines: UnavailableLine[] }
  | { type: 'reset' };

export function createCart(): CartState {
  return { nextId: 1, lines: [], idempotencyKey: null, sending: false, failure: null };
}

/** C5: no edits while a send is in flight or after an ambiguous failure — the retry must carry the same cart. cart·7 (table closed) is locked too, as on the CD-14 board. */
export function editsLocked(state: CartState): boolean {
  return state.sending || state.failure?.kind === 'network' || state.failure?.kind === 'closed';
}

export function canSend(state: CartState): boolean {
  const blocked = state.failure?.kind === 'closed' || state.failure?.kind === 'forbidden';
  return !state.sending && !blocked && state.lines.length > 0 && state.lines.every((line) => line.unavailable === null);
}

export function markUnavailable(state: CartState, unavailable: readonly UnavailableLine[]): CartState {
  const reasons = new Map(unavailable.map((entry) => [entry.variantId, entry.reason]));
  return {
    ...state,
    lines: state.lines.map((line) => {
      const reason = reasons.get(line.variantId);
      return reason ? { ...line, unavailable: reason } : line;
    }),
  };
}

/** Live lines whose menu item cannot be ordered now (BRIEF-095); lines already void are not matched again. */
export function unavailableCartLines(lines: readonly CartLine[], items: readonly MenuItem[]): UnavailableLine[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  return lines.flatMap((line) => {
    const item = byId.get(line.itemId);
    // The contract sends a reason whenever availableNow is false; without one there is no void copy to show.
    if (line.unavailable !== null || !item || item.availableNow || !item.unavailableReason) return [];
    return [{ variantId: line.variantId, reason: item.unavailableReason }];
  });
}

/** Same item + same options + same name + same note → one line (web cart.ts signature). */
function mergeKey(line: NewCartLine): string {
  const options = [...line.modifierOptionIds].sort((left, right) => left.localeCompare(right)).join(',');
  return [line.variantId, options, line.orderedByName ?? '', line.notes ?? ''].join('|');
}

function clampQuantity(quantity: number): number {
  return Math.min(99, Math.max(1, quantity));
}

function addLine(state: CartState, line: NewCartLine): CartState {
  const key = mergeKey(line);
  const match = state.lines.find((entry) => mergeKey(entry) === key);
  if (match) {
    const quantity = clampQuantity(match.quantity + line.quantity);
    return { ...state, lines: state.lines.map((entry) => (entry.id === match.id ? { ...entry, quantity } : entry)) };
  }
  const added: CartLine = { ...line, id: `line-${state.nextId}`, unavailable: null };
  return { ...state, nextId: state.nextId + 1, lines: [added, ...state.lines] };
}

type EditAction = Extract<CartAction, { type: 'add' | 'quantity' | 'remove' }>;

function applyEdit(state: CartState, action: EditAction): CartState {
  switch (action.type) {
    case 'add':
      return addLine(state, action.line);
    case 'quantity':
      return {
        ...state,
        lines: state.lines.map((line) =>
          line.id === action.id ? { ...line, quantity: clampQuantity(action.quantity) } : line,
        ),
      };
    case 'remove':
      return { ...state, lines: state.lines.filter((line) => line.id !== action.id) };
  }
}

/** An edited cart is a different order: drop the key; a fixed unavailable / rejected failure goes away. */
function edit(state: CartState, action: EditAction): CartState {
  if (editsLocked(state)) return state;
  const next = { ...applyEdit(state, action), idempotencyKey: null };
  const voidLeft = next.lines.some((line) => line.unavailable !== null);
  const settled =
    next.failure?.kind === 'rejected' || (next.failure?.kind === 'unavailable' && !voidLeft) ? null : next.failure;
  return { ...next, failure: settled };
}

function sendFailed(state: CartState, failure: SendFailure, dropKey: boolean): CartState {
  const failed = { ...state, sending: false, failure };
  const keyed = dropKey || failure.kind === 'rejected' ? { ...failed, idempotencyKey: null } : failed;
  return failure.kind === 'unavailable' ? markUnavailable(keyed, failure.lines) : keyed;
}

export function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case 'add':
    case 'quantity':
    case 'remove':
      return edit(state, action);
    case 'sendStart':
      return { ...state, idempotencyKey: action.key, sending: true, failure: null };
    case 'sendFailed':
      return sendFailed(state, action.failure, action.dropKey === true);
    case 'clearFailure':
      return { ...state, failure: null };
    case 'markUnavailable':
      return markUnavailable(state, action.lines);
    case 'reset':
      return createCart();
  }
}

export function lineTotal(line: CartLine): string {
  return fromSatang(toSatang(line.unitPrice) * line.quantity);
}

/** Live lines only — a void line (cart·5 / ·9) is struck out of the count and the total, as on the CD-14 board. */
export function cartSummary(state: CartState): { count: number; total: string } {
  const live = state.lines.filter((line) => line.unavailable === null);
  return {
    count: live.reduce((sum, line) => sum + line.quantity, 0),
    total: fromSatang(live.reduce((sum, line) => sum + toSatang(line.unitPrice) * line.quantity, 0)),
  };
}

export function cartBarLabel(state: CartState): string {
  const { count, total } = cartSummary(state);
  return `ตะกร้า ${count} รายการ · ${formatMoney(total)}`;
}

export function toPlaceOrderItem(line: CartLine): PlaceOrderItem {
  return {
    variantId: line.variantId,
    quantity: line.quantity,
    modifierOptionIds: line.modifierOptionIds,
    orderedByName: line.orderedByName,
    notes: line.notes,
  };
}

/** Send body: void lines never go out (they also block send — brief §2). */
export function toPlaceOrderRequest(state: CartState): PlaceOrderRequest {
  return { items: state.lines.filter((line) => line.unavailable === null).map(toPlaceOrderItem) };
}
