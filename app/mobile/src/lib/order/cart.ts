import type { z } from 'zod';
import type { PlaceOrderItemSchema } from '@bar/contracts';
import { formatMoney, fromSatang, toSatang } from './money';

type PlaceOrderItem = z.infer<typeof PlaceOrderItemSchema>;

/** One cart line before it gets an id; the send fields match PlaceOrderItemSchema (BRIEF-075). */
export interface NewCartLine {
  itemId: string;
  itemName: string;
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
}

/** Lines are newest-first (CD-14 §9). */
export interface CartState {
  nextId: number;
  lines: CartLine[];
}

export type CartAction =
  | { type: 'add'; line: NewCartLine }
  | { type: 'quantity'; id: string; quantity: number }
  | { type: 'remove'; id: string };

export function createCart(): CartState {
  return { nextId: 1, lines: [] };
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
  const added: CartLine = { ...line, id: `line-${state.nextId}` };
  return { nextId: state.nextId + 1, lines: [added, ...state.lines] };
}

export function cartReducer(state: CartState, action: CartAction): CartState {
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

export function lineTotal(line: CartLine): string {
  return fromSatang(toSatang(line.unitPrice) * line.quantity);
}

export function cartSummary(state: CartState): { count: number; total: string } {
  return {
    count: state.lines.reduce((sum, line) => sum + line.quantity, 0),
    total: fromSatang(state.lines.reduce((sum, line) => sum + toSatang(line.unitPrice) * line.quantity, 0)),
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
