import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Stage } from "../src/core/types.js";
import type { RequestRecord } from "../src/provider/types.js";
import { TelemetryRecorder } from "../src/telemetry/recorder.js";

/**
 * The recorder turns raw per-call rows into the per-stage figures Forge reports, so the
 * aggregation and the prefix-stability check are tested directly.
 */

let counter = 0;
function row(stage: Stage, overrides: Partial<RequestRecord> = {}): RequestRecord {
  counter += 1;
  return {
    requestId: `req-${counter}`,
    taskRunId: "run-1",
    stage,
    turnIndex: counter,
    attemptNumber: 1,
    model: "test-model",
    usage: {
      inputTokens: 100,
      outputTokens: 20,
      cacheCreationInputTokens: 0,
      cacheReadInputTokens: 300,
    },
    stopReason: "end_turn",
    latencyMs: 10,
    systemHash: "system-a",
    toolsHash: "tools-a",
    toolCount: 3,
    priceTableVersion: "test",
    costUsd: 0.01,
    timestamp: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("TelemetryRecorder summaries", () => {
  it("aggregates requests, cost and cache reuse per stage and overall", () => {
    const recorder = new TelemetryRecorder("run-1");
    recorder.record(row("investigate"));
    recorder.record(row("investigate"));
    recorder.record(row("review", { costUsd: 0.05 }));

    const summary = recorder.summarize();
    expect(summary.totalRequests).toBe(3);
    expect(summary.totalCostUsd).toBeCloseTo(0.07);
    expect(summary.byStage.map((s) => [s.stage, s.requests])).toEqual([
      ["investigate", 2],
      ["review", 1],
    ]);
    // 300 cached of 400 tokens of context on every call.
    expect(summary.overallCacheHitRatio).toBeCloseTo(0.75);
  });
});

describe("TelemetryRecorder prefix stability", () => {
  it("flags a stage whose system prompt changed between calls", () => {
    const recorder = new TelemetryRecorder("run-1");
    recorder.record(row("implement", { systemHash: "a" }));
    recorder.record(row("implement", { systemHash: "b" }));
    recorder.record(row("review", { systemHash: "c" }));

    const byStage = Object.fromEntries(
      recorder.summarize().byStage.map((s) => [s.stage, s.prefixStable]),
    );
    expect(byStage).toEqual({ implement: false, review: true });
  });
});

describe("TelemetryRecorder pricing gaps", () => {
  it("lists models that recorded no cost as unpriced", () => {
    const recorder = new TelemetryRecorder("run-1");
    recorder.record(row("investigate"));
    recorder.record(row("investigate", { model: "mystery-model", costUsd: 0 }));
    expect(recorder.summarize().unpricedModels).toEqual(["mystery-model"]);
  });
});

describe("TelemetryRecorder persistence", () => {
  it("appends one JSON line per call when given a run directory", () => {
    const dir = mkdtempSync(join(tmpdir(), "forge-recorder-"));
    dirs.push(dir);
    const recorder = new TelemetryRecorder("run-1", dir);
    recorder.record(row("investigate"));
    recorder.record(row("review"));

    const lines = readFileSync(join(dir, "requests.jsonl"), "utf8").trim().split("\n");
    expect(lines.map((line) => (JSON.parse(line) as RequestRecord).stage)).toEqual([
      "investigate",
      "review",
    ]);
  });
});
