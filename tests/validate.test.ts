import { describe, expect, it } from "vitest";
import type { DiscoveredCommands, ValidationResult } from "../src/core/types.js";
import { allPassed, formatValidation, runValidation } from "../src/validate/runner.js";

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

const NONE: DiscoveredCommands = { test: null, lint: null, typecheck: null, build: null };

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

describe("runValidation ordering", () => {
  it("runs discovered commands cheapest-first and takes the verdict from the exit code", () => {
    const commands: DiscoveredCommands = {
      ...NONE,
      test: 'node -e "process.exit(3)"',
      typecheck: 'node -e "process.exit(0)"',
    };
    const results = runValidation({ root: process.cwd(), commands });
    expect(results.map((r) => [r.kind, r.exitCode, r.passed])).toEqual([
      ["typecheck", 0, true],
      ["test", 3, false],
    ]);
  });
});

describe("runValidation discovery", () => {
  it("skips undiscovered commands and announces each one it starts", () => {
    const started: string[] = [];
    const commands: DiscoveredCommands = { ...NONE, lint: 'node -e "process.exit(0)"' };
    const results = runValidation({
      root: process.cwd(),
      commands,
      onStart: (kind) => started.push(kind),
    });
    expect(results).toHaveLength(1);
    expect(started).toEqual(["lint"]);
  });
});
