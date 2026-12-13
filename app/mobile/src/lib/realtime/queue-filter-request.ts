import type { FilterType } from '../../hooks/useQueueFilter';

/** A filter the queue should switch to once (after a send → "ใหม่"). Consume-once store, same pattern as new-orders.ts. */
let pending: FilterType | null = null;
const listeners = new Set<() => void>();

export function requestQueueFilter(filter: FilterType): void {
  pending = filter;
  listeners.forEach((listener) => listener());
}

export function consumeQueueFilterRequest(): FilterType | null {
  const filter = pending;
  pending = null;
  return filter;
}

export function subscribeQueueFilterRequest(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
