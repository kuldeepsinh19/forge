import { describe, expect, it } from "vitest";
import type { ValidationResult } from "../src/core/types.js";
import { allPassed, formatValidation } from "../src/validate/runner.js";

/**
 * Validation is the one place where "did it pass" must come from an exit code and never
 * from a model, so these tests pin down how results are run, judged and reported.
 */

function result(kind: ValidationResult["kind"], exitCode: number): ValidationResult {
  return {
    kind,
    command: `run ${kind}`,
    exitCode,
    passed: exitCode === 0,
    outputExcerpt: "",
    durationMs: 1,
  };
}

describe("allPassed and formatValidation", () => {
  it("treats an empty run as passed and says nothing was discovered", () => {
    expect(allPassed([])).toBe(true);
    expect(formatValidation([])).toBe("no validation commands discovered");
  });

  it("fails when any command fails and reports its exit code", () => {
    const results = [result("typecheck", 0), result("test", 3)];
    expect(allPassed(results)).toBe(false);
    expect(formatValidation(results)).toBe("typecheck: pass  test: FAIL(3)");
  });
});
