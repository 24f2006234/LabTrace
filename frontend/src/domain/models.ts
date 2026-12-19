export const roles = ["Student", "Technician", "Administrator"] as const;
export type Role = (typeof roles)[number];
export const statuses = [
  "Operational",
  "Attention needed",
  "Fault reported",
  "Under maintenance",
  "Offline",
];
export const stages = [
  "Open",
  "Diagnosing",
  "In progress",
  "Awaiting verification",
  "Resolved",
  "Escalated",
  "Closed",
];
export const severities = ["Low", "Medium", "High", "Critical"];
export const types = [
  "Successful fix",
  "Failed attempt",
  "Temporary workaround",
  "Verified repair",
  "Technician observation",
];
export const categories = [
  "Hardware",
  "Software",
  "Network",
  "Connectivity",
  "Operating system",
  "Peripheral",
  "Safety",
  "Other",
];
export const devices = [
  "Desktop computer",
  "Monitor",
  "Arduino board",
  "Router",
  "Switch",
  "Printer",
  "Laboratory peripheral",
];
export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  lab: string;
  passwordHash?: string;
  mute?: boolean;
  private?: boolean;
}
export interface Laboratory {
  id: string;
  name: string;
  location: string;
  supervisor: string;
  cols: number;
  archived?: boolean;
}
export interface Equipment {
  asset?: import("../services/contracts").Asset;
  manufacturer?: string;
  model?: string;
  os?: string;
  id: string;
  name: string;
  category: string;
  lab: string;
  status: string;
  spec: string;
  archived?: boolean;
}
export interface ActivityEvent {
  date: string;
  user: string;
  text: string;
  file?: string;
}
export interface TroubleshootingStep {
  recordedAt?: string;
  memoryEnabled?: boolean;
  recalled?: boolean;
  action: string;
  outcome: string;
  note: string;
  file?: string;
}
export interface TroubleshootingSession {
  steps: TroubleshootingStep[];
  retrieved: string[];
}
export interface Incident extends TroubleshootingSession {
  sessions?: import("../services/contracts").Summary[];
  inputs?: import("../features/ai/types").Inputs;
  additionalInputs?: import("../features/ai/types").Inputs[];
  specialization?: string;
  hypotheses?: string;
  transfer?: string;

  id: string;
  eq: string;
  title: string;
  symptom: string;
  category: string;
  severity: string;
  start: string;
  date: string;
  updated: string;
  resolved?: string;
  status: string;
  reporter: string;
  tech: string;
  events: ActivityEvent[];
  file?: string;
}
export interface Memory {
  id: string;
  eq: string;
  source: string;
  symptom: string;
  action: string;
  type: string;
  outcome: string;
  verified: boolean;
  invalid?: boolean;
  date: string;
  updated: string;
  hits: number;
  note: string;
  owner?: string;
  confirmedBy?: string;
}
export interface MaintenanceRecord {
  id: string;
  eq: string;
  date: string;
  tech: string;
  status: string;
  note: string;
}
export interface Notification {
  id: string;
  text: string;
  link: string;
  date: string;
  read: string[];
}
export interface Database {
  stats?: import("../services/contracts").Stats;
  queue?: import("../services/contracts").Queue;
  intelligence?: import("../features/ai/types").Intelligence;
  users: User[];
  labs: Laboratory[];
  equipment: Equipment[];
  incidents: Incident[];
  memories: Memory[];
  maintenance: MaintenanceRecord[];
  notifications: Notification[];
}
export const now = () => new Date().toISOString();
export const days = (n: number) =>
  new Date(Date.now() - 86400000 * n).toISOString();
export const id = (prefix: string) =>
  prefix + "-" + crypto.randomUUID().slice(0, 6).toUpperCase();
export const done = (i: Pick<Incident, "status">) =>
  ["Resolved", "Closed"].includes(i.status);
export const rear = "Connect through the rear USB port",
  driver = "Reinstall the device driver";
export const generic = [
  "Inspect the USB cable",
  "Check the COM port",
  "Inspect the device driver",
  "Try a different USB port",
  "Verify connection stability",
];
export function recommend(
  i: TroubleshootingSession,
  mem: Memory[],
  base = generic,
) {
  const usable = mem.filter((m) => !m.invalid);
  const failed = usable
    .filter((m) => m.outcome === "Failed")
    .map((m) => m.action);
  const wins = usable
    .filter((m) => m.outcome === "Successful")
    .sort((a, b) => Number(b.verified) - Number(a.verified))
    .map((m) => m.action);
  return [...new Set([...wins, ...base, ...failed])]
    .filter(
      (a) => !i.steps.some((s) => s.action === a && s.outcome !== "Attempted"),
    )
    .sort((a, b) => Number(failed.includes(a)) - Number(failed.includes(b)));
}
