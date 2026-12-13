import type { ReservationRequestWrite } from "@bar/contracts";
import { addDays, dayLabel } from "./bangkok";

// P-5: the request forms' values, client checks (before any request) and the request body.

export type RequestScope = "seats" | "whole_bar";

export interface RequestValues {
  name: string;
  phone: string;
  headcount: string;
  /** YYYY-MM-DD (Bangkok); the table form's วัน or the whole-bar calendar pick. */
  date: string | null;
  /** HH:MM */
  start: string | null;
  /** HH:MM, whole bar only; at or before the start = the next day. */
  end: string | null;
  note: string;
  consent: boolean;
}

export type RequestField = "name" | "phone" | "headcount" | "date" | "start" | "end" | "note" | "consent" | "token";
export type RequestErrors = Partial<Record<RequestField, string>>;

const FIELD_ORDER: RequestField[] = ["name", "phone", "headcount", "date", "start", "end", "note", "consent", "token"];
// The summary names a field by a short phrase; only consent reads differently from its inline text.
const SUMMARY_PHRASE: Partial<Record<RequestField, string>> = { consent: "ติ๊กยินยอม" };

export function newRequestValues(scope: RequestScope, today: string): RequestValues {
  return {
    name: "",
    phone: "",
    headcount: scope === "seats" ? "2" : "20",
    date: scope === "seats" ? today : null,
    start: scope === "seats" ? "20:00" : "19:00",
    end: scope === "seats" ? null : "02:00",
    note: "",
    consent: false,
  };
}

const phoneDigits = (phone: string) => phone.replace(/[\s-]/g, "");

export interface CheckContext {
  scope: RequestScope;
  today: string;
  /** Last bookable day: the last day of the horizon month (P-8, server whole months). */
  lastDay: string;
  hasToken: boolean;
}

export function checkRequest(values: RequestValues, context: CheckContext): RequestErrors {
  const errors: RequestErrors = {};
  const name = values.name.trim();
  if (name.length === 0) errors.name = "ใส่ชื่อ";
  else if (name.length > 100) errors.name = "ชื่อยาวเกิน 100 ตัวอักษร";
  if (!/^0\d{9}$/.test(phoneDigits(values.phone))) errors.phone = "เบอร์โทร 10 หลัก";
  const headcount = Number(values.headcount);
  if (!Number.isInteger(headcount) || headcount < 1 || headcount > 500) errors.headcount = "ใส่จำนวนคน";
  const dateError = checkDate(values.date, context);
  if (dateError) errors.date = dateError;
  if (values.start === null) errors.start = "ใส่เวลา";
  if (context.scope === "whole_bar" && values.end === null) errors.end = "ใส่เวลาเลิก";
  if (values.note.trim().length > 1000) errors.note = "ยาวเกิน 1000 ตัวอักษร";
  if (!values.consent) errors.consent = "ติ๊กยินยอมก่อนส่ง";
  if (!context.hasToken) errors.token = "ติ๊กยืนยันว่าไม่ใช่บอท";
  return errors;
}

function checkDate(date: string | null, context: CheckContext): string | undefined {
  if (date === null || date < context.today) return "เลือกวัน";
  if (date > context.lastDay) return "เกินช่วงที่เปิดรับจอง";
  return undefined;
}

export interface CheckSummary {
  title: string;
  body: string;
}

/** "ยังส่งไม่ได้ — แก้ 3 จุด" + "ใส่ชื่อ เบอร์โทร 10 หลัก และติ๊กยินยอม"; null when nothing is wrong. */
export function checkSummary(errors: RequestErrors): CheckSummary | null {
  const phrases = FIELD_ORDER.flatMap((field) => {
    const inline = errors[field];
    return inline === undefined ? [] : [SUMMARY_PHRASE[field] ?? inline];
  });
  if (phrases.length === 0) return null;
  return { title: `ยังส่งไม่ได้ — แก้ ${phrases.length} จุด`, body: joinPhrases(phrases) };
}

/** Thai list: "a", "a และb", "a b และc" — "และ" joins the last phrase (board `ERRS.invalid`). */
export function joinPhrases(phrases: readonly string[]): string {
  if (phrases.length < 2) return phrases.join("");
  return `${phrases.slice(0, -1).join(" ")} และ${phrases.slice(-1).join("")}`;
}

const instant = (date: string, clock: string) => `${date}T${clock}:00+07:00`;

/** Call only after `checkRequest` passed: every value it needs is then present. */
export function toRequestBody(values: RequestValues, scope: RequestScope, token: string): ReservationRequestWrite {
  const date = required(values.date, "date");
  const start = required(values.start, "start");
  const note = values.note.trim();
  const body: ReservationRequestWrite = {
    scope,
    startsAt: instant(date, start),
    guestName: values.name.trim(),
    guestPhone: phoneDigits(values.phone),
    headcount: Number(values.headcount),
    note: note.length === 0 ? null : note,
    consent: true,
    turnstileToken: token,
  };
  if (scope === "seats") return body;
  const end = required(values.end, "end");
  return { ...body, endsAt: instant(end <= start ? addDays(date, 1) : date, end) };
}

function required<T>(value: T | null, field: RequestField): T {
  if (value === null) throw new Error(`toRequestBody before checkRequest: ${field} is empty`);
  return value;
}

/** "ส. 12 ธ.ค. · 20:30 · 6 คน · คุณบี" — from the sent body, never the phone (P-11). */
export function sentSummary(body: ReservationRequestWrite): string {
  const date = body.startsAt.slice(0, 10);
  const start = body.startsAt.slice(11, 16);
  const time = body.endsAt === undefined ? start : `${start}–${body.endsAt.slice(11, 16)}`;
  return `${dayLabel(date)} · ${time} · ${body.headcount} คน · ${body.guestName}`;
}
