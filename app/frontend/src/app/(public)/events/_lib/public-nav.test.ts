import { describe, expect, it } from "vitest";
import { publicNavItems } from "./public-nav";

const hrefs = (path: string) => publicNavItems(path).map((item) => item.href);
const current = (path: string) => publicNavItems(path).filter((item) => item.current).map((item) => item.label);

describe("publicNavItems", () => {
  it("the home links to its own sections", () => {
    expect(publicNavItems("/events").map((item) => item.label)).toEqual([
      "อีเวนต์",
      "เกี่ยวกับร้าน",
      "จองโต๊ะ",
      "เหมาร้าน",
      "ติดต่อ",
    ]);
    expect(hrefs("/events")).toEqual(["#events", "#about", "/events/book/table", "/events/book/whole-bar", "#contact"]);
  });

  it("a form page links back to the home's sections", () => {
    expect(hrefs("/events/book/table")).toEqual([
      "/events#events",
      "/events#about",
      "/events/book/table",
      "/events/book/whole-bar",
      "/events#contact",
    ]);
  });

  it("marks the page being shown, and nothing on a page without a link", () => {
    expect(current("/events")).toEqual(["อีเวนต์"]);
    expect(current("/events/book/table")).toEqual(["จองโต๊ะ"]);
    expect(current("/events/book/whole-bar")).toEqual(["เหมาร้าน"]);
    expect(current("/events/e1/tickets")).toEqual([]);
  });
});
