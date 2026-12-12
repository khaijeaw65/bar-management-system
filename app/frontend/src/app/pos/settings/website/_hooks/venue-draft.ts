import { VenueProfileWriteSchema, type VenueHours, type VenueProfile, type VenueProfileWrite } from "@bar/contracts";

export type WeekdayKey = keyof VenueHours;

// Board order (CD-20 `days`): อา first.
export const WEEKDAYS: ReadonlyArray<{ key: WeekdayKey; label: string }> = [
  { key: "sun", label: "อา" },
  { key: "mon", label: "จ" },
  { key: "tue", label: "อ" },
  { key: "wed", label: "พ" },
  { key: "thu", label: "พฤ" },
  { key: "fri", label: "ศ" },
  { key: "sat", label: "ส" },
];

/** Everything บันทึก sends; text stays as typed until toBody. */
export interface VenueDraft {
  name: string;
  tagline: string;
  aboutText: string;
  address: string;
  mapUrl: string;
  phone: string;
  lineOaUrl: string;
  email: string;
  instagram: string;
  facebook: string;
  gettingHereNote: string;
  privacyNotice: string;
  hours: VenueHours;
  depositPerHead: string;
  bookingHorizonMonths: string;
  bookingShowBeforeMin: string;
  coverPhotoKey: string | null;
  /** A local blob after an upload, else the signed URL of the saved cover. */
  coverPreview: string | null;
}

export type DraftTextField = Exclude<keyof VenueDraft, "hours" | "coverPhotoKey" | "coverPreview">;

/** Inline error keys: the draft's own field names (instagram / facebook for socials, hours for all rows). */
export type DraftErrors = Partial<Record<DraftTextField | "hours", string>>;

// P-7: no hours yet → every day off with the board's usual times.
const OFF_DAY = { open: "18:00", close: "02:00", closed: true };
const ALL_OFF: VenueHours = { sun: OFF_DAY, mon: OFF_DAY, tue: OFF_DAY, wed: OFF_DAY, thu: OFF_DAY, fri: OFF_DAY, sat: OFF_DAY };

// P-3: a null field is an empty input and toBody turns it back into null — `""` here is that mapping, not a default.
export function draftOf(profile: VenueProfile): VenueDraft {
  return {
    name: profile.name,
    tagline: profile.tagline ?? "",
    aboutText: profile.aboutText ?? "",
    address: profile.address ?? "",
    mapUrl: profile.mapUrl ?? "",
    phone: profile.phone ?? "",
    lineOaUrl: profile.lineOaUrl ?? "",
    email: profile.email ?? "",
    instagram: profile.socials?.instagram ?? "",
    facebook: profile.socials?.facebook ?? "",
    gettingHereNote: profile.gettingHereNote ?? "",
    privacyNotice: profile.privacyNotice ?? "",
    hours: profile.hours ?? ALL_OFF,
    depositPerHead: profile.depositPerHead ?? "",
    bookingHorizonMonths: String(profile.bookingHorizonMonths),
    bookingShowBeforeMin: String(profile.bookingShowBeforeMin),
    coverPhotoKey: profile.coverPhotoKey,
    coverPreview: profile.coverPhotoUrl,
  };
}

const textOrNull = (value: string): string | null => (value.trim() === "" ? null : value.trim());
// A blank number is not 0: NaN fails the schema, so บันทึก asks for a value instead of saving one nobody typed.
const numberOf = (value: string): number => (value.trim() === "" ? Number.NaN : Number(value.trim()));
const NOT_A_NUMBER = "กรุณากรอกตัวเลข";

function socialsOf(draft: VenueDraft): VenueProfileWrite["socials"] {
  const instagram = textOrNull(draft.instagram);
  const facebook = textOrNull(draft.facebook);
  if (instagram === null && facebook === null) return null;
  return { ...(instagram === null ? {} : { instagram }), ...(facebook === null ? {} : { facebook }) };
}

/** P-3: the whole body, trimmed, empty → null (name stays a string so the schema names it). Not yet validated. */
export function toBody(draft: VenueDraft) {
  return {
    name: draft.name.trim(),
    tagline: textOrNull(draft.tagline),
    aboutText: textOrNull(draft.aboutText),
    coverPhotoKey: draft.coverPhotoKey,
    address: textOrNull(draft.address),
    mapUrl: textOrNull(draft.mapUrl),
    phone: textOrNull(draft.phone),
    lineOaUrl: textOrNull(draft.lineOaUrl),
    email: textOrNull(draft.email),
    socials: socialsOf(draft),
    hours: draft.hours,
    gettingHereNote: textOrNull(draft.gettingHereNote),
    privacyNotice: textOrNull(draft.privacyNotice),
    depositPerHead: textOrNull(draft.depositPerHead),
    bookingShowBeforeMin: numberOf(draft.bookingShowBeforeMin),
    bookingHorizonMonths: numberOf(draft.bookingHorizonMonths),
  };
}

const ERROR_KEY: Record<string, DraftTextField | "hours"> = {
  name: "name",
  tagline: "tagline",
  aboutText: "aboutText",
  address: "address",
  mapUrl: "mapUrl",
  phone: "phone",
  lineOaUrl: "lineOaUrl",
  email: "email",
  hours: "hours",
  gettingHereNote: "gettingHereNote",
  privacyNotice: "privacyNotice",
  depositPerHead: "depositPerHead",
  bookingShowBeforeMin: "bookingShowBeforeMin",
  bookingHorizonMonths: "bookingHorizonMonths",
};

export type ValidatedDraft = { ok: true; body: VenueProfileWrite } | { ok: false; errors: DraftErrors; count: number };

/** Same schema as the server (DR-021 B). P-10: the count is top-level fields, so all hours rows are one. */
export function validate(draft: VenueDraft): ValidatedDraft {
  const parsed = VenueProfileWriteSchema.safeParse(toBody(draft));
  if (parsed.success) return { ok: true, body: parsed.data };
  const errors: DraftErrors = {};
  const failing = new Set<string>();
  for (const issue of parsed.error.issues) {
    const [top, inner] = issue.path.map(String);
    if (top === undefined) continue;
    failing.add(top);
    const key = top === "socials" && (inner === "instagram" || inner === "facebook") ? inner : ERROR_KEY[top];
    if (key && !errors[key]) errors[key] = issue.code === "invalid_type" ? NOT_A_NUMBER : issue.message;
  }
  return { ok: false, errors, count: failing.size };
}
