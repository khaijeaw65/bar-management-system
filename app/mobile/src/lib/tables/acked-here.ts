/**
 * Seats whose call this phone acknowledged. The server echoes `table.staff_call_cleared` to every
 * phone, this one included — the echo must close silently instead of "{me} รับเรียก … แล้ว".
 */
const ackedHere = new Set<string>();

export function markAckedHere(seatId: string): void {
  ackedHere.add(seatId);
}

/** True once for a seat this phone acknowledged, then forgets it. */
export function consumeAckedHere(seatId: string): boolean {
  return ackedHere.delete(seatId);
}

export function resetAckedHere(): void {
  ackedHere.clear();
}
