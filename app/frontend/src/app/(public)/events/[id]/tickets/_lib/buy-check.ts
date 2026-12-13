import { CreateTicketHoldSchema, type CreateTicketHold } from "@bar/contracts";
import { joinPhrases } from "../../../_lib/request-form";

// AC 3 / P-4: the checks before any request, from the API's own schema, so the two never disagree.

export interface BuyValues {
  name: string;
  phone: string;
  qty: number;
  consent: boolean;
}

export const EMPTY_BUY: BuyValues = { name: "", phone: "", qty: 1, consent: false };

export interface BuyErrors {
  name?: string;
  phone?: string;
  consent?: true;
  token?: true;
}

export type BuyCheck = { body: CreateTicketHold; errors: null } | { body: null; errors: BuyErrors };

export function checkBuy(values: BuyValues, token: string | null): BuyCheck {
  const parsed = CreateTicketHoldSchema.safeParse({
    buyerName: values.name,
    buyerPhone: values.phone,
    qty: values.qty,
    consent: values.consent,
    turnstileToken: token,
  });
  if (parsed.success) return { body: parsed.data, errors: null };
  const errors: BuyErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (field === "buyerName") errors.name = issue.message;
    if (field === "buyerPhone") errors.phone = issue.message;
    if (field === "consent") errors.consent = true;
    if (field === "turnstileToken") errors.token = true;
  }
  return { body: null, errors };
}

export function buySummary(errors: BuyErrors): { title: string; body: string } | null {
  const phrases = [
    errors.name === undefined ? null : "ใส่ชื่อ",
    errors.phone === undefined ? null : "แก้เบอร์โทร",
    errors.consent ? "ติ๊กยินยอม" : null,
    errors.token ? "ติ๊กยืนยันว่าไม่ใช่บอท" : null,
  ].filter((phrase): phrase is string => phrase !== null);
  if (phrases.length === 0) return null;
  return { title: `ยังซื้อไม่ได้ — แก้ ${phrases.length} จุด`, body: joinPhrases(phrases) };
}
