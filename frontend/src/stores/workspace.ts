import { seed } from "../mocks/seed";
import { upgrade } from "../mocks/scenarios";
import { create } from "zustand";
import { produce } from "immer";
import { toast } from "sonner";
import {
  id,
  now,
  type Database,
  type User,
  type Incident,
  type TroubleshootingStep,
  type Memory,
  done,
  statuses,
} from "../domain/models";
import { live, request, ApiError, message } from "../services/api";
import { empty, load } from "../services/workspace";
import type { Account, Role } from "../services/contracts";
export { baseUrl } from "../services/api";
let current: AbortController | undefined;
function clearLive() {
  current?.abort();
  useStore.setState({ uid: "", db: empty(), loadError: "" });
}
export async function refresh() {
  if (!live) return;
  current?.abort();
  const controller = (current = new AbortController()),
    { signal } = controller;
  try {
    const actor = await request<Account>("/auth/me", "GET", undefined, {
      signal,
    });
    const db = await load(actor, signal);
    if (!signal.aborted)
      useStore.setState({ uid: actor.id, db, loadError: "" });
  } catch (e) {
    if (signal.aborted) return;
    if (e instanceof ApiError && e.status === 401) {
      clearLive();
      return;
    }
    useStore.setState({ loadError: message(e) });
  }
}
export async function login(username: string, password: string, role?: Role) {
  await request("/auth/login", "POST", { username, password, role });
  await refresh();
}
export async function logout() {
  if (!live) {
    session("");
    return true;
  }
  try {
    const access = document.cookie.split("; ").includes("lt_access=1");
    await request("/auth/logout", "POST");
    clearLive();
    if (access) {
      location.assign("/cdn-cgi/access/logout");
      return false;
    }
    return true;
  } catch (e) {
    toast.error(message(e));
    return false;
  }
}
export async function mutate(
  action: () => Promise<unknown>,
  success = "Changes saved",
) {
  try {
    await action();
    await refresh();
    if (success) toast.success(success);
    return true;
  } catch (e) {
    toast.error(message(e));
    return false;
  }
}
if (live) window.addEventListener("labtrace:expired", clearLive);

export interface Repository<T> {
  list(): Promise<T[]>;
  save(record: T): Promise<void>;
}
export interface Services {
  auth: { login(email: string, password: string): Promise<User | undefined> };
  troubleshooting: {
    record(incident: string, step: TroubleshootingStep): Promise<void>;
  };
  analytics: { snapshot(): Promise<Database> };
}
type State = {
  db: Database;
  uid: string;
  theme: string;
  landingTheme: "light" | "dark";
  memory: boolean;
  online: boolean;
  loadError: string;
};
export function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem("lt:" + key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}
export function save(key: string, value: unknown) {
  try {
    localStorage.setItem("lt:" + key, JSON.stringify(value));
    return true;
  } catch {
    toast.error("Storage full or unavailable. Changes are in this tab only.");
    return false;
  }
}
export const useStore = create<State>(() => ({
  db: live ? empty() : upgrade(read("records", seed())),
  uid: live ? "" : (sessionStorage.getItem("lt:demoUser") ?? read("user", "")),
  loadError: "",
  theme: read("theme", "system"),
  landingTheme: read<"light" | "dark">("landingTheme", "light"),
  memory: read("memory", true),
  online: navigator.onLine,
}));
export function session(uid: string) {
  if (live) throw Error("Demo session disabled");
  sessionStorage.setItem("lt:demoUser", uid);
  useStore.setState({ uid });
}
export function preference<K extends "theme" | "memory" | "landingTheme">(
  key: K,
  value: State[K],
) {
  save(key, value);
  useStore.setState({ [key]: value });
}
export function useLab() {
  const s = useStore();
  const user = s.db.users.find((u) => u.id === s.uid && u.active);
  const memories = s.db.memories.filter(
    (m) => !m.owner || m.owner === user?.id,
  );
  const notifications = s.db.notifications.filter(
    (n) =>
      !n.link.startsWith("/memory/") ||
      memories.some((m) => n.link === "/memory/" + m.id),
  );
  return {
    ...s,
    ...s.db,
    notifications,
    user,
    staff: !!user && user.role !== "Student",
    admin: user?.role === "Administrator",
    memories,
  };
}
export function change(fn: (db: Database) => void, msg = "Changes saved") {
  if (live) throw Error("Demo writes disabled");
  const db = produce(useStore.getState().db, fn);
  const persisted = save("records", db);
  useStore.setState({ db });
  if (persisted && msg) toast.success(msg);
}
export function reset() {
  Object.keys(localStorage)
    .filter((k) => k.startsWith("lt:draft:"))
    .forEach((k) => localStorage.removeItem(k));
  localStorage.removeItem("lt:comparison");
  change((d) => Object.assign(d, upgrade(seed())), "Demo restored");
  preference("memory", true);
  save("reset", "");
  session("");
}
export function notify(d: Database, text: string, link: string) {
  d.notifications.unshift({ id: id("N"), date: now(), text, link, read: [] });
}
export function activity(
  d: Database,
  i: Incident,
  text: string,
  file?: string,
) {
  i.updated = now();
  i.events.unshift({
    text,
    date: i.updated,
    user: useStore.getState().uid,
    file,
  });
  notify(d, i.eq + " · " + text, "/incidents/" + i.id);
}
export function sync(d: Database, eq: string) {
  const e = d.equipment.find((e) => e.id === eq)!;
  e.status = d.maintenance.some(
    (j) => j.eq === eq && j.status === "In progress",
  )
    ? statuses[3]
    : d.incidents.some((i) => i.eq === eq && !done(i))
      ? statuses[2]
      : statuses[0];
}
export function statusChange(d: Database, i: Incident, status: string) {
  i.status = status;
  i.resolved = done(i) ? i.resolved || now() : undefined;
  activity(d, i, status);
  sync(d, i.eq);
}
export function record(d: Database, i: Incident, s: TroubleshootingStep) {
  i.steps = i.steps.filter((t) => t.action !== s.action);
  i.steps.push(s);
  if (!done(i))
    i.status =
      s.outcome === "Successful" ? "Awaiting verification" : "Diagnosing";
  sync(d, i.eq);
  activity(d, i, s.outcome + " · " + s.action + " " + s.note, s.file);
  const { uid, memory, online } = useStore.getState();
  if (!memory || !online || s.outcome === "Attempted") return;
  const m: Memory = {
    id: id("MEM"),
    eq: i.eq,
    source: i.id,
    symptom: i.symptom,
    action: s.action,
    type:
      s.outcome === "Successful"
        ? "Successful fix"
        : s.outcome === "Failed"
          ? "Failed attempt"
          : "Technician observation",
    outcome: s.outcome,
    confirmedBy: ["Successful", "Failed"].includes(s.outcome) ? uid : undefined,
    verified:
      ["Successful", "Failed"].includes(s.outcome) &&
      d.users.some((u) => u.id === uid && u.active && u.role !== "Student"),
    date: now(),
    updated: now(),
    hits: 0,
    note: s.note,
    owner: d.users.find((u) => u.id === uid)?.private ? uid : undefined,
  };
  d.memories.unshift(m);
  notify(d, "Memory processed · " + m.eq, "/memory/" + m.id);
}
export async function hash(password: string) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(password)),
    ),
  ).join("-");
}
function repository<
  K extends Exclude<keyof Database, "intelligence" | "stats" | "queue">,
>(key: K): Repository<Database[K][number]> {
  return {
    async list() {
      return useStore.getState().db[key];
    },
    async save(item) {
      change((d) => {
        const rows: Database[K][number][] = d[key];
        const at = rows.findIndex((r) => r.id === item.id);
        if (at < 0) rows.unshift(item);
        else rows[at] = item;
      });
    },
  };
}
export const api: Services & {
  [
    K in Exclude<keyof Database, "intelligence" | "stats" | "queue">
  ]: Repository<Database[K][number]>;
} = {
  users: repository("users"),
  labs: repository("labs"),
  equipment: repository("equipment"),
  incidents: repository("incidents"),
  maintenance: repository("maintenance"),
  notifications: repository("notifications"),
  memories: repository("memories"),
  auth: {
    async login(email, password) {
      if (live) throw Error("Demo login disabled");
      const digest = await hash(password);
      return useStore
        .getState()
        .db.users.find(
          (u) =>
            u.active &&
            u.email === email &&
            (u.passwordHash
              ? u.passwordHash === digest
              : password === "labtrace"),
        );
    },
  },
  analytics: {
    async snapshot() {
      await refresh();
      return useStore.getState().db;
    },
  },
  troubleshooting: {
    async record(key, s) {
      change(
        (d) =>
          record(
            d,
            d.incidents.find((i) => i.id === key)!,
            s,
          ),
        "Outcome recorded",
      );
    },
  },
};

export function jobUpdate(d: Database, j: Database["maintenance"][number]) {
  const old = d.maintenance.find((x) => x.id === j.id);
  const prior = old?.status;
  if (old) Object.assign(old, j);
  else d.maintenance.unshift(j);
  if (j.status !== "Scheduled" || prior === "In progress") sync(d, j.eq);
  notify(d, "Maintenance · " + j.eq + " · " + j.status, "/maintenance");
}

export function createIncident(
  values: Pick<
    Incident,
    | "eq"
    | "title"
    | "symptom"
    | "category"
    | "severity"
    | "start"
    | "file"
    | "inputs"
    | "specialization"
    | "hypotheses"
  >,
  uid: string,
) {
  const key = id("INC"),
    date = now();
  change((d) => {
    d.incidents.unshift({
      ...values,
      id: key,
      date,
      updated: date,
      status: values.category === "Safety" ? "Escalated" : "Open",
      reporter: uid,
      tech: "",
      events: [{ date, text: "Incident reported", user: uid }],
      steps: [],
      retrieved: [],
    });
    sync(d, values.eq);
    notify(
      d,
      (values.severity === "Critical"
        ? "Critical equipment fault"
        : "New incident") +
        " · " +
        values.eq +
        " · " +
        values.title,
      "/incidents/" + key,
    );
    if (d.incidents.filter((i) => i.eq === values.eq).length > 1)
      notify(d, "Recurring fault · " + values.eq, "/equipment/" + values.eq);
  }, "Incident created");
  return key;
}
