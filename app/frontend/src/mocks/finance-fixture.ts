import type { ExpenseSource } from "@bar/contracts";

// BRIEF-134 P-3: พ.ย. 2569 = 30 rows / ฿242,700.00 — the 8 drawn rows (CD-22 Screen.dc.html:207) + 1 recurring
// (อินเทอร์เน็ต) + 7 manual (อื่นๆ) + 11 receipt + 3 event. Chips: บันทึกเอง 9 · ประจำ 3 · ใบรับของ 12 · อีเวนต์ 4 ·
// ค่าแรง 2. ค่าซ่อม also holds 11 older rows (board E12, :221) so its delete confirm lists 12.

const uuid = (prefix: string, n: number) => `${prefix}-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;

export const financeIds = {
  cat: (n: number) => uuid("f1000000", n),
  tpl: (n: number) => uuid("f2000000", n),
  exp: (n: number) => uuid("f3000000", n),
};

export interface StoredCategory {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
  isSystem: boolean;
  deleted: boolean;
}

export interface StoredExpense {
  id: string;
  source: Exclude<ExpenseSource, "recurring">;
  categoryId: string;
  amount: string;
  incurredOn: string;
  label: string | null;
  deleted: boolean;
}

export interface StoredTemplate {
  id: string;
  categoryId: string;
  name: string;
  amount: string;
  activeFrom: string;
  activeUntil: string | null;
}

const CATEGORY_NAMES = ["ค่าเช่า", "ค่าแรง", "ค่าน้ำค่าไฟ", "ค่านักดนตรี", "ค่าซ่อม", "วัตถุดิบไม่นับสต็อก", "อื่นๆ", "ค่าโฆษณา"];

export const categorySeed = (): StoredCategory[] =>
  CATEGORY_NAMES.map((name, index) => ({
    id: financeIds.cat(index + 1),
    name,
    sortOrder: index + 1,
    isActive: name !== "ค่าโฆษณา",
    isSystem: name === "วัตถุดิบไม่นับสต็อก",
    deleted: false,
  }));

const C = { rent: 1, payroll: 2, utilities: 3, music: 4, repair: 5, rawNoStock: 6, other: 7 } as const;

type Row = [string, StoredExpense["source"], number, number, string];

const ROWS: Row[] = [
  // The board's drawn rows (the two 1 พ.ย. recurring ones come from the templates).
  ["2026-11-08", "manual", C.utilities, 15600, "ค่าไฟ ต.ค."],
  ["2026-11-12", "receipt", C.rawNoStock, 240, "น้ำแข็ง 10 ถุง"],
  ["2026-11-14", "event", C.music, 3000, "DJ คืนศุกร์"],
  ["2026-11-15", "payroll", C.payroll, 76000, "ค่าแรง รอบ 1–15 พ.ย."],
  ["2026-11-20", "manual", C.repair, 3500, "ซ่อมเครื่องทำน้ำแข็ง"],
  ["2026-11-30", "payroll", C.payroll, 76000, "ค่าแรง รอบ 16–30 พ.ย."],
  // 7 manual อื่นๆ.
  ["2026-11-03", "manual", C.other, 1200, "ค่าแก๊ส"],
  ["2026-11-06", "manual", C.other, 450, "ค่าขนส่ง"],
  ["2026-11-10", "manual", C.other, 980, "อุปกรณ์ทำความสะอาด"],
  ["2026-11-17", "manual", C.other, 600, "ค่าซักผ้า"],
  ["2026-11-22", "manual", C.other, 300, "ค่าที่จอดรถ"],
  ["2026-11-25", "manual", C.other, 150, "ค่าธรรมเนียมธนาคาร"],
  ["2026-11-27", "manual", C.other, 520, "ดอกไม้ตกแต่งร้าน"],
  // 11 receipt lines (ไม่นับสต็อก).
  ["2026-11-02", "receipt", C.rawNoStock, 1850, "มะนาว / ผักสด"],
  ["2026-11-04", "receipt", C.rawNoStock, 2100, "น้ำแข็ง 20 ถุง"],
  ["2026-11-05", "receipt", C.rawNoStock, 1620, "ใบมิ้นต์ / สมุนไพร"],
  ["2026-11-09", "receipt", C.rawNoStock, 2400, "ผลไม้สด"],
  ["2026-11-11", "receipt", C.rawNoStock, 1980, "น้ำแข็ง 15 ถุง"],
  ["2026-11-13", "receipt", C.rawNoStock, 2250, "ผลไม้ตกแต่งแก้ว"],
  ["2026-11-16", "receipt", C.rawNoStock, 1760, "มะนาว 5 กก."],
  ["2026-11-18", "receipt", C.rawNoStock, 2040, "น้ำแข็ง 18 ถุง"],
  ["2026-11-21", "receipt", C.rawNoStock, 1890, "ผักสด / ขิง"],
  ["2026-11-24", "receipt", C.rawNoStock, 1580, "น้ำแข็ง 12 ถุง"],
  ["2026-11-26", "receipt", C.rawNoStock, 1800, "ผลไม้สด / มะนาว"],
  // 3 event fees.
  ["2026-11-07", "event", C.music, 4500, "วงดนตรีสด คืนเสาร์"],
  ["2026-11-19", "event", C.music, 6000, "Acoustic Thursday"],
  ["2026-11-28", "event", C.music, 3500, "Jazz Night"],
  // ค่าซ่อม before พ.ย. (board E12).
  ["2026-10-02", "manual", C.repair, 1800, "เปลี่ยนก๊อกเบียร์"],
  ["2026-08-14", "manual", C.repair, 950, "ซ่อมไฟหน้าร้าน"],
  ["2026-07-03", "manual", C.repair, 1200, "ล้างท่อน้ำทิ้งใต้เคาน์เตอร์"],
  ["2026-06-18", "manual", C.repair, 640, "เปลี่ยนหลอดไฟเคาน์เตอร์"],
  ["2026-05-09", "manual", C.repair, 850, "ซ่อมประตูห้องน้ำ"],
  ["2026-04-22", "manual", C.repair, 4200, "ซ่อมตู้แช่เครื่องดื่ม"],
  ["2026-03-11", "manual", C.repair, 2400, "ซ่อมเก้าอี้บาร์"],
  ["2026-02-26", "manual", C.repair, 780, "เปลี่ยนสายน้ำเครื่องกดเบียร์"],
  ["2026-02-19", "manual", C.repair, 3100, "ซ่อมลำโพงเวที"],
  ["2026-02-08", "manual", C.repair, 520, "ซ่อมปลั๊กไฟหลังบาร์"],
  ["2026-02-02", "manual", C.repair, 1900, "ซ่อมเครื่องปั่น"],
];

export const expenseSeed = (): StoredExpense[] =>
  ROWS.map(([incurredOn, source, category, amount, label], index) => ({
    id: financeIds.exp(index + 1),
    source,
    categoryId: financeIds.cat(category),
    amount: amount.toFixed(2),
    incurredOn,
    label,
    deleted: false,
  }));

export const templateSeed = (): StoredTemplate[] => [
  { id: financeIds.tpl(1), categoryId: financeIds.cat(C.rent), name: "ค่าเช่า", amount: "25000.00", activeFrom: "2026-01-01", activeUntil: null },
  { id: financeIds.tpl(2), categoryId: financeIds.cat(C.other), name: "ค่าจ้างทำความสะอาด", amount: "3000.00", activeFrom: "2026-03-01", activeUntil: null },
  { id: financeIds.tpl(3), categoryId: financeIds.cat(C.other), name: "อินเทอร์เน็ต", amount: "890.00", activeFrom: "2026-01-01", activeUntil: null },
  { id: financeIds.tpl(4), categoryId: financeIds.cat(C.repair), name: "ดูแลเครื่องทำน้ำแข็ง", amount: "600.00", activeFrom: "2027-01-01", activeUntil: null },
  { id: financeIds.tpl(5), categoryId: financeIds.cat(C.other), name: "ค่าลิขสิทธิ์เพลง", amount: "1200.00", activeFrom: "2026-01-01", activeUntil: "2026-06-30" },
];
