import { EventWriteSchema, WritableEventKindSchema, type Event, type EventWrite } from "@bar/contracts";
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
}

export type DraftField = "title" | "description" | "date" | "start" | "end" | "performer" | "fee";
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
});

/** For an editable event, so never a `private` one. */
export function draftOf(event: Event): EventDraft {
  return {
    ...splitRange(event.startsAt, event.endsAt),
    kind: WritableEventKindSchema.parse(event.kind),
    categoryId: event.categoryId,
    title: event.title,
    description: event.description === null ? "" : event.description,
    performer: event.performer === null ? "" : event.performer,
    fee: event.performerFee === null ? "" : event.performerFee,
    poster: event.posterKey === null ? null : { key: event.posterKey, url: event.posterUrl },
  };
}

const orNull = (text: string) => (text.trim() === "" ? null : text.trim());
const feeOf = (draft: EventDraft) => orNull(draft.fee.replaceAll(",", ""));

/** The contract's own message for one field (P-9: field limits). */
function limit(field: "title" | "description" | "performer" | "performerFee", value: string | null): string | undefined {
  return EventWriteSchema.shape[field].safeParse(value).error?.issues[0]?.message;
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
  });
  return { body, errors: null };
}
