import type { BlockedIngredient, MenuItem } from "@bar/contracts";
import { toScaled } from "./decimal";
import { trimQuantity, UNIT_WORDS } from "./quantity";
import { typedToBase } from "./units";

export const CLAIM_QTY_ERROR = "ใส่จำนวนมากกว่า 0 หรือเว้นว่างไว้";

export type ClaimQtyResult =
  | { ok: true; claimedQty: string | undefined }
  | { ok: false; error: string };

/** Distinct blocked ingredients across all variants of a menu item (G2 R3 / BRIEF-114 P-6). */
export function distinctBlockers(item: MenuItem): BlockedIngredient[] {
  const seen = new Set<string>();
  const out: BlockedIngredient[] = [];
  for (const variant of item.variants) {
    for (const blocker of variant.blockedBy ?? []) {
      if (seen.has(blocker.inventoryItemId)) continue;
      seen.add(blocker.inventoryItemId);
      out.push(blocker);
    }
  }
  return out;
}

/** Unit label shown beside the optional qty input and in the "= 0 <unit>" line (G2 R4). */
export function blockerUnitLabel(blocker: BlockedIngredient): string {
  if (blocker.containerSize !== null) return blocker.containerName ?? UNIT_WORDS[blocker.unit];
  return UNIT_WORDS[blocker.unit];
}

/**
 * Validates optional typed qty (> 0, <= 2 decimals) and converts containers -> base units (half-up 3 dp, trimmed).
 * Empty string -> { ok: true, claimedQty: undefined } so the caller omits the key (BRIEF-114 P-6).
 */
export function parseClaimQty(raw: string, blocker: BlockedIngredient): ClaimQtyResult {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return { ok: true, claimedQty: undefined };
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return { ok: false, error: CLAIM_QTY_ERROR };
  const base = typedToBase(trimmed, blocker.containerSize);
  if (base === null) return { ok: false, error: CLAIM_QTY_ERROR };
  const scaled = toScaled(base, 3);
  if (scaled === null || scaled <= BigInt(0)) return { ok: false, error: CLAIM_QTY_ERROR };
  return { ok: true, claimedQty: base };
}

/** Steps container quantity by +1 or -1; stepping to <= 0 clears back to empty optional qty. */
export function stepClaimQty(raw: string, delta: 1 | -1): string {
  const trimmed = raw.trim();
  const current = /^\d+(?:\.\d{1,2})?$/.test(trimmed) ? Number(trimmed) : 0;
  const next = Math.round((current + delta) * 100) / 100;
  if (next <= 0) return "";
  return String(next);
}

/** Helper line under the qty input, matching StockSheet.dc.html renderVals(). */
export function claimQtyHint(raw: string, blocker: BlockedIngredient): string {
  const baseWord = UNIT_WORDS[blocker.unit];
  if (blocker.containerSize === null) return `พิมพ์เป็น ${baseWord} · ไม่มีขนาดขวด`;
  const container = blockerUnitLabel(blocker);
  const def = `1 ${container} = ${trimQuantity(blocker.containerSize)} ${baseWord}`;
  const parsed = parseClaimQty(raw, blocker);
  if (parsed.ok && parsed.claimedQty !== undefined) {
    return `≈ ${parsed.claimedQty} ${baseWord} (${def})`;
  }
  return def;
}

/** Count summary line inside the modal (StockSheet.dc.html / G2 R5). */
export function claimCountLine(blockers: readonly BlockedIngredient[]): string {
  if (blockers.length === 1 && blockers[0]) {
    return `ระบบนับ ${blockers[0].name} = 0 ${blockerUnitLabel(blockers[0])}`;
  }
  const names = blockers.map((blocker) => blocker.name).join(", ");
  return `ระบบนับ ${names} = 0`;
}

/** Footnote under the form explaining when the claim is checked (G2 R5 / StockSheet.dc.html). */
export function claimNote(blockers: readonly BlockedIngredient[]): string {
  if (blockers.length === 1 && blockers[0]) {
    if (blockers[0].containerSize === null) {
      return "ขายได้จนกว่าจะรับของหรือนับสต็อก · ระบบตรวจตอนนับสต็อก";
    }
    return `ขายได้จนกว่าจะรับของหรือนับสต็อก · ระบบตรวจตอนเปิด${blockerUnitLabel(blockers[0])}ใหม่`;
  }
  const containers = blockers
    .filter((blocker) => blocker.containerSize !== null)
    .map((blocker) => blockerUnitLabel(blocker));
  if (containers.length === 0) {
    return "ขายได้จนกว่าจะรับของหรือนับสต็อก · ระบบตรวจตอนนับสต็อก";
  }
  const unique = new Set(containers);
  const label = unique.size === 1 ? containers[0] : "ของ";
  return `ขายได้จนกว่าจะรับของหรือนับสต็อก · ระบบตรวจตอนเปิด${label}ใหม่`;
}
