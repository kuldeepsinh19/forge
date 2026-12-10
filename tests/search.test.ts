import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileWindow } from "../src/retrieval/search.js";

/**
 * File reads are how the model sees code, so they must stay inside the repository and
 * stay bounded. These tests cover the windowing and the root check.
 */

let root: string;

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "forge-search-"));
  const lines = Array.from({ length: 10 }, (_, i) => `line ${i + 1}`);
  writeFileSync(join(root, "sample.txt"), lines.join("\n"), "utf8");
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("readFileWindow windowing", () => {
  it("returns the requested lines numbered from 1 with the file's length", () => {
    const window = readFileWindow(root, "sample.txt", 3, 4);
    expect(window).not.toBeNull();
    expect(window?.totalLines).toBe(10);
    expect(window?.content.split("\n")).toEqual(["    3  line 3", "    4  line 4"]);
  });
});

describe("readFileWindow boundaries", () => {
  it("refuses paths outside the repository and files that do not exist", () => {
    expect(readFileWindow(root, "../outside.txt")).toBeNull();
    expect(readFileWindow(root, "missing.txt")).toBeNull();
  });
});
