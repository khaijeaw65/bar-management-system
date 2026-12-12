import { CreateSupplierSchema, type CreateSupplier, type Supplier } from "@bar/contracts";

// P-3: the drawer's fields as typed; empty optional inputs are sent as null, credit days as a whole number.
export interface SupplierDraft {
  name: string;
  contactName: string;
  phone: string;
  lineId: string;
  creditDays: string;
  note: string;
}

export type SupplierField = keyof SupplierDraft;

const FIELDS: readonly SupplierField[] = ["name", "contactName", "phone", "lineId", "creditDays", "note"];

export function draftOf(supplier: Supplier | null, creditDays: number): SupplierDraft {
  return {
    name: supplier?.name ?? "",
    contactName: supplier?.contactName ?? "",
    phone: supplier?.phone ?? "",
    lineId: supplier?.lineId ?? "",
    creditDays: String(supplier?.creditDays ?? creditDays),
    note: supplier?.note ?? "",
  };
}

const optional = (value: string) => (value.trim() === "" ? null : value.trim());

/** The request body, or the contract's message per field (no request is sent with any of them). */
export function checkSupplier(draft: SupplierDraft): { body: CreateSupplier | null; errors: Partial<Record<SupplierField, string>> } {
  const parsed = CreateSupplierSchema.safeParse({
    name: draft.name.trim(),
    contactName: optional(draft.contactName),
    phone: optional(draft.phone),
    lineId: optional(draft.lineId),
    creditDays: /^\d+$/.test(draft.creditDays.trim()) ? Number(draft.creditDays.trim()) : Number.NaN,
    note: optional(draft.note),
  });
  if (parsed.success) return { body: parsed.data, errors: {} };
  const errors: Partial<Record<SupplierField, string>> = {};
  for (const issue of parsed.error.issues) {
    const field = FIELDS.find((key) => key === issue.path[0]);
    if (field) errors[field] ??= issue.message;
  }
  return { body: null, errors };
}
