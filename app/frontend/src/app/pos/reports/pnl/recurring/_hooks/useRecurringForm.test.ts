import { expect, test } from "vitest";
import { validateRecurring } from "./useRecurringForm";

test("name, category and a positive amount are required", () => {
  expect(validateRecurring({ name: " ", categoryId: null, amount: "0", firstMonth: "2026-12" })).toEqual({
    errors: { name: "กรอกชื่อรายการ", categoryId: "เลือกหมวด", amount: "ต้องมากกว่า 0" },
    body: null,
  });
});

test("a valid form becomes the create body", () => {
  expect(validateRecurring({ name: " ค่าบริการ POS ", categoryId: "c7", amount: "590", firstMonth: "2026-12" }).body).toEqual({
    name: "ค่าบริการ POS", categoryId: "c7", amount: "590.00", firstMonth: "2026-12",
  });
});
