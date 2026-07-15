import { describe, expect, it } from "vitest";
import { canUseBillableAI, getRuntimeConfig } from "./config";
import { OpenAIProvider } from "./providers/ai";
import { CapacityError } from "./providers/errors";

describe("cost safety", () => {
  it("defaults the monthly billable AI budget to zero", () => {
    const config = getRuntimeConfig({} as NodeJS.ProcessEnv);
    expect(config.MONTHLY_AI_BUDGET_CENTS).toBe(0);
    expect(canUseBillableAI(config)).toBe(false);
  });

  it("refuses to construct a billable provider at zero budget", () => {
    const config = getRuntimeConfig({ AI_PROVIDER:"openai", OPENAI_API_KEY:"test" } as unknown as NodeJS.ProcessEnv);
    expect(() => new OpenAIProvider(config)).toThrow(CapacityError);
    expect(() => new OpenAIProvider(config)).toThrow("monthly AI budget is $0");
  });
});
