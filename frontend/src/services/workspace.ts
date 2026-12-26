import { request } from "./api";
import type {
  Account,
  Asset,
  Lab,
  Report,
  Workspace,
  Stats,
  Queue,
  Health,
  Outcome,
} from "./contracts";
import {
  statuses,
  roles,
  type Database,
  type Incident,
  type Equipment,
  type User,
  type Laboratory,
  type MaintenanceRecord,
} from "../domain/models";
export const roleMap = {
  student: roles[0],
  technician: roles[1],
  admin: roles[2],
};
const conditions: Health[] = [
  "operational",
  "attention",
  "faulty",
  "maintenance",
];
export const health = (label: string) => conditions[statuses.indexOf(label)];
const utc = (s: string) => (/Z$|[+-]\d\d:\d\d$/.test(s) ? s : s + "Z");
const label = (s: string) =>
  s[0].toUpperCase() + s.slice(1).replaceAll("_", " ");
export const result = (s: Outcome["result"]) =>
  ({
    worked: "Successful",
    failed: "Failed",
    technician: "Technician requested",
    unable: "Skipped",
  })[s];
export const empty = (): Database => ({
  users: [],
  equipment: [],
  labs: [],
  incidents: [],
  notifications: [],
  maintenance: [],
  memories: [],
});
async function reports(signal: AbortSignal) {
  const all: Report[] = [];
  for (;;) {
    const page = await request<Report[]>("/incidents", "GET", undefined, {
      signal,
      query: { offset: String(all.length) },
    });
    all.push(...page);
    if (page.length < 100) return all;
  }
}
export async function load(actor: Account, signal: AbortSignal) {
  const get = <T>(path: string) =>
    request<T>(path, "GET", undefined, { signal });
  const [labs, assets, rows, w, stats, queue] = await Promise.all([
    get<Lab[]>("/laboratories"),
    get<Asset[]>("/equipment"),
    reports(signal),
    get<Workspace>("/workspace"),
    get<Stats>("/dashboard/stats"),
    actor.role === "student" ? undefined : get<Queue>("/maintenance/queue"),
  ]);
  const db = empty();
  db.stats = stats;
  db.queue = queue;
  db.users = w.users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.username,
    active: u.active,
    role: roleMap[u.role],
    lab: u.lab_id || "",
    ...(actor.id === u.id
      ? { mute: w.preferences.mute, private: w.preferences.private }
      : {}),
  }));
  db.labs = labs.map((l) => {
    const layout = w.layouts.find((x) => x.lab_id === l.id);
    return {
      id: l.id,
      name: l.name,
      location: [l.building, l.floor].filter(Boolean).join(" · "),
      cols: layout?.cols || 6,
      supervisor: layout?.supervisor || "",
      archived: layout?.archived,
    };
  });
  const ids = new Map<string, string>();
  for (const a of assets.sort((a, b) => a.position - b.position)) {
    const unique =
      assets.filter(
        (x) => x.asset_code.toUpperCase() === a.asset_code.toUpperCase(),
      ).length === 1;
    const id =
      unique && /^[a-zA-Z0-9-]{1,24}$/.test(a.asset_code) ? a.asset_code : a.id;
    ids.set(a.id, id);
    db.equipment.push({
      id,
      asset: a,
      lab: a.laboratory_id,
      name: id === a.asset_code ? a.name : a.asset_code + " · " + a.name,
      category: a.equipment_type,
      status: statuses[conditions.indexOf(a.status)],
      archived: w.archived.includes(a.id),
      spec: [
        a.manufacturer,
        a.model,
        a.operating_system,
        ...Object.entries(a.specifications).map(([k, v]) => k + " · " + v),
      ]
        .filter(Boolean)
        .join(" · "),
    });
  }
  function notify(id: string, date: string, text: string, link: string) {
    db.notifications.push({
      id,
      date,
      text,
      link,
      read: w.preferences.read_ids?.includes(id) ? [actor.id] : [],
    });
  }
  for (const r of rows) {
    const meta = w.details.find((x) => x.incident_id === r.id),
      extra = meta?.details;
    const date = utc(r.created_at),
      eq = ids.get(r.equipment_id);
    if (!eq) throw Error("Equipment changed. Reload the workspace.");
    const activities = w.activities.filter((x) => x.incident_id === r.id);
    const i: Incident = {
      id: r.id,
      eq,
      title: extra?.title || r.symptoms.slice(0, 100),
      symptom: r.symptoms,
      category:
        extra?.category ||
        ({ usb: "Connectivity", display: "Hardware" }[r.category] ??
          label(r.category)),
      severity: extra?.critical ? "Critical" : label(r.severity),
      date,
      start: extra?.start || date,
      updated: date,
      resolved: r.resolved_at ? utc(r.resolved_at) : undefined,
      status: label(r.status),
      reporter: r.user_id,
      tech: meta?.technician_id || "",
      steps: [],
      retrieved: [],
      events: [{ date, user: r.user_id, text: "Incident reported" }],
      sessions: w.sessions.filter((s) => s.incident_id === r.id),
      file: extra?.file,
      inputs: extra?.inputs,
      specialization: extra?.specialization,
      hypotheses: extra?.hypotheses,
      additionalInputs: activities.flatMap((a) =>
        a.evidence ? [a.evidence] : [],
      ),
    };
    for (const a of activities)
      i.events.push({ date: utc(a.created_at), user: a.user_id, text: a.text });
    for (const o of w.attempts.filter((x) => x.incident_id === r.id)) {
      const outcome = result(o.result),
        when = utc(o.created_at),
        verified = o.verification === "technician_verified";
      const session = i.sessions?.find((s) => s.id === o.session_id);
      i.steps.push({
        action: o.action,
        outcome,
        note: o.feedback,
        recordedAt: when,
        memoryEnabled: session?.memory_enabled,
        recalled: session?.equipment_successes?.includes(o.action_id),
      });
      i.events.push({ date: when, user: "", text: o.action + " · " + outcome });
      if (o.shared)
        db.memories.push({
          id: o.id,
          eq,
          source: r.id,
          symptom: r.symptoms,
          action: o.action,
          type:
            o.result === "failed"
              ? "Failed attempt"
              : verified
                ? "Verified repair"
                : "Successful fix",
          outcome,
          verified,
          date: when,
          updated: when,
          hits: 0,
          note: o.verification.replaceAll("_", " "),
        });
    }
    if (i.resolved)
      i.events.push({ date: i.resolved, user: "", text: "Resolved" });
    i.events.sort((a, b) => b.date.localeCompare(a.date));
    i.updated = i.events[0].date;
    db.incidents.push(i);
    notify(
      i.id + i.updated + i.status,
      i.updated,
      eq + " · " + i.title + " · " + i.status,
      "/incidents/" + i.id,
    );
  }
  for (const j of w.jobs) {
    const eq = ids.get(j.equipment_id)!;
    db.maintenance.push({
      id: j.id,
      eq,
      date: j.date,
      note: j.note,
      tech: j.technician_id,
      status: j.status,
    });
    notify(
      j.id + j.updated_at,
      utc(j.updated_at),
      eq + " · Maintenance · " + j.status,
      "/maintenance",
    );
  }
  db.notifications.sort((a, b) => b.date.localeCompare(a.date));
  return db;
}

export function assetId(db: Database, id: string) {
  const asset = db.equipment.find((e) => e.id === id)?.asset;
  if (!asset) throw Error("Select a registered device.");
  return asset.id;
}
export function reportBody(
  db: Database,
  i: Pick<
    Incident,
    | "eq"
    | "category"
    | "severity"
    | "symptom"
    | "start"
    | "title"
    | "file"
    | "inputs"
    | "specialization"
    | "hypotheses"
  >,
) {
  const {
    eq,
    category,
    severity,
    symptom,
    start,
    title,
    file,
    inputs,
    specialization,
    hypotheses,
  } = i;
  const family =
    category === "Safety"
      ? "other"
      : category === "Network"
        ? "network"
        : /usb|arduino/i.test(title + " " + symptom) ||
            category === "Connectivity"
          ? "usb"
          : /display|monitor|screen/i.test(title + " " + symptom)
            ? "display"
            : ["Software", "Operating system"].includes(category)
              ? "software"
              : "other";
  return {
    equipment_id: assetId(db, eq),
    symptoms: symptom,
    category: family,
    severity: severity === "Critical" ? "high" : severity.toLowerCase(),
    details: {
      title,
      start: new Date(start).toISOString(),
      category,
      critical: severity === "Critical",
      file,
      inputs,
      specialization,
      hypotheses,
    },
  };
}
export function saveAsset(db: Database, e: Equipment) {
  const common = {
    name: e.name,
    status: health(e.status),
    equipment_type: e.category,
  };
  if (e.asset) {
    const old = db.equipment.find((x) => x.asset?.id === e.asset!.id);
    return request("/equipment/" + e.asset.id, "PATCH", {
      ...common,
      laboratory_id: e.lab,
      description:
        e.spec !== (old?.asset?.specifications.Description ?? "")
          ? e.spec
          : undefined,
      archived: !!e.archived,
    });
  }
  const taken = new Set(
    db.equipment.filter((x) => x.lab === e.lab).map((x) => x.asset?.position),
  );
  let position = 0;
  while (taken.has(position)) position++;
  return request("/laboratories/" + e.lab + "/equipment", "POST", {
    ...common,
    asset_code: e.id,
    manufacturer: e.manufacturer,
    model: e.model,
    operating_system: e.os,
    specifications: { Description: e.spec },
    position,
  });
}
export function saveLab(db: Database, l: Laboratory) {
  const edit = db.labs.some((x) => x.id === l.id);
  return request(
    "/laboratories" + (edit ? "/" + l.id : ""),
    edit ? "PATCH" : "POST",
    {
      name: l.name,
      location: l.location,
      cols: l.cols,
      supervisor: l.supervisor || null,
      archived: !!l.archived,
    },
  );
}
export function saveUser(
  db: Database,
  u: User,
  manage = false,
  password?: string,
) {
  const edit = db.users.some((x) => x.id === u.id),
    base = { name: u.name, username: u.email };
  if (!manage)
    return request("/profile", "PATCH", {
      ...base,
      mute: !!u.mute,
      private: !!u.private,
    });
  return request("/users" + (edit ? "/" + u.id : ""), edit ? "PATCH" : "POST", {
    ...base,
    active: u.active,
    role: ["student", "technician", "admin"][roles.indexOf(u.role)],
    password,
    lab_id: u.lab || null,
  });
}
export function saveJob(db: Database, j: MaintenanceRecord) {
  const edit = db.maintenance.some((x) => x.id === j.id);
  return request(
    "/maintenance/jobs" + (edit ? "/" + j.id : ""),
    edit ? "PATCH" : "POST",
    {
      equipment_id: assetId(db, j.eq),
      technician_id: j.tech,
      note: j.note,
      date: j.date,
      status: j.status,
    },
  );
}
