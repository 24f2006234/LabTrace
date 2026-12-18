import {
  done,
  severities,
  type Incident,
  type Equipment,
  type Database,
  days,
} from "../../domain/models";
import type { ReportFilter, Context, Answer } from "./types";
import * as analysis from "./analysis";
export function calculateMaintenancePriority(e: Equipment, all: Incident[]) {
  const rows = all.filter((i) => i.eq === e.id),
    active = rows.filter((i) => !done(i));
  const repeat = Math.max(0, rows.length - 1);
  const duration = Math.max(
    0,
    ...active.map((i) => (Date.now() - Date.parse(i.date)) / 86400000),
  );
  const components = {
    Recurrence: Math.min(100, repeat * 25),
    Severity: Math.max(
      0,
      ...active.map((i) => (severities.indexOf(i.severity) + 1) * 25),
    ),
    Duration: Math.min(100, Math.round((duration * 100) / 14)),
    Impact:
      e.status === "Operational"
        ? 0
        : e.status === "Attention needed"
          ? 50
          : 100,
  };
  const weights = [35, 30, 20, 15];
  const score = Math.round(
    Object.values(components).reduce(
      (a, n, j) => a + (n * weights[j]) / 100,
      0,
    ),
  );
  return {
    score,
    count: rows.length,
    active: active.length,
    repeat,
    components,
    level: ["Low", "Moderate", "High", "Critical"][
      Math.min(3, Math.floor(score / 25))
    ],
    reason: Object.entries(components)
      .map(([key, n], j) => key + " " + n + " × " + weights[j] + "%")
      .join(" + "),
  };
}
export function correlateIncidents(db: Database) {
  return Object.entries(db.intelligence?.dependencies || {}).flatMap(
    ([node, ids]) => {
      const network = db.incidents.filter(
        (i) => ids.includes(i.eq) && i.category === "Network",
      );
      const reviews = db.intelligence?.reviews[node] || [],
        review = reviews[0];
      const latest =
        network
          .map((i) => Date.parse(i.date))
          .sort((a, b) => b - a)
          .find(
            (t) =>
              new Set(
                network
                  .filter(
                    (i) =>
                      Date.parse(i.date) <= t &&
                      t - Date.parse(i.date) <= 86400000,
                  )
                  .map((i) => i.eq),
              ).size >= 2,
          ) ?? 0;
      const rows = network.filter((i) =>
        review
          ? review.incidents.includes(i.id)
          : Date.parse(i.date) <= latest &&
            latest - Date.parse(i.date) <= 86400000,
      );
      const devices = db.equipment.filter((e) =>
        rows.some((i) => i.eq === e.id),
      );
      if (devices.length < 2) return [];
      const evidence = db.memories.filter(
        (m) => !m.owner && !m.invalid && network.some((i) => i.id === m.source),
      );
      const contrary = network.filter((i) => done(i) && !rows.includes(i));
      return [
        {
          node,
          rows,
          devices,
          reviews,
          review,
          evidence,
          contrary,
          configs: [...new Set(devices.map((e) => e.spec))],
        },
      ];
    },
  );
}
export function analyzeRootCause(
  g: ReturnType<typeof correlateIncidents>[number],
) {
  return {
    cause: g.node + " or its upstream link may be affecting connectivity.",
    support:
      g.devices.length +
      " devices share a dependency and reported network symptoms within 24 hours.",
    against:
      g.contrary.length +
      " older resolved network reports. A common software configuration or independent adapter faults could also explain this cluster.",
    checks: [
      "Compare an unaffected workstation on a different switch.",
      "Review existing switch status and outage records with network staff.",
      "Verify adapter configuration and record direct evidence before confirming.",
    ],
  };
}
export const reportTypes = [
  "Daily laboratory summary",
  "Weekly laboratory health report",
  "Monthly maintenance report",
  "Equipment-specific report",
  "Recurring fault analysis",
  "Geniffy memory impact report",
];
export function generateHealthReport(db: Database, f: ReportFilter) {
  const range = (s: string) =>
    s.slice(0, 10) >= f.start && s.slice(0, 10) <= f.end;
  const devices = db.equipment.filter(
    (e) =>
      !e.archived &&
      (!f.eq || e.id === f.eq) &&
      (!f.lab || e.lab === f.lab) &&
      (!f.category || f.category === e.category),
  );
  const issues = db.incidents.filter(
    (i) =>
      devices.some((e) => e.id === i.eq) &&
      range(i.date) &&
      (!f.severity || f.severity === i.severity),
  );
  const selected = devices.filter(
    (e) => !f.severity || issues.some((i) => i.eq === e.id),
  );
  const jobs = db.maintenance.filter(
    (j) => selected.some((e) => e.id === j.eq) && range(j.date),
  );
  const memory = db.memories.filter(
    (m) => !m.owner && !m.invalid && issues.some((i) => i.id === m.source),
  );
  const ranked = selected
    .map((e) => ({ eq: e.id, ...calculateMaintenancePriority(e, issues) }))
    .sort((a, b) => b.score - a.score);
  const repeats = ranked.filter((r) => r.repeat);
  const counts = (items: string[]) =>
    [...new Set(items)]
      .sort()
      .map((k) => k + " (" + items.filter((x) => x === k).length + ")")
      .join(", ") || "None";
  const reuse = issues.reduce(
    (a, i) =>
      a +
      i.retrieved.filter((key) =>
        db.memories.some((m) => m.id === key && !m.owner && !m.invalid),
      ).length,
    0,
  );
  const repairs = memory.filter(
    (m) => m.verified && m.outcome === "Successful",
  );
  const focus = [
    issues.filter((i) => !done(i)).length + " unresolved reports",
    repeats.length + " recurring devices",
    jobs.length + " maintenance records",
    f.eq + " · " + issues.length + " reports",
    repeats.reduce((a, r) => a + r.repeat, 0) + " repeat incidents",
    reuse + " shared memory references",
  ][reportTypes.indexOf(f.type)];
  return [
    f.type +
      (db.stats
        ? " · Calculated from server records"
        : " · Simulated AI report"),
    f.start +
      " to " +
      f.end +
      " UTC · " +
      [f.lab, f.category, f.severity, f.eq].filter(Boolean).join(" "),
    "Summary — " +
      focus +
      ". " +
      selected.length +
      (selected.length === 1 ? " device and " : " devices and ") +
      issues.length +
      " incidents in scope.",
    "Equipment now — " + counts(selected.map((e) => e.status)),
    "Incident dates — " + counts(issues.map((i) => i.date.slice(0, 10))),
    "Recurring devices — " +
      (repeats.map((r) => r.eq + " × " + r.count).join(", ") || "None"),
    "Inspection priorities — " +
      (ranked
        .filter((r) => r.score)
        .slice(0, 6)
        .map((r) => r.eq + " " + r.score + " " + r.level)
        .join(", ") || "None"),
    "Maintenance — " + counts(jobs.map((j) => j.status)),
    "Verified fixes — " + counts(repairs.map((m) => m.eq + " · " + m.action)),
    db.stats
      ? "Geniffy retrieval counts and transfer metrics are unavailable."
      : "Knowledge reuse — " +
        reuse +
        " shared references across selected incidents. " +
        (db.intelligence?.transfers.filter(
          (t) => issues.some((i) => i.id === t.incident) && range(t.date),
        ).length || 0) +
        " candidate transfers.",
    "Next action — " +
      (ranked[0]?.score
        ? "Review " +
          ranked[0].eq +
          " with the assigned technician. " +
          ranked[0].reason
        : "No priority records. Review routine inspection dates."),
  ].join("\n\n");
}
export function askAssistant(ctx: Context, q: string): Answer {
  const { db, uid, memory } = ctx,
    user = db.users.find((u) => u.id === uid && u.active);
  const empty = {
    equipment: [],
    incidents: [],
    memories: [],
    action: "Try a device ID or one of the suggested questions.",
  };
  if (!user) return { ...empty, summary: "Sign in first." };
  const student = user.role === "Student",
    id = q.toUpperCase().match(/\b[A-Z]+-\d+\b/)?.[0];
  const devices = db.equipment.filter(
    (e) =>
      !e.archived &&
      (!student || !!db.stats || e.lab === user.lab) &&
      (!id || e.id === id),
  );
  const issues = db.incidents.filter(
    (i) =>
      devices.some((e) => e.id === i.eq) && (!student || i.reporter === uid),
  );
  let rows = issues,
    summary = "Equipment history",
    action = "Open the incident to inspect previous attempts.";
  if (/maintenance|inspection|health/i.test(q)) {
    if (student)
      return {
        ...empty,
        summary: "Maintenance and laboratory health require staff access.",
      };
    const ranked = devices
      .filter(
        (e) => !/computers/i.test(q) || /desktop|workstation/i.test(e.category),
      )
      .map((e) => ({ id: e.id, ...calculateMaintenancePriority(e, issues) }))
      .filter((e) => e.score)
      .sort((a, b) => b.score - a.score);
    return {
      ...empty,
      summary:
        devices.length +
        " assets · " +
        issues.filter((i) => !done(i)).length +
        " active incidents. Inspection priorities: " +
        (ranked
          .slice(0, 5)
          .map((r) => r.id + " (" + r.score + ")")
          .join(", ") || "None"),
      equipment: ranked.slice(0, 5).map((r) => r.id),
      action: "Review inspection scores in Maintenance.",
    };
  } else if (/unresolved|open|active/i.test(q)) {
    rows = issues.filter((i) => !done(i));
    summary = "Unresolved incidents";
  } else if (/usb/i.test(q)) {
    rows = issues.filter((i) => /usb|arduino/i.test(i.symptom + i.title));
    if (/recurr/i.test(q))
      rows = rows.filter((i) =>
        rows.some((j) => j.id !== i.id && j.eq === i.eq),
      );
    summary = "USB incidents";
  } else if (/network/i.test(q)) {
    rows = issues.filter((i) => i.category === "Network");
    summary = "Network incidents";
    action = "Check the verified fixes against the current configuration.";
  } else if (!id)
    return {
      ...empty,
      summary:
        "This assistant supports equipment history, USB, network, active issues and lab health.",
    };
  const refs = db.memories.filter(
    (m) =>
      memory &&
      !m.invalid &&
      !m.owner &&
      m.verified &&
      m.outcome === "Successful" &&
      rows.some((i) => i.id === m.source),
  );
  return {
    summary:
      summary +
      " · " +
      rows.length +
      " in your scope. " +
      (memory ? refs.length + " verified fixes." : "Memory unavailable."),
    action,
    equipment: [...new Set(rows.map((i) => i.eq))],
    incidents: rows.map((i) => i.id),
    memories: refs.map((m) => m.id),
  };
}
export const ai = {
  ...analysis,
  calculateMaintenancePriority,
  askAssistant,
  correlateIncidents,
  analyzeRootCause,
  generateHealthReport,
};
export type AIService = typeof ai;
export const today = () => days(0).slice(0, 10);
