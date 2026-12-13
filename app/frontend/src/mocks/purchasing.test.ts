import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import {
  archiveSupplier,
  cancelPurchaseOrder,
  cancelReceipt,
  createPurchaseOrder,
  createReceipt,
  createReceiptImageUploadUrl,
  createReorderPos,
  createSupplier,
  findPurchaseOrder,
  getPurchaseOrders,
  getReceipts,
  getReorder,
  getSuppliers,
  markReceiptPaid,
  sendPurchaseOrder,
  setDefaultSupplier,
  unsendPurchaseOrder,
} from "@/lib/api/purchasing";
import { addDays, businessToday } from "@/lib/utils/business-date";
import { stockIds } from "./inventory";
import { purchasingIds, purchasingMockControls } from "./purchasing";

const today = () => businessToday(new Date(), "00:00");
const P = purchasingIds;

const receiptBody = (clientKey: string) => ({
  clientKey,
  source: "po" as const,
  poId: P.po11,
  supplierId: null,
  lines: [{ inventoryItemId: stockIds.jameson, description: null, qtyPurchaseUnits: "1", lineTotal: "9480.00" }],
  paymentMethod: "transfer" as const,
  paid: false,
  dueDate: addDays(today(), 30),
  photoKey: null,
});

// Every answer goes through the real client, so a mock that drifts from the contract fails its Zod parse here.
describe("purchasing mocks (BRIEF-107 P-14)", () => {
  it("lists the seed suppliers by name, POs newest first with counts, receipts with counts", async () => {
    expect((await getSuppliers()).map((entry) => entry.name)).toEqual([
      "เจริญผล ลิคเคอร์",
      "ช้างทอง ดิสทริบิวชั่น",
      "ตลาดสดหน้าซอย",
      "แม็คโคร สาขาลาดพร้าว",
    ]);
    const orders = await getPurchaseOrders();
    expect(orders.items.map((entry) => entry.poNo)).toEqual(["PO-0013", "PO-0012", "PO-0011", "PO-0010", "PO-0009"]);
    expect(orders.counts).toEqual({ all: 5, draft: 2, sent: 1, received: 0, closed_short: 1, cancelled: 1 });
    expect(orders.items.find((entry) => entry.poNo === "PO-0011")?.expectedTotal).toBe("26160.00");
    const list = await getReceipts();
    expect(list.counts).toEqual({ all: 4, unpaid: 2, overdue: 1 });
    expect(list.items.find((entry) => entry.id === P.rOverdue)?.dueDate).toBe(addDays(today(), -7));
  });

  it("pageSize pages with a cursor; findPurchaseOrder follows it", async () => {
    purchasingMockControls.control({ kind: "pageSize", screen: "orders", value: 2 });
    const first = await getPurchaseOrders();
    expect(first.items).toHaveLength(2);
    const second = await getPurchaseOrders({ cursor: first.nextCursor ?? undefined });
    expect(second.items.map((entry) => entry.poNo)).toEqual(["PO-0011", "PO-0010"]);
    expect((await findPurchaseOrder(P.po9))?.poNo).toBe("PO-0009");
    expect(await findPurchaseOrder("b0000000-0000-4000-8000-000000000099")).toBeNull();
  });

  it("listMode empty and error", async () => {
    purchasingMockControls.control({ kind: "listMode", screen: "receipts", mode: "empty" });
    expect((await getReceipts()).items).toEqual([]);
    purchasingMockControls.control({ kind: "listMode", screen: "suppliers", mode: "error" });
    await expect(getSuppliers()).rejects.toMatchObject({ status: 500 } satisfies Partial<ApiError>);
  });

  it("refuse supplier once, then a real duplicate is refused too; archive hides the row", async () => {
    purchasingMockControls.control({ kind: "refuse", op: "supplier", code: "SUPPLIER_NAME_TAKEN" });
    const body = { name: "ร้านใหม่", contactName: null, phone: null, lineId: null, creditDays: 0, note: null };
    await expect(createSupplier(body)).rejects.toMatchObject({ code: "SUPPLIER_NAME_TAKEN" } satisfies Partial<ApiError>);
    await createSupplier(body);
    await expect(createSupplier(body)).rejects.toMatchObject({ code: "SUPPLIER_NAME_TAKEN" } satisfies Partial<ApiError>);
    await archiveSupplier(P.market);
    expect((await getSuppliers()).map((entry) => entry.name)).not.toContain("ตลาดสดหน้าซอย");
  });

  it("create, send, unsend and cancel a PO; send refused once with PO_NOT_OPEN", async () => {
    const created = await createPurchaseOrder({
      supplierId: P.charoenphol,
      note: null,
      lines: [{ inventoryItemId: stockIds.gin, qtyPurchaseUnits: "2", expectedUnitCost: "700.00" }],
    });
    expect(created).toMatchObject({ poNo: "PO-0014", status: "draft", expectedTotal: "1400.00" });
    const sent = await sendPurchaseOrder(P.po12);
    expect(sent.order.status).toBe("sent");
    expect(sent.message.startsWith("สวัสดีครับ คุณเอ็ม")).toBe(true);
    expect((await unsendPurchaseOrder(P.po12)).status).toBe("draft");
    purchasingMockControls.control({ kind: "refuse", op: "send", code: "PO_NOT_OPEN" });
    await expect(sendPurchaseOrder(P.po12)).rejects.toMatchObject({ code: "PO_NOT_OPEN" } satisfies Partial<ApiError>);
    expect((await cancelPurchaseOrder(P.po12)).status).toBe("cancelled");
    await expect(cancelPurchaseOrder(P.po10)).rejects.toMatchObject({ code: "PO_NOT_OPEN" } satisfies Partial<ApiError>);
  });

  it("a receipt closes its PO short, replays by clientKey, fails once on network, and logs each write", async () => {
    purchasingMockControls.control({ kind: "failOnce", op: "receipt", value: "network" });
    const key = "c0000000-0000-4000-8000-000000000001";
    await expect(createReceipt(receiptBody(key))).rejects.toMatchObject({ status: 0 } satisfies Partial<ApiError>);
    const first = await createReceipt(receiptBody(key));
    const again = await createReceipt(receiptBody(key));
    expect(again.id).toBe(first.id);
    expect(first).toMatchObject({ total: "9480.00", po: { poNo: "PO-0011" }, supplierName: "เจริญผล ลิคเคอร์" });
    expect((await findPurchaseOrder(P.po11))?.status).toBe("closed_short");
    const posts = purchasingMockControls.writes().filter((entry) => entry.url.endsWith("/api/purchasing/receipts"));
    expect(posts).toHaveLength(3);
    await expect(createReceipt(receiptBody("c0000000-0000-4000-8000-000000000002"))).rejects.toMatchObject({
      code: "PO_NOT_OPEN",
    } satisfies Partial<ApiError>);
  });

  it("refuse receipt once with PO_NOT_OPEN; writeDelay holds the answer", async () => {
    purchasingMockControls.control({ kind: "refuse", op: "receipt", code: "PO_NOT_OPEN" });
    await expect(createReceipt(receiptBody("c0000000-0000-4000-8000-000000000003"))).rejects.toMatchObject({
      code: "PO_NOT_OPEN",
    } satisfies Partial<ApiError>);
    purchasingMockControls.control({ kind: "writeDelay", ms: 50 });
    const started = Date.now();
    await createReceipt(receiptBody("c0000000-0000-4000-8000-000000000003"));
    expect(Date.now() - started).toBeGreaterThanOrEqual(45);
  });

  it("mark paid with and without paidAt; markPaid fails once on network", async () => {
    purchasingMockControls.control({ kind: "failOnce", op: "markPaid", value: "network" });
    await expect(markReceiptPaid(P.rUnpaid, {})).rejects.toMatchObject({ status: 0 } satisfies Partial<ApiError>);
    expect(await markReceiptPaid(P.rUnpaid, {})).toMatchObject({ paid: true });
    const paidAt = `${addDays(today(), -1)}T12:00:00+07:00`;
    expect((await markReceiptPaid(P.rOverdue, { paidAt })).paidAt).toBe(paidAt);
    expect((await getReceipts({ paid: "false" })).items).toHaveLength(0);
  });

  it("cancel a receipt reopens its PO; refuse cancelReceipt gives the API's blocked message", async () => {
    purchasingMockControls.control({ kind: "refuse", op: "cancelReceipt", code: "RECEIPT_CANCEL_BLOCKED" });
    await expect(cancelReceipt(P.rUnpaid)).rejects.toMatchObject({
      code: "RECEIPT_CANCEL_BLOCKED",
      message: "มีใบรับที่ใหม่กว่าใช้รายการนี้แล้ว — ใช้การปรับสต็อกแทน",
    } satisfies Partial<ApiError>);
    expect((await cancelReceipt(P.rUnpaid)).cancelledAt).not.toBeNull();
    expect((await findPurchaseOrder(P.po10))?.status).toBe("sent");
    expect((await getReceipts({ paid: "false" })).items.map((entry) => entry.id)).toEqual([P.rOverdue]);
  });

  it("presigns a receipt photo; photoFail answers 500", async () => {
    expect((await createReceiptImageUploadUrl("image/jpeg")).key).toMatch(/^tmp\/.+\.jpg$/);
    purchasingMockControls.control({ kind: "photoFail" });
    await expect(createReceiptImageUploadUrl("image/jpeg")).rejects.toMatchObject({ status: 500 } satisfies Partial<ApiError>);
  });

  it("lists reorder rows, sets default supplier, creates grouped POs idempotently, and supports reorder controls (BRIEF-113 P-11)", async () => {
    const initial = await getReorder();
    expect(initial.items.map((item) => item.name)).toEqual(["Gin", "Jameson", "Syrup"]);

    purchasingMockControls.control({ kind: "listMode", screen: "reorder", mode: "empty" });
    expect((await getReorder()).items).toEqual([]);
    purchasingMockControls.control({ kind: "listMode", screen: "reorder", mode: "error" });
    await expect(getReorder()).rejects.toMatchObject({ status: 500 } satisfies Partial<ApiError>);
    purchasingMockControls.control({ kind: "listMode", screen: "reorder", mode: null });

    purchasingMockControls.control({ kind: "failOnce", op: "setSupplier", value: "network" });
    await expect(setDefaultSupplier(stockIds.gin, { supplierId: P.charoenphol })).rejects.toMatchObject({
      status: 0,
    } satisfies Partial<ApiError>);
    expect(await setDefaultSupplier(stockIds.gin, { supplierId: P.charoenphol })).toEqual({
      inventoryItemId: stockIds.gin,
      defaultSupplierId: P.charoenphol,
    });
    expect((await getReorder()).items.find((item) => item.inventoryItemId === stockIds.gin)?.defaultSupplierId).toBe(
      P.charoenphol,
    );

    purchasingMockControls.control({ kind: "failOnce", op: "reorder", value: "network" });
    const key = "d0000000-0000-4000-8000-000000000001";
    const payload = {
      lines: [
        { inventoryItemId: stockIds.jameson, qtyPurchaseUnits: "2", expectedUnitCost: "12600.00" },
        { inventoryItemId: stockIds.syrup, qtyPurchaseUnits: "1", expectedUnitCost: "0.10" },
      ],
    };
    await expect(createReorderPos(payload, key)).rejects.toMatchObject({ status: 0 } satisfies Partial<ApiError>);
    const created = await createReorderPos(payload, key);
    expect(created.orders).toHaveLength(2);
    expect(created.orders.map((po) => po.supplierName)).toEqual(["เจริญผล ลิคเคอร์", "ช้างทอง ดิสทริบิวชั่น"]);
    expect((await getReorder()).items.map((item) => item.name)).toEqual(["Gin"]);
  });
});
