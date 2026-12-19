import {
  done,
  type Incident,
  type TroubleshootingStep,
} from "../../domain/models";

export type Run = Pick<
  Incident,
  "id" | "eq" | "category" | "title" | "date" | "resolved" | "steps" | "status"
>;
export type Pair = { off: Run; on: Run };

export const attempts = (r: Run) =>
  r.steps.filter((s) => s.outcome === "Failed" || s.outcome === "Successful");
export const elapsed = (r: Run) => Date.parse(r.resolved!) - Date.parse(r.date);

export function matchRepairs(incidents: Run[]): Pair[] {
  const pairs: Pair[] = [];
  const baselines = new Map<string, Run[]>();
  const ordered = incidents
    .filter((i) => done(i) && elapsed(i) >= 0)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  for (const run of ordered) {
    const tested = attempts(run);
    const fix = tested.at(-1);
    if (
      !fix ||
      fix.outcome !== "Successful" ||
      tested.some((s) => s.memoryEnabled !== fix.memoryEnabled)
    )
      continue;
    const key = JSON.stringify([run.eq, run.category, fix.action]);
    const pool = baselines.get(key) ?? [];
    if (fix.memoryEnabled === false) {
      pool.push(run);
      baselines.set(key, pool);
    } else if (fix.memoryEnabled && fix.recalled) {
      // Use each earlier baseline once and never compare overlapping incidents.
      const index = pool.findLastIndex(
        (r) => Date.parse(r.resolved!) <= Date.parse(run.date),
      );
      if (index >= 0) pairs.push({ off: pool.splice(index, 1)[0], on: run });
    }
  }
  return pairs.reverse();
}

export function totals(pairs: Pair[]) {
  const sum = (mode: keyof Pair) =>
    pairs.reduce(
      (acc, p) => {
        acc.steps += attempts(p[mode]).length;
        acc.ms += elapsed(p[mode]);
        return acc;
      },
      { steps: 0, ms: 0 },
    );
  return { off: sum("off"), on: sum("on") };
}
export function duration(ms: number) {
  const s = Math.round(Math.abs(ms) / 1000);
  if (ms && !s) return "<1s";
  const m = Math.floor(s / 60),
    h = Math.floor(m / 60);
  return (
    [h && h + "h", m % 60 && (m % 60) + "m", s % 60 && (s % 60) + "s"]
      .filter(Boolean)
      .join(" ") || "0s"
  );
}

// A self-contained teaching example. Never inserted into workspace totals.
function sampleRun(on: boolean): Run {
  const start = Date.UTC(2026, 10, on ? 10 : 3, 9);
  const at = (minutes: number) =>
    new Date(start + minutes * 60000).toISOString();
  const step = (
    action: string,
    minutes: number,
    success = false,
  ): TroubleshootingStep => ({
    action,
    recordedAt: at(minutes),
    outcome: success ? "Successful" : "Failed",
    memoryEnabled: on,
    recalled: on && success,
    note: "",
  });
  const rear = "Connect through the rear USB port";
  return {
    id: on ? "Student B" : "Student A",
    eq: "PC-07",
    category: "Connectivity",
    title: "Arduino disconnects during upload",
    date: at(0),
    status: "Resolved",
    resolved: at(on ? 3 : 12),
    steps: on
      ? [step(rear, 2, true)]
      : [
          step("Reconnect the Arduino", 2),
          step("Try another USB cable", 6),
          step(rear, 11, true),
        ],
  };
}
export const example: Pair = { off: sampleRun(false), on: sampleRun(true) };
