import { ReservationSeatsWriteSchema, type Reservation, type ReservationSeatsWrite, type TableSummary } from "@bar/contracts";

// BRIEF-116 P-4: the dialog holds a Bangkok date and clock times; the API holds instants.
const OFFSET_MS = 7 * 3600_000;
const DAY_MS = 86_400_000;
const HALF_HOUR_MS = 30 * 60_000;
const DEFAULT_LENGTH_MS = 90 * 60_000;
// A booking with no release time counts as two hours for the busy-table hint.
const OPEN_ENDED_MS = 2 * 3600_000;

export interface BookingValues {
  guestName: string;
  guestPhone: string;
  headcount: string;
  /** YYYY-MM-DD in Bangkok. */
  date: string | null;
  /** HH:MM */
  start: string | null;
  /** HH:MM; null = no release. An earlier clock than the start is on the next day. */
  release: string | null;
  note: string;
  tableSeatIds: string[];
}

export type BookingField = "guestName" | "guestPhone" | "headcount" | "date" | "start" | "release" | "note" | "tableSeatIds";
export type BookingErrors = Partial<Record<BookingField, string>>;

const wall = (ms: number) => new Date(ms + OFFSET_MS).toISOString();

/** Today, the next full half hour, release 90 minutes later, two guests. */
export function newBookingValues(now: number): BookingValues {
  const start = (Math.floor(now / HALF_HOUR_MS) + 1) * HALF_HOUR_MS;
  return {
    guestName: "",
    guestPhone: "",
    headcount: "2",
    date: wall(start).slice(0, 10),
    start: wall(start).slice(11, 16),
    release: wall(start + DEFAULT_LENGTH_MS).slice(11, 16),
    note: "",
    tableSeatIds: [],
  };
}

export function editBookingValues(row: Reservation): BookingValues {
  const start = wall(Date.parse(row.startsAt));
  return {
    guestName: row.guestName,
    guestPhone: row.guestPhone ?? "",
    headcount: String(row.headcount),
    date: start.slice(0, 10),
    start: start.slice(11, 16),
    release: row.releaseAt === null ? null : wall(Date.parse(row.releaseAt)).slice(11, 16),
    note: row.note ?? "",
    tableSeatIds: row.seats.map((seat) => seat.id),
  };
}

const nextDay = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);

function releaseAt(date: string, start: string, release: string | null): string | null {
  if (release === null) return null;
  return `${release < start ? nextDay(date) : date}T${release}:00+07:00`;
}

const FIELD_OF: Record<string, BookingField> = {
  tableSeatIds: "tableSeatIds",
  startsAt: "start",
  releaseAt: "release",
  guestName: "guestName",
  guestPhone: "guestPhone",
  headcount: "headcount",
  note: "note",
};

/** The whole-form body, or the inline messages (the contract's own wording). */
export function toBody(values: BookingValues): { body: ReservationSeatsWrite } | { errors: BookingErrors } {
  const missing: BookingErrors = {};
  if (values.date === null) missing.date = "ใส่วันที่";
  if (values.start === null) missing.start = "ใส่เวลา";
  const when = values.date !== null && values.start !== null ? { date: values.date, start: values.start } : null;
  const parsed = ReservationSeatsWriteSchema.safeParse({
    tableSeatIds: values.tableSeatIds,
    startsAt: when ? `${when.date}T${when.start}:00+07:00` : undefined,
    releaseAt: when ? releaseAt(when.date, when.start, values.release) : null,
    guestName: values.guestName,
    guestPhone: values.guestPhone.trim() === "" ? null : values.guestPhone,
    headcount: values.headcount.trim() === "" ? 0 : Number(values.headcount),
    note: values.note.trim() === "" ? null : values.note,
  });
  const errors: BookingErrors = { ...missing };
  for (const issue of parsed.error?.issues ?? []) {
    const field = FIELD_OF[String(issue.path[0])];
    // With no date or start there is no instant to check, so only "ใส่…" shows for the time fields.
    const timeField = field === "start" || field === "release";
    if (field && !errors[field] && !(timeField && when === null)) errors[field] = issue.message;
  }
  if (Object.keys(errors).length > 0 || !parsed.success) return { errors };
  return { body: parsed.data };
}

function span(startsAt: number, releaseAtMs: number | null): [number, number] {
  return [startsAt, releaseAtMs ?? startsAt + OPEN_ENDED_MS];
}

/** P-4: a seat is busy when a guest sits there now or another booked row on it overlaps the form's time. */
export function busySeatIds(
  tables: readonly TableSummary[],
  rows: readonly Reservation[],
  values: BookingValues,
  editingId: string | null,
): Set<string> {
  const busy = new Set(tables.filter((seat) => seat.currentVisit !== null).map((seat) => seat.id));
  if (values.date === null || values.start === null) return busy;
  const startsAt = `${values.date}T${values.start}:00+07:00`;
  const release = releaseAt(values.date, values.start, values.release);
  const [from, to] = span(Date.parse(startsAt), release === null ? null : Date.parse(release));
  for (const row of rows) {
    if (row.status !== "booked" || row.id === editingId) continue;
    const [rowFrom, rowTo] = span(Date.parse(row.startsAt), row.releaseAt === null ? null : Date.parse(row.releaseAt));
    if (rowFrom < to && from < rowTo) for (const seat of row.seats) busy.add(seat.id);
  }
  return busy;
}
