import { describe, expect, it } from "vitest";
import {
  example,
  matchRepairs,
  totals,
  duration,
} from "../../src/features/memory/impact";

describe("Memory impact", () => {
  const { off, on } = example;
  it("matches chronologically, counting each successful repair once", () => {
    const pairs = matchRepairs([on, off, { ...on, id: "another" }]);
    expect(pairs).toEqual([example]);
    expect(totals(pairs)).toEqual({
      off: { steps: 3, ms: 720000 },
      on: { steps: 1, ms: 180000 },
    });
    expect(totals([]).on.steps).toBe(0);
  });
  it("requires evidence, consistent modes and non-overlapping repairs", () => {
    for (const change of [
      { eq: "PC-02" },
      { category: "Network" },
      { status: "Open" },
      { resolved: undefined },
      { date: off.date },
      { steps: [{ ...on.steps[0], recalled: false }] },
      { steps: [{ ...on.steps[0], action: "different" }] },
      { steps: [off.steps[0], on.steps[0]] },
      { steps: [{ ...on.steps[0], memoryEnabled: undefined }] },
    ])
      expect(matchRepairs([off, { ...on, ...change }])).toEqual([]);
  });
  it("retains slower results and ignores skipped actions", () => {
    const slower = {
      ...on,
      resolved: new Date(Date.parse(on.date) + 3605000).toISOString(),
      steps: [{ ...off.steps[0], outcome: "Skipped" }, ...on.steps],
    };
    const comparison = totals(matchRepairs([off, slower]));
    expect(comparison.on.steps).toBe(1);
    expect(comparison.on.ms).toBeGreaterThan(comparison.off.ms);
    expect(duration(comparison.on.ms)).toBe("1h 5s");
  });
});
