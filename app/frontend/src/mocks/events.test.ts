import { EventCategorySchema, EventReportSchema, EventSchema } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { categorySeed, eventSeed, reportSeed } from "./events";

describe("events mocks (BRIEF-111 §6)", () => {
  it("every fixture matches the contract", () => {
    for (const event of eventSeed()) expect(EventSchema.safeParse(event).success).toBe(true);
    for (const category of categorySeed()) expect(EventCategorySchema.safeParse(category).success).toBe(true);
  });

  it("every report fixture matches the contract (BRIEF-115 §6)", () => {
    expect(reportSeed()).toHaveLength(6);
    for (const report of reportSeed()) expect(EventReportSchema.safeParse(report).success).toBe(true);
  });
});
