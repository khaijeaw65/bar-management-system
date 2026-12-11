import { describe, expect, it } from "vitest";
import { formatBaseQty, formatContainers, formatSignedBaht, formatSignedContainers, formatSignedNumber, formatSignedQty, groupDigits } from "./signed";

const bottle = { unit: "ml" as const, containerName: "ขวด", containerSize: "700.000" };
const loose = { unit: "piece" as const, containerName: null, containerSize: null };

describe("signed stock formatter (BRIEF-108 §8)", () => {
  it("groups thousands and keeps decimals", () => {
    expect(groupDigits("1234567.5")).toBe("1,234,567.5");
    expect(groupDigits("999")).toBe("999");
  });

  it("writes base quantities with U+2212, + and separators", () => {
    expect(formatBaseQty("3800.000", "ml")).toBe("3,800 ml");
    expect(formatSignedQty("-1200.000", "ml")).toBe("−1,200 ml");
    expect(formatSignedQty("120", "ml")).toBe("+120 ml");
    expect(formatSignedQty("0.000", "piece")).toBe("0 ชิ้น");
    expect(formatSignedNumber("-1200.500")).toBe("\u22121,200.5");
  });

  it("writes signed baht", () => {
    expect(formatSignedBaht("-133.71")).toBe("−฿133.71");
    expect(formatSignedBaht("120.00")).toBe("+฿120.00");
    expect(formatSignedBaht("1234.5")).toBe("+฿1,234.50");
    expect(formatSignedBaht("0.00")).toBe("฿0.00");
    expect(formatSignedBaht("-0.05")).toBe("−฿0.05");
  });

  it("shows stock in containers + เศษ, negative stock in base units", () => {
    expect(formatContainers("100.000", bottle)).toBe("0 ขวด + 100 ml");
    expect(formatContainers("0.000", bottle)).toBe("0 ขวด");
    expect(formatContainers("1120.000", bottle)).toBe("1 ขวด + 420 ml");
    expect(formatContainers("-20.000", bottle)).toBe("−20 ml");
    expect(formatContainers("40.000", loose)).toBe("40 ชิ้น");
  });

  it("shows movements without an empty container count", () => {
    expect(formatSignedContainers("-700.000", bottle)).toBe("−1 ขวด");
    expect(formatSignedContainers("-120.000", bottle)).toBe("−120 ml");
    expect(formatSignedContainers("750.000", bottle)).toBe("+1 ขวด + 50 ml");
    expect(formatSignedContainers("40.000", loose)).toBe("+40 ชิ้น");
  });
});
