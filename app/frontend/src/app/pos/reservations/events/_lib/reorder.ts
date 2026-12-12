import type { EventCategory } from "@bar/contracts";

// P-7: the API has no bulk reorder, so each moved row gets its own `sortOrder`.
export function movedIds(ids: string[], id: string, target: string, after: boolean): string[] {
  const rest = ids.filter((value) => value !== id);
  const at = rest.indexOf(target) + (after ? 1 : 0);
  return [...rest.slice(0, at), id, ...rest.slice(at)];
}

/** The rows whose stored order differs from their new place, in the new order. */
export function orderChanges(categories: EventCategory[], ids: string[]): Array<{ id: string; sortOrder: number }> {
  return ids.flatMap((id, index) => {
    const found = categories.find((category) => category.id === id);
    return found && found.sortOrder !== index ? [{ id, sortOrder: index }] : [];
  });
}
