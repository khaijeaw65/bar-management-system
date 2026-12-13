import { EventWriteSchema, WritableEventKindSchema, type Event, type EventWrite } from "@bar/contracts";
import { earlyBirdDayOf, earlyBirdUntilOf } from "./sale";
import { joinRange, splitRange } from "./when";

export type WritableKind = EventWrite["kind"];

/** The editor's fields. `poster` carries its preview url beside the key that is sent. */
export interface EventDraft {
  kind: WritableKind;
  categoryId: string | null;
  title: string;
  description: string;
  date: string | null;
  start: string | null;
  end: string | null;
  performer: string;
  fee: string;
  poster: { key: string; url: string | null } | null;
  /** The ขายตั๋ว section (BRIEF-145): sent only for a ticketed event. `earlyUntil` is the picked day, YYYY-MM-DD. */
  price: string;
  earlyPrice: string;
  earlyUntil: string | null;
  capacity: string;
  maxPerOrder: string;
  maxPerPhone: string;
}

export type DraftField =
  | "title"
  | "description"
  | "date"
  | "start"
  | "end"
  | "performer"
  | "fee"
  | "price"
  | "earlyPrice"
  | "earlyUntil"
  | "capacity"
  | "maxPerOrder"
  | "maxPerPhone";
export type DraftErrors = Partial<Record<DraftField, string>>;

export const emptyDraft = (): EventDraft => ({
  kind: "open",
  categoryId: null,
  title: "",
  description: "",
  date: null,
  start: null,
  end: null,
  performer: "",
  fee: "",
  poster: null,
  price: "",
  earlyPrice: "",
  earlyUntil: null,
  capacity: "",
  maxPerOrder: "6",
  maxPerPhone: "10",
});

const textOf = (value: string | null) => (value === null ? "" : value);

/** For an editable event, so never a `private` one. */
export function draftOf(event: Event): EventDraft {
  return {
    ...splitRange(event.startsAt, event.endsAt),
    kind: WritableEventKindSchema.parse(event.kind),
    categoryId: event.categoryId,
    title: event.title,
    description: textOf(event.description),
    performer: textOf(event.performer),
    fee: textOf(event.performerFee),
    poster: event.posterKey === null ? null : { key: event.posterKey, url: event.posterUrl },
    price: textOf(event.ticketPrice),
    earlyPrice: textOf(event.earlyBirdPrice),
    earlyUntil: earlyBirdDayOf(event.earlyBirdUntil),
    capacity: event.capacity === null ? "" : String(event.capacity),
    maxPerOrder: String(event.maxPerOrder),
    maxPerPhone: String(event.maxPerPhone),
  };
}

const orNull = (text: string) => (text.trim() === "" ? null : text.trim());
const moneyOf = (text: string) => orNull(text.replaceAll(",", ""));
const feeOf = (draft: EventDraft) => moneyOf(draft.fee);
// Not a whole number → 0, which every count schema refuses with its own message (P-2).
const countOf = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : 0);
const capacityOf = (text: string) => (text.trim() === "" ? null : countOf(text));

type LimitedField = "title" | "description" | "performer" | "performerFee" | "ticketPrice" | "earlyBirdPrice" | "capacity" | "maxPerOrder" | "maxPerPhone";

/** The contract's own message for one field (P-9: field limits; BRIEF-145 P-2: the sale fields). */
function limit(field: LimitedField, value: string | number | null): string | undefined {
  return EventWriteSchema.shape[field].safeParse(value).error?.issues[0]?.message;
}

const PAIR = "ใส่ราคา early bird และวันสิ้นสุดให้ครบ";

/** P-2: the ขายตั๋ว fields; the both-or-neither message sits under the empty one of the pair. */
function saleErrors(draft: EventDraft): Array<[DraftField, string | undefined]> {
  if (draft.kind !== "ticketed") return [];
  const earlyPrice = moneyOf(draft.earlyPrice);
  return [
    ["price", limit("ticketPrice", moneyOf(draft.price))],
    ["earlyPrice", earlyPrice === null && draft.earlyUntil !== null ? PAIR : limit("earlyBirdPrice", earlyPrice)],
    ["earlyUntil", earlyPrice !== null && draft.earlyUntil === null ? PAIR : undefined],
    ["capacity", limit("capacity", capacityOf(draft.capacity))],
    ["maxPerOrder", limit("maxPerOrder", countOf(draft.maxPerOrder))],
    ["maxPerPhone", limit("maxPerPhone", countOf(draft.maxPerPhone))],
  ];
}

/** P-7: the whole section for a ticketed event, nothing for an open one. Called once the draft has no errors. */
function saleBody(draft: EventDraft): Partial<EventWrite> {
  if (draft.kind !== "ticketed") return {};
  return {
    ticketPrice: moneyOf(draft.price),
    earlyBirdPrice: moneyOf(draft.earlyPrice),
    earlyBirdUntil: earlyBirdUntilOf(draft.earlyUntil),
    capacity: capacityOf(draft.capacity),
    maxPerOrder: countOf(draft.maxPerOrder),
    maxPerPhone: countOf(draft.maxPerPhone),
  };
}

/** In the order the fields sit in the form. */
function errorsOf(draft: EventDraft): DraftErrors {
  const found: Array<[DraftField, string | undefined]> = [
    ["title", draft.title.trim() === "" ? "ใส่ชื่ออีเวนต์" : limit("title", draft.title)],
    ["description", limit("description", orNull(draft.description))],
    ["date", draft.date === null ? "ใส่วันที่" : undefined],
    ["start", draft.start === null ? "ใส่เวลาเริ่ม" : undefined],
    ["end", draft.end === null ? "ใส่เวลาจบ" : draft.end === draft.start ? "เวลาจบต้องหลังเวลาเริ่ม" : undefined],
    ["performer", limit("performer", orNull(draft.performer))],
    ["fee", limit("performerFee", feeOf(draft))],
    ...saleErrors(draft),
  ];
  return Object.fromEntries(found.filter(([, message]) => message !== undefined));
}

export type DraftCheck = { body: EventWrite; errors: null } | { body: null; errors: DraftErrors };

/** P-4 / P-5: the whole form as the API takes it, or what is wrong with it. */
export function checkDraft(draft: EventDraft): DraftCheck {
  const errors = errorsOf(draft);
  const { date, start, end } = draft;
  if (Object.keys(errors).length > 0 || date === null || start === null || end === null) return { body: null, errors };
  const body = EventWriteSchema.parse({
    kind: draft.kind,
    categoryId: draft.categoryId,
    title: draft.title,
    posterKey: draft.poster === null ? null : draft.poster.key,
    description: orNull(draft.description),
    ...joinRange({ date, start, end }),
    performer: orNull(draft.performer),
    performerFee: feeOf(draft),
    ...saleBody(draft),
  });
  return { body, errors: null };
}
