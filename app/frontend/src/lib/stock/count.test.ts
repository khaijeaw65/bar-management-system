import { describe, expect, it } from "vitest";
import { checkCountRow, containerOf, entryFromBase, formatDifference, formatDifferenceValue, variancePct } from "./count";

const jameson = { name: "Jameson", unit: "ml" as const, containerName: "ขวด", containerSize: "700.000" };
const syrup = { name: "Syrup", unit: "ml" as const, containerName: null, containerSize: null };

describe("count sheet maths (BRIEF-108 P-6, P-7)", () => {
  it("a container needs both name and size; half of one is no container", () => {
    expect(containerOf(jameson)).toEqual({ name: "ขวด", size: "700.000" });
    expect(containerOf(syrup)).toBeNull();
    expect(containerOf({ ...jameson, containerSize: null })).toBeNull();
    expect(containerOf({ ...jameson, containerName: null })).toBeNull();
  });

  it("counted = containers × size + เศษ; one blank counts 0; both blank is null", () => {
    expect(checkCountRow({ containers: "1", rest: "200" }, jameson).counted).toBe("900");
    expect(checkCountRow({ containers: "", rest: "100" }, jameson).counted).toBe("100");
    expect(checkCountRow({ containers: "2", rest: "" }, jameson).counted).toBe("1400");
    expect(checkCountRow({ containers: "1.5", rest: "" }, jameson).counted).toBe("1050");
    expect(checkCountRow({ containers: "", rest: "" }, jameson)).toMatchObject({ counted: null, filled: false });
    expect(checkCountRow({ containers: "450", rest: "" }, syrup).counted).toBe("450");
  });

  it("refuses non-numbers, too many decimals and a remainder not below the size", () => {
    expect(checkCountRow({ containers: "abc", rest: "" }, jameson)).toMatchObject({
      counted: null,
      filled: true,
      containersError: "กรอกเป็นตัวเลข",
      firstError: "นับได้ Jameson ต้องเป็นตัวเลข",
    });
    expect(checkCountRow({ containers: "1.2345", rest: "" }, jameson).containersError).toBe("กรอกเป็นตัวเลข");
    expect(checkCountRow({ containers: "-1", rest: "" }, jameson).containersError).toBe("กรอกเป็นตัวเลข");
    expect(checkCountRow({ containers: "", rest: "800" }, jameson)).toMatchObject({
      restError: "น้อยกว่า 700 ml",
      firstError: "เศษ Jameson ต้องน้อยกว่า 700 ml",
    });
    expect(checkCountRow({ containers: "", rest: "700" }, jameson).restError).toBe("น้อยกว่า 700 ml");
  });

  it("turns a draft's base units back into the two inputs", () => {
    expect(entryFromBase("900.000", jameson)).toEqual({ containers: "1", rest: "200" });
    expect(entryFromBase("1400.000", jameson)).toEqual({ containers: "2", rest: "0" });
    expect(entryFromBase("450.000", syrup)).toEqual({ containers: "450", rest: "" });
    expect(entryFromBase(null, jameson)).toEqual({ containers: "", rest: "" });
  });
});

describe("variance maths (BRIEF-108 P-8)", () => {
  it("percent of the system quantity, half up, null when the system is ≤ 0", () => {
    expect(variancePct("-20.000", "1120.000")).toBe(-2);
    expect(variancePct("-120.000", "2520.000")).toBe(-5);
    expect(variancePct("120.000", "-20.000")).toBeNull();
    expect(variancePct("120.000", "0.000")).toBeNull();
  });

  it("writes ต่าง and มูลค่า", () => {
    expect(formatDifference("0.000", "450.000", "ml")).toBe("ตรง");
    expect(formatDifference("-20.000", "1120.000", "ml")).toBe("−20 ml · −2%");
    expect(formatDifference("120.000", "-20.000", "ml")).toBe("+120 ml");
    expect(formatDifference("100.000", "0.000", "ml")).toBe("+100 ml");
    expect(formatDifferenceValue("0.00")).toBe("—");
    expect(formatDifferenceValue("-30.00")).toBe("−฿30.00");
  });
});
