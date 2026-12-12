import { EventCategorySchema, EventSchema } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { categorySeed, eventSeed } from "./events";

describe("events mocks (BRIEF-111 §6)", () => {
  it("every fixture matches the contract", () => {
    for (const event of eventSeed()) expect(EventSchema.safeParse(event).success).toBe(true);
    for (const category of categorySeed()) expect(EventCategorySchema.safeParse(category).success).toBe(true);
  });
});
