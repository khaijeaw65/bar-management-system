import type { BlockedIngredient, MenuItem } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import {
  CLAIM_QTY_ERROR,
  claimCountLine,
  claimNote,
  claimQtyHint,
  distinctBlockers,
  parseClaimQty,
  stepClaimQty,
} from "./claim";

const JAMESON: BlockedIngredient = {
  inventoryItemId: "a0000000-0000-4000-8000-000000000001",
  name: "Jameson",
  containerName: "ขวด",
  containerSize: "700.000",
  unit: "ml",
};

const GIN: BlockedIngredient = {
  inventoryItemId: "a0000000-0000-4000-8000-000000000002",
  name: "Gin",
  containerName: "ขวด",
  containerSize: "700.000",
  unit: "ml",
};

const SYRUP: BlockedIngredient = {
  inventoryItemId: "a0000000-0000-4000-8000-000000000003",
  name: "Syrup",
  containerName: null,
  containerSize: null,
  unit: "ml",
};

describe("stock claim math and copy (BRIEF-114 P-6)", () => {
  it("converts containers and base units half-up to 3 dp, trimmed, and omits empty", () => {
    expect(parseClaimQty("", JAMESON)).toEqual({ ok: true, claimedQty: undefined });
    expect(parseClaimQty("  ", JAMESON)).toEqual({ ok: true, claimedQty: undefined });
    expect(parseClaimQty("1", JAMESON)).toEqual({ ok: true, claimedQty: "700" });
    expect(parseClaimQty("0.5", JAMESON)).toEqual({ ok: true, claimedQty: "350" });
    expect(parseClaimQty("0.51", { ...JAMESON, containerSize: "687.255" })).toEqual({
      ok: true,
      claimedQty: "350.5",
    });
    expect(parseClaimQty("150.25", SYRUP)).toEqual({ ok: true, claimedQty: "150.25" });
    expect(parseClaimQty("24", { ...SYRUP, unit: "piece" })).toEqual({ ok: true, claimedQty: "24" });
  });

  it("rejects zero, negative, non-numeric, and > 2 decimals with the board error", () => {
    for (const bad of ["0", "0.00", "-1", "abc", "1.234", "1e2"]) {
      expect(parseClaimQty(bad, JAMESON)).toEqual({ ok: false, error: CLAIM_QTY_ERROR });
    }
  });

  it("steps container qty cleanly and clears at 0", () => {
    expect(stepClaimQty("", 1)).toBe("1");
    expect(stepClaimQty("1", 1)).toBe("2");
    expect(stepClaimQty("1", -1)).toBe("");
    expect(stepClaimQty("2.5", -1)).toBe("1.5");
    expect(stepClaimQty("0.5", -1)).toBe("");
    expect(stepClaimQty("abc", 1)).toBe("1");
  });

  it("builds board hints, count lines, notes, and deduplicates blockers across variants", () => {
    expect(claimQtyHint("", JAMESON)).toBe("1 ขวด = 700 ml");
    expect(claimQtyHint("1", JAMESON)).toBe("≈ 700 ml (1 ขวด = 700 ml)");
    expect(claimQtyHint("150", SYRUP)).toBe("พิมพ์เป็น ml · ไม่มีขนาดขวด");

    expect(claimCountLine([JAMESON])).toBe("ระบบนับ Jameson = 0 ขวด");
    expect(claimCountLine([SYRUP])).toBe("ระบบนับ Syrup = 0 ml");
    expect(claimCountLine([JAMESON, GIN])).toBe("ระบบนับ Jameson, Gin = 0");

    expect(claimNote([JAMESON])).toBe("ขายได้จนกว่าจะรับของหรือนับสต็อก · ระบบตรวจตอนเปิดขวดใหม่");
    expect(claimNote([SYRUP])).toBe("ขายได้จนกว่าจะรับของหรือนับสต็อก · ระบบตรวจตอนนับสต็อก");
    expect(claimNote([JAMESON, GIN])).toBe("ขายได้จนกว่าจะรับของหรือนับสต็อก · ระบบตรวจตอนเปิดขวดใหม่");

    const item = {
      variants: [
        { blockedBy: [JAMESON, GIN] },
        { blockedBy: [JAMESON] },
      ],
    } as unknown as MenuItem;
    expect(distinctBlockers(item)).toEqual([JAMESON, GIN]);
  });
});
