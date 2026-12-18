import { generic, done, recommend, type Incident, type Memory } from "../../domain/models";
import type {
  Analysis,
  AnalysisRequest,
  Inputs,
  Context,
  Action,
} from "./types";
export const logSamples = [
  "ModuleNotFoundError: No module named 'numpy'",
  "Main.java:14: error: cannot find symbol",
  "avrdude: stk500_recv(): programmer is not responding",
  "Request timed out",
  "Temporary failure in name resolution",
  "USB Device Not Recognized",
  "PermissionError: [Errno 13] Permission denied",
];
export const screens = [
  logSamples[5],
  "Windows stop code: MEMORY_MANAGEMENT",
  "Windows update error 0x80070005",
  logSamples[1],
  logSamples[0],
  logSamples[3],
  "Visible damage to cable insulation",
  "Keyboard not detected",
];
export const logError =
  /error|failed|failure|exception|not (?:found|responding|recognized)|denied|timed?\s*out|cannot|avrdude|traceback|stop code|unreachable|nxdomain/i;
export function analyzeLogs(log: string) {
  return log
    .split(/\r?\n/)
    .flatMap((s, j) =>
      logError.test(s) ? ["L" + (j + 1) + " · " + s.slice(0, 350)] : [],
    )
    .slice(0, 12);
}
export function analyzeImage(input: Inputs) {
  return screens.find((x) => x === input.scenario) || "";
}
export const transcribeAudio = (input: Inputs) =>
  input.transcript?.trim() || "";
export function validateImage(f: File) {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(f.type) ||
    !f.size ||
    f.size > 500000
  )
    throw Error("Choose a PNG, JPEG or WebP up to 500 KB.");
}
const rules = [
  [
    /smoke|burning|sparks?|electric shock|visible damage|exposed wire|overheat|ধোঁয়া|धुआँ/i,
    "Possible equipment hazard",
    "Safety",
    "Stop use pending inspection",
    "Damaged insulation or excess heat",
    ["Keep clear and notify the technician"],
  ],
  [
    /modulenotfounderror|no module named|python dependency/i,
    "Missing Python dependency",
    "Software",
    "Python cannot import a required module",
    "Interpreter mismatch or missing course dependency",
    [
      "Select the course Python environment",
      "Check the package manifest",
      "Repeat the import",
    ],
  ],
  [
    /cannot find symbol|javac|\.java:|java compil/i,
    "Java compilation error",
    "Software",
    "The Java build failed",
    "Missing import or incorrect build path",
    [
      "Review the first compiler error",
      "Compare the project dependencies",
      "Rebuild the project",
    ],
  ],
  [
    /dns|name resolution|nxdomain/i,
    "DNS resolution failure",
    "Network",
    "A host name could not be resolved",
    "Incorrect host name or resolver outage",
    [
      "Verify the hostname",
      "Compare campus network access",
      "Report resolver settings",
    ],
  ],
  [
    /permission|access denied|0x80070005/i,
    "Access denied",
    "Operating system",
    "An operation was blocked by permissions",
    "Restricted folder or account policy",
    [
      "Check the requested location",
      "Use an approved workspace",
      "Request access review",
    ],
  ],
  [
    /internet|network|timed?\s*out|unreachable|नेटवर्क|ইন্টারনেট/i,
    "Network connectivity issue",
    "Network",
    "Network access is slow or interrupted",
    "Local adapter, shared switch or upstream outage",
    [
      "Compare campus network access",
      "Check network status",
      "Reconnect to campus network",
    ],
  ],
  [
    /usb|arduino|avrdude|com port|disappears during uploads|ইউএসবি|यूएसबी/i,
    "USB port connectivity issue",
    "Connectivity",
    "The computer does not maintain a connection to the USB device",
    "Unstable connection, driver issue or faulty USB port",
    generic,
  ],
  [
    /blue screen|stop code|windows update|bsod/i,
    "Windows system error",
    "Operating system",
    "Windows reported a system fault",
    "Update conflict or memory error",
    [
      "Record the stop code",
      "Review recent changes",
      "Request system diagnostics",
    ],
  ],
  [
    /keyboard|mouse|peripheral|printer/i,
    "Peripheral unavailable",
    "Peripheral",
    "A peripheral is not responding",
    "Loose connector or device configuration",
    [
      "Check for visible damage",
      "Review device settings",
      "Verify normal operation",
    ],
  ],
  [
    /display|flicker|monitor|hardware/i,
    "Display hardware issue",
    "Hardware",
    "The display is unstable",
    "Connector or monitor fault",
    [
      "Check for visible damage",
      "Check display cable seating",
      "Verify normal operation",
    ],
  ],
] as const;
const fallback = [
  "Check for visible damage",
  "Confirm the symptom",
  "Review device settings",
  "Verify normal operation",
];
export const classifyIncident = (s: string) => rules.find(([re]) => re.test(s));
export function analyzeIncident({
  inputs,
  eq,
  db,
  memory,
  uid,
}: AnalysisRequest): Analysis {
  const observed = analyzeImage(inputs),
    lines = analyzeLogs(inputs.log || "");
  const raw = [inputs.text, transcribeAudio(inputs), observed, ...lines]
    .filter(Boolean)
    .join(" ")
    .trim();
  const rule = classifyIncident(raw);
  const category = rule?.[2] || "Other";
  const similar = db.incidents.filter(
    (i) =>
      i.eq === eq &&
      !!rule &&
      classifyIncident(i.title + " " + i.symptom)?.[1] === rule[1],
  );
  const evidence = memory
    ? db.memories.filter(
        (m) =>
          !m.invalid &&
          (!m.owner || m.owner === uid) &&
          similar.some((i) => i.id === m.source),
      )
    : [];
  const high = similar.length >= 2 || category === "Safety";
  return {
    equipment: eq,
    title: rule?.[1] || raw.slice(0, 72) || "Unclassified issue",
    category,
    symptom: rule?.[3] || raw,
    severity: high ? "High" : "Medium",
    reason:
      category === "Safety"
        ? "Potential hazard. Keep clear and escalate for inspection."
        : high
          ? similar.length +
            " similar reports on " +
            eq +
            ". Verify the impact before submitting."
          : "Impact is unclear. Confirm how many people are affected.",
    hypotheses:
      rule?.[4] || "Insufficient evidence. Collect more observations.",
    specialization:
      category === "Network"
        ? "Network support"
        : ["Hardware", "Connectivity", "Safety", "Peripheral"].includes(
              category,
            )
          ? "Hardware technician"
          : "Desktop support",
    checks: [...(rule?.[5] || fallback)],
    duplicates: similar.filter((i) => !done(i)),
    evidence,
    observed,
    lines,
  };
}
export function retrieveSharedExperiences(ctx: Context, i: Incident) {
  const { db, memory } = ctx,
    target = db.equipment.find((x) => x.id === i.eq)!;
  if (!memory || i.category === "Safety") return [];
  const os = (s: string) =>
    s.match(/Windows \d+|Ubuntu [\d.]+|macOS [\d.]+/i)?.[0];
  const symptom = classifyIncident(i.title + " " + i.symptom)?.[1];
  return db.memories
    .flatMap((m) => {
      const source = db.equipment.find((e) => e.id === m.eq);
      if (
        !source ||
        m.eq === i.eq ||
        m.owner ||
        m.invalid ||
        !m.verified ||
        m.outcome !== "Successful" ||
        !symptom ||
        !os(target.spec) ||
        os(source.spec) !== os(target.spec) ||
        (source.asset?.model ?? source.name) !==
          (target.asset?.model ?? target.name) ||
        source.category !== target.category ||
        classifyIncident(m.symptom)?.[1] !== symptom
      )
        return [];
      const age = Math.floor((Date.now() - Date.parse(m.updated)) / 86400000);
      if (age > 180) return [];
      return [
        {
          memory: m,
          reason: [
            source.category,
            source.name,
            os(target.spec),
            symptom,
            age + " days ago",
          ].join(" · "),
        },
      ];
    })
    .sort((a, b) => b.memory.updated.localeCompare(a.memory.updated));
}
export const guidance: Record<string, string> = {
  "Select the course Python environment":
    "Compare the selected interpreter with the course environment in the IDE. Select the approved environment.",
  "Check the package manifest":
    "Compare the missing module with the course requirements. Ask staff to restore missing packages.",
  "Repeat the import":
    "Run the original import in the course environment and record any exception.",
  "Review the first compiler error":
    "Read the first affected line and compare the symbol spelling with its declaration.",
  "Compare the project dependencies":
    "Check the import list and approved project build path.",
  "Rebuild the project":
    "Save changes and repeat compilation. Capture the first remaining error.",
  "Verify the hostname":
    "Compare the address with the approved course resource.",
  "Compare campus network access":
    "Check whether another workstation can reach the same approved campus resource.",
  "Report resolver settings":
    "Share the exact resolution error with network support. Leave network configuration unchanged.",
  "Check network status":
    "Read the connection status in system settings. Note whether other services are affected.",
  "Keep clear and notify the technician":
    "Stop use immediately. Do not touch, reconnect or open damaged devices. Escalate to lab staff.",
  "Check the requested location":
    "Check that the path belongs to your assigned workspace.",
  "Use an approved workspace":
    "Try the task in your assigned project folder without changing permissions.",
  "Request access review":
    "Ask the supervisor to confirm your assigned permissions.",
  "Record the stop code":
    "Note the exact error shown without including personal details.",
  "Review recent changes":
    "Check whether the issue began after a recent update.",
  "Request system diagnostics":
    "Provide the stop code to a technician for inspection.",
};
export function generateTroubleshootingPlan(
  i: Incident,
  mem: Memory[],
  instructions: Record<string, string>,
  alternative = false,
): Action[] {
  const rule = classifyIncident(
    [
      i.title,
      i.symptom,
      i.inputs?.log,
      i.inputs?.scenario,
      i.inputs?.transcript,
      ...(i.additionalInputs || []).flatMap((v) => [
        v.text,
        v.transcript,
        v.log,
        v.scenario,
      ]),
    ].join(" "),
  );
  const safety = i.category === "Safety" || rule?.[2] === "Safety";
  const base = safety
    ? ["Keep clear and notify the technician"]
    : [...(rule?.[5] || fallback)];
  if (alternative && !safety && base.length > 2)
    [base[0], base[1]] = [base[1], base[0]];
  const failed = i.steps.filter((s) => s.outcome === "Failed");
  if (failed.length && !safety) base.unshift("Document the remaining symptom");
  return recommend(i, safety ? [] : mem, base).map((title) => {
    const sources = mem.filter((m) => m.action === title);
    const negative = sources.some((m) => m.outcome === "Failed");
    const warning = safety
      ? "Stop use and escalate immediately."
      : /reinstall|repair|replace|open case|power supply/i.test(title)
        ? "Technician only. Escalate before making changes."
        : /cable|port|connector/i.test(title)
          ? "Stop if the connector is hot or damaged."
          : "";
    return {
      title,
      description:
        "Check " +
        (rule?.[1] || i.category).toLowerCase() +
        " on " +
        i.eq +
        ".",
      reason: negative
        ? "Previously unsuccessful. Review other options first."
        : sources.length
          ? "Earlier success on this workstation. Check the source before repeating."
          : failed.length
            ? "Reassess after " + failed.at(-1)!.action + " failed."
            : "Based on reported symptoms and device category.",
      expected: safety
        ? "Staff notified and equipment isolated by staff."
        : title.includes("Document")
          ? "A reproducible symptom is recorded."
          : rule?.[2] === "Connectivity"
            ? "The device stays detected during an upload."
            : rule?.[2] === "Network"
              ? "The approved resource is reachable."
              : "The original task completes without the reported error.",
      warning,
      sources,
      instructions:
        instructions[title] ||
        guidance[title] ||
        "Compare the current state with the equipment guide and document the difference before proceeding.",
      outcome: i.steps.some((s) => s.action === title)
        ? "In progress"
        : "Not attempted",
    };
  });
}
