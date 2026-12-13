import type { ExpenseCategory, ExpenseRow } from "@bar/contracts";
import { expect, test } from "vitest";
import { pickable } from "../../_lib/categories";
import { initialValues, validate } from "./useExpenseForm";

const category = (id: string, isActive = true, isSystem = false): ExpenseCategory => ({ id, name: id, sortOrder: 1, isActive, isSystem });
const row: ExpenseRow = {
  source: "manual", sourceRef: "e1", categoryId: "c1", categoryName: "ค่าน้ำค่าไฟ", categoryDeleted: false,
  amount: "15600.00", incurredOn: "2026-11-08", label: "ค่าไฟ ต.ค.",
};

test("add starts today and empty; edit starts from the row", () => {
  expect(initialValues(null, "2026-12-10")).toEqual({ categoryId: null, amount: "", incurredOn: "2026-12-10", note: "" });
  expect(initialValues(row, "2026-12-10")).toEqual({ categoryId: "c1", amount: "15600.00", incurredOn: "2026-11-08", note: "ค่าไฟ ต.ค." });
});

test("amount 0 and no category are two errors and nothing to send (AC 3)", () => {
  const result = validate({ categoryId: null, amount: "0", incurredOn: "2026-12-10", note: "" });
  expect(result).toEqual({ errors: { amount: "ต้องมากกว่า 0", categoryId: "เลือกหมวด" }, body: null });
});

test("a valid form becomes the whole write body; an empty note is null", () => {
  expect(validate({ categoryId: "c1", amount: "2,800", incurredOn: "2026-11-30", note: " ค่าน้ำ พ.ย. " }).body).toEqual({
    categoryId: "c1", amount: "2800.00", incurredOn: "2026-11-30", note: "ค่าน้ำ พ.ย.",
  });
  expect(validate({ categoryId: "c1", amount: "1", incurredOn: "2026-11-30", note: "" }).body?.note).toBeNull();
});

test("the picker hides the system and inactive categories but keeps the edited row's own", () => {
  const list = [category("a"), category("sys", true, true), category("off", false)];
  expect(pickable(list, null).map((entry) => entry.id)).toEqual(["a"]);
  expect(pickable(list, "off").map((entry) => entry.id)).toEqual(["a", "off"]);
});
