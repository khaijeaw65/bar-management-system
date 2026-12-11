import type { CreateLossExplanation, CreateStockAdjustment, InventoryUnit, LossReason, StockListItem } from "@bar/contracts";
import { fromScaled, toScaled } from "@/lib/stock/decimal";
import { valueOf } from "@/lib/stock/loss";
import { formatStock, UNIT_WORDS } from "@/lib/stock/quantity";
import { formatTHB } from "@/lib/utils/format";
import { formatAmount } from "../../_lib/open-copy";

// BRIEF-106 P-7 (ใส่เหตุผล) and P-8 (ปรับยอด): what the drawer shows for a draft, and the body it would send.
export interface ReasonDraft {
  reason: LossReason;
  note: string;
}

export interface ExplainDraft extends ReasonDraft {
  qty: string;
}

export interface AdjustDraft extends ReasonDraft {
  direction: "in" | "out";
  containers: string;
  rest: string;
}

export interface FormCheck<Body> {
  errors: { qty: string | null; rest: string | null; note: string | null };
  effect: string;
  body: Body | null;
}

const ZERO = BigInt(0);
const MUST_BE_POSITIVE = "ต้องมากกว่า 0";

function noteError(draft: ReasonDraft): string | null {
  return draft.reason === "other" && draft.note.trim() === "" ? "กรุณาใส่หมายเหตุ" : null;
}

function withNote(draft: ReasonDraft): { reason: LossReason; note?: string } {
  const note = draft.note.trim();
  return note ? { reason: draft.reason, note } : { reason: draft.reason };
}

const countOf = (errors: FormCheck<unknown>["errors"]) => Object.values(errors).filter((error) => error !== null).length;
const invalidLine = (errors: FormCheck<unknown>["errors"]) => `ยังบันทึกไม่ได้ — แก้ ${countOf(errors)} จุด`;

export interface ExplainContext {
  unexplained: string;
  unit: InventoryUnit;
  container: string;
  averageCost: string | null | undefined;
}

export function checkExplain(draft: ExplainDraft, ctx: ExplainContext): FormCheck<CreateLossExplanation> {
  const qty = toScaled(draft.qty.trim(), 3);
  const limit = toScaled(ctx.unexplained, 3) ?? ZERO;
  const unit = UNIT_WORDS[ctx.unit];
  const qtyError =
    qty === null || qty <= ZERO
      ? MUST_BE_POSITIVE
      : qty > limit
        ? `ไม่เกิน ${formatAmount(ctx.unexplained)} ${unit} ที่หายใน${ctx.container}นี้`
        : null;
  const errors = { qty: qtyError, rest: null, note: noteError(draft) };
  if (qty === null || countOf(errors) > 0) return { errors, effect: invalidLine(errors), body: null };
  const amount = fromScaled(qty, 3);
  return {
    errors,
    effect:
      `หายไม่ทราบเหตุ ${formatAmount(ctx.unexplained)} → ${formatAmount(fromScaled(limit - qty, 3))} ${unit} · ` +
      `≈${formatTHB(valueOf(amount, ctx.averageCost))} ย้ายไป ตัดออกมีเหตุผล · คงเหลือไม่เปลี่ยน`,
    body: { qty: amount, ...withNote(draft) },
  };
}

export interface AdjustContext {
  unit: InventoryUnit;
  container: { name: string; size: string } | null;
  stock: StockListItem | undefined;
}

/** A quantity in the stock display ("1 ขวด", "350 ml") — a quantity, so never the category-C dash. */
export function quantityDisplay(qty: string, ctx: AdjustContext): string {
  return formatStock({ category: "A", unit: ctx.unit, containerName: ctx.container?.name ?? null, containerSize: ctx.container?.size ?? null, quantityOnHand: qty });
}

function adjustTotal(draft: AdjustDraft, ctx: AdjustContext) {
  const rest = toScaled(draft.rest.trim() || "0", 3);
  const size = ctx.container ? toScaled(ctx.container.size, 3) : null;
  const whole = ctx.container ? toScaled(draft.containers.trim() || "0", 3) : ZERO;
  if (rest === null || whole === null || rest < ZERO || whole < ZERO) return { total: null, restTooBig: false };
  const total = size === null ? rest : (whole * size) / BigInt(1000) + rest;
  return { total, restTooBig: size !== null && rest >= size };
}

export function checkAdjust(draft: AdjustDraft, ctx: AdjustContext, clientKey: string): FormCheck<CreateStockAdjustment> {
  const unit = UNIT_WORDS[ctx.unit];
  const { total, restTooBig } = adjustTotal(draft, ctx);
  const errors = {
    qty: total === null || total <= ZERO ? MUST_BE_POSITIVE : null,
    rest: restTooBig && ctx.container ? `เศษต้องน้อยกว่า ${formatAmount(ctx.container.size)} ${unit}` : null,
    note: noteError(draft),
  };
  if (total === null || countOf(errors) > 0) return { errors, effect: invalidLine(errors), body: null };
  const amount = fromScaled(total, 3);
  const sign = draft.direction === "out" ? "−" : "+";
  const money = `${sign}≈${formatTHB(valueOf(amount, ctx.stock?.averageCost))} · บันทึกเป็น ปรับยอด`;
  const onHand = ctx.stock ? toScaled(ctx.stock.quantityOnHand, 3) : null;
  const after = onHand === null ? null : fromScaled(draft.direction === "out" ? onHand - total : onHand + total, 3);
  return {
    errors,
    effect: ctx.stock && after !== null ? `คงเหลือ ${formatStock(ctx.stock)} → ${formatStock({ ...ctx.stock, quantityOnHand: after })} · ${money}` : money,
    body: { direction: draft.direction, qty: amount, ...withNote(draft), clientKey },
  };
}
