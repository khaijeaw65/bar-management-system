import type { PurchaseOrder } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/utils/business-date";
import { cashDraft, checkReceipt, draftTotal, receiveDraft, receiveFlag, type ReceiveLine } from "./receipt-form";

const po: PurchaseOrder = {
  id: "b0000000-0000-4000-8000-000000000013",
  poNo: "PO-0011",
  supplierId: "b0000000-0000-4000-8000-000000000001",
  supplierName: "เจริญผล ลิคเคอร์",
  status: "sent",
  sentAt: "2026-12-10T03:00:00.000Z",
  note: null,
  expectedTotal: "26160.00",
  createdAt: "2026-12-10T03:00:00.000Z",
  updatedAt: "2026-12-10T03:00:00.000Z",
  lines: [
    { id: "l1", inventoryItemId: "i1", itemName: "Jameson", unit: "ml", containerName: "ขวด", containerSize: "700.000", purchaseUnit: "ลัง", unitsPerPurchase: "8400.000", qtyPurchaseUnits: "1.000", expectedUnitCost: "9360.00", lineTotal: "9360.00" },
    { id: "l2", inventoryItemId: "i2", itemName: "Gin", unit: "ml", containerName: "ขวด", containerSize: "700.000", purchaseUnit: "ลัง", unitsPerPurchase: "8400.000", qtyPurchaseUnits: "2.000", expectedUnitCost: "8400.00", lineTotal: "16800.00" },
  ],
};

const receive = (credit: number | null) => receiveDraft(po, credit, "2026-12-12", addDays);
const line = (draft: ReturnType<typeof receive>, index: number) => draft.lines[index] as ReceiveLine;

describe("receive form (P-8)", () => {
  it("defaults: got = ordered, price = expected, unpaid with due today + credit days; 0 days → paid", () => {
    const draft = receive(30);
    expect([line(draft, 0).got, line(draft, 0).price, line(draft, 1).got]).toEqual(["1", "9360.00", "2"]);
    expect([draft.paid, draft.due, draft.method]).toEqual([false, "2027-01-11", "transfer"]);
    expect([receive(0).paid, receive(0).due]).toEqual([true, null]);
    // An archived supplier is not in the active list: credit unknown → unpaid, no date (the manager picks one).
    expect([receive(null).paid, receive(null).due]).toEqual([false, null]);
  });

  it("flags ครบ / ขาด / เกินที่สั่ง", () => {
    const draft = receive(30);
    expect(receiveFlag(line(draft, 0))).toEqual({ kind: "full", diff: "0" });
    expect(receiveFlag({ ...line(draft, 1), got: "0" })).toEqual({ kind: "short", diff: "2" });
    expect(receiveFlag({ ...line(draft, 0), got: "2" })).toEqual({ kind: "over", diff: "1" });
  });

  it("leaves got-0 lines out of the body", () => {
    const draft = receive(30);
    draft.lines = [{ ...line(draft, 0), price: "9480.00" }, { ...line(draft, 1), got: "0" }];
    expect(checkReceipt(draft).body).toEqual({
      source: "po",
      poId: po.id,
      supplierId: null,
      lines: [{ inventoryItemId: "i1", description: null, qtyPurchaseUnits: "1", lineTotal: "9480.00" }],
      paymentMethod: "transfer",
      paid: false,
      dueDate: "2027-01-11",
      photoKey: null,
    });
    expect(draftTotal(draft)).toBe("9480.00");
  });

  it("errors: empty price, missing due, every got 0", () => {
    const draft = receive(30);
    expect(checkReceipt({ ...draft, lines: [{ ...line(draft, 0), price: "" }, line(draft, 1)] })).toMatchObject({ count: 1, lines: { l1: { price: "ใส่ราคา" } } });
    expect(checkReceipt({ ...draft, due: null })).toMatchObject({ count: 1, due: "เลือกวันที่" });
    expect(checkReceipt({ ...draft, lines: draft.lines.map((entry) => ({ ...entry, got: "0" })) })).toMatchObject({ count: 1, form: "ต้องได้รับอย่างน้อย 1 รายการ" });
  });
});

describe("cash-buy form (P-8)", () => {
  const wings = { inventoryItemId: "w", name: "ปีกไก่", unit: "piece" as const, containerName: null, containerSize: null, purchaseUnit: null, unitsPerPurchase: null };

  it("stock and expense lines, paid in cash", () => {
    const draft = cashDraft("k1");
    draft.supplierId = "s4";
    draft.lines = [
      { kind: "cash", key: "k1", pick: wings, qty: "3", description: "", total: "360" },
      { kind: "cash", key: "k2", pick: "expense", qty: "", description: " น้ำแข็ง 2 ถุง ", total: "120.00" },
    ];
    expect(checkReceipt(draft).body).toEqual({
      source: "cash_buy",
      poId: null,
      supplierId: "s4",
      lines: [
        { inventoryItemId: "w", description: null, qtyPurchaseUnits: "3", lineTotal: "360.00" },
        { inventoryItemId: null, description: "น้ำแข็ง 2 ถุง", qtyPurchaseUnits: null, lineTotal: "120.00" },
      ],
      paymentMethod: "cash",
      paid: true,
      dueDate: null,
      photoKey: null,
    });
    expect(draftTotal(draft)).toBe("480.00");
  });

  it("errors: not picked, expense without price or text, stock qty 0", () => {
    expect(checkReceipt(cashDraft("k1"))).toMatchObject({ count: 1, lines: { k1: { pick: "เลือกรายการ" } } });
    const expense = { kind: "cash" as const, key: "k1", pick: "expense" as const, qty: "", description: "", total: "" };
    expect(checkReceipt({ ...cashDraft("k1"), lines: [expense] })).toMatchObject({ count: 2, lines: { k1: { price: "ใส่ราคา", description: "กรุณากรอกรายละเอียด" } } });
    const zero = { kind: "cash" as const, key: "k1", pick: wings, qty: "0", description: "", total: "10" };
    expect(checkReceipt({ ...cashDraft("k1"), lines: [zero] }).lines.k1).toEqual({ qty: "มากกว่า 0" });
  });
});
