import type { VenueProfile } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { draftOf, toBody, validate } from "./venue-draft";

const day = { open: "18:00", close: "02:00", closed: false };
const PROFILE: VenueProfile = {
  name: "Bar",
  tagline: null,
  aboutText: null,
  coverPhotoKey: "venue/cover/a.jpg",
  coverPhotoUrl: "https://bucket/venue/cover/a.jpg",
  address: null,
  mapUrl: null,
  phone: null,
  lineOaUrl: null,
  email: null,
  socials: null,
  hours: null,
  gettingHereNote: null,
  privacyNotice: null,
  photos: [],
  depositPerHead: null,
  bookingShowBeforeMin: 60,
  bookingHorizonMonths: 6,
};

describe("venue draft (BRIEF-112 P-3, P-7, P-10)", () => {
  it("starts every day off at 18:00–02:00 when the profile has no hours", () => {
    const hours = draftOf(PROFILE).hours;
    expect(Object.values(hours)).toHaveLength(7);
    expect(Object.values(hours).every((entry) => entry.closed && entry.open === "18:00" && entry.close === "02:00")).toBe(true);
  });

  it("round-trips nulls: an untouched form sends the profile back", () => {
    expect(toBody(draftOf(PROFILE))).toEqual({
      name: "Bar",
      tagline: null,
      aboutText: null,
      coverPhotoKey: "venue/cover/a.jpg",
      address: null,
      mapUrl: null,
      phone: null,
      lineOaUrl: null,
      email: null,
      socials: null,
      hours: draftOf(PROFILE).hours,
      gettingHereNote: null,
      privacyNotice: null,
      depositPerHead: null,
      bookingShowBeforeMin: 60,
      bookingHorizonMonths: 6,
    });
  });

  it("trims text, turns blanks into null and keeps only the socials that are filled", () => {
    const draft = { ...draftOf(PROFILE), tagline: "  hi  ", address: "   ", instagram: " https://instagram.com/bar ", facebook: "" };
    const body = toBody(draft);
    expect(body.tagline).toBe("hi");
    expect(body.address).toBeNull();
    expect(body.socials).toEqual({ instagram: "https://instagram.com/bar" });
  });

  it("counts failing top-level fields once — two bad hours rows are one", () => {
    const draft = draftOf({ ...PROFILE, hours: { sun: day, mon: day, tue: day, wed: day, thu: day, fri: day, sat: day } });
    const result = validate({
      ...draft,
      name: " ",
      hours: { ...draft.hours, mon: { ...day, open: "25:00" }, tue: { ...day, close: "x" } },
      facebook: "nope",
    });
    expect(result).toEqual({
      ok: false,
      count: 3,
      errors: { name: "กรุณากรอกชื่อร้าน", hours: "เวลาต้องเป็นรูปแบบ HH:MM", facebook: "ลิงก์ไม่ถูกต้อง" },
    });
  });

  it("refuses blank or non-numeric booking numbers instead of saving 0", () => {
    const result = validate({ ...draftOf(PROFILE), bookingShowBeforeMin: " ", bookingHorizonMonths: "abc" });
    expect(result).toEqual({
      ok: false,
      count: 2,
      errors: { bookingShowBeforeMin: "กรุณากรอกตัวเลข", bookingHorizonMonths: "กรุณากรอกตัวเลข" },
    });
  });

  it("returns the parsed body when valid", () => {
    const result = validate({ ...draftOf(PROFILE), depositPerHead: "100.00" });
    expect(result.ok && result.body.depositPerHead).toBe("100.00");
  });
});
