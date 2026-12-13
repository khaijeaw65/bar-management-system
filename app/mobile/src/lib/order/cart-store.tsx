import { createContext, useCallback, useContext, useMemo, useReducer, type ReactNode } from 'react';
import {
  canSend,
  cartReducer,
  cartSummary,
  createCart,
  editsLocked,
  type CartAction,
  type CartLine,
  type CartState,
  type NewCartLine,
} from './cart';

// One cart per visit, in memory while the app runs (CD-14 R6 · requirements R7 · brief B5):
// the provider sits at the app root so leaving the menu screen does not drop the cart.
type CartsByVisit = Record<string, CartState>;
type StoreAction = { visitId: string; action: CartAction };

function storeReducer(carts: CartsByVisit, { visitId, action }: StoreAction): CartsByVisit {
  return { ...carts, [visitId]: cartReducer(carts[visitId] ?? createCart(), action) };
}

interface CartStore {
  carts: CartsByVisit;
  dispatch: (action: StoreAction) => void;
}

const CartContext = createContext<CartStore | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [carts, dispatch] = useReducer(storeReducer, {});
  const store = useMemo(() => ({ carts, dispatch }), [carts]);
  return <CartContext.Provider value={store}>{children}</CartContext.Provider>;
}

export interface VisitCart {
  /** Whole cart state for the send flow (key, sending, failure). */
  state: CartState;
  locked: boolean;
  sendable: boolean;
  lines: CartLine[];
  summary: { count: number; total: string };
  add: (line: NewCartLine) => void;
  setQuantity: (id: string, quantity: number) => void;
  remove: (id: string) => void;
  /** Send-flow actions for this visit; the store outlives the route, so it works after unmount (C7). */
  dispatch: (action: CartAction) => void;
}

export function useVisitCart(visitId: string): VisitCart {
  const store = useContext(CartContext);
  if (!store) throw new Error('useVisitCart must be used inside CartProvider');
  const { carts, dispatch } = store;
  const cart = carts[visitId] ?? createCart();
  const add = useCallback(
    (line: NewCartLine) => dispatch({ visitId, action: { type: 'add', line } }),
    [dispatch, visitId],
  );
  const setQuantity = useCallback(
    (id: string, quantity: number) => dispatch({ visitId, action: { type: 'quantity', id, quantity } }),
    [dispatch, visitId],
  );
  const remove = useCallback(
    (id: string) => dispatch({ visitId, action: { type: 'remove', id } }),
    [dispatch, visitId],
  );
  const dispatchVisit = useCallback((action: CartAction) => dispatch({ visitId, action }), [dispatch, visitId]);
  return {
    state: cart,
    locked: editsLocked(cart),
    sendable: canSend(cart),
    lines: cart.lines,
    summary: cartSummary(cart),
    add,
    setQuantity,
    remove,
    dispatch: dispatchVisit,
  };
}
