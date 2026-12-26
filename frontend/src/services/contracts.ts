import type { Incident } from "../domain/models";
export type Role = "student" | "technician" | "admin";
export type Health = "operational" | "attention" | "faulty" | "maintenance";
export type Account = {
  id: string;
  username: string;
  name: string;
  role: Role;
  active: boolean;
  lab_id: string | null;
};
export type Lab = {
  id: string;
  name: string;
  building: string;
  floor: string;
  description: string;
};
export type Asset = {
  id: string;
  laboratory_id: string;
  asset_code: string;
  name: string;
  equipment_type: string;
  manufacturer: string;
  model: string;
  operating_system: string;
  specifications: Record<string, string>;
  status: Health;
  position: number;
};
export type SoftwareSetup = {
  version: number;
  environment: string;
  python_version: string;
  packages: string[];
  verified_at: string;
};
export type Report = {
  id: string;
  user_id: string;
  equipment_id: string;
  symptoms: string;
  category: string;
  severity: string;
  status: string;
  created_at: string;
  resolved_at: string | null;
};
export type Outcome = {
  id: string;
  action: string;
  result: "worked" | "failed" | "technician" | "unable";
  verification: string;
  created_at: string;
};
export type Summary = {
  equipment_successes?: string[];
  id: string;
  state: string;
  incident_id: string;
  created_at: string;
  memory_enabled: boolean;
  mine: boolean;
};
export type Event = {
  id: string;
  incident_id: string;
  scope: string;
  status: string;
  source_id?: string;
  created_at: string;
};
export type Feed = { briefing: string; status: string; events: Event[] };
export type WorkflowObservation = {
  action_id: string;
  source: string;
  observation: string;
  verification: string;
  outcome_id?: string | null;
  recorded_at?: string | null;
  setup_version?: number | null;
  environment?: string | null;
};
export type Workflow = {
  engine: "local" | "gemini";
  memory_status: string;
  issue_summary: string;
  escalation_required: boolean;
  relevant_observations: WorkflowObservation[];
  outdated_observations?: WorkflowObservation[];
  software_setup?: SoftwareSetup | null;
  steps: {
    id: string;
    title: string;
    description: string;
    reason: string;
    source: string;
    requires_technician: boolean;
  }[];
};
export type Session = Omit<Summary, "mine"> & {
  workflow: Workflow;
  setup_changed?: boolean;
  outcomes: Outcome[];
  memory_events: Event[];
};
export type Comparison = { on: Workflow; off: Workflow; changed: boolean };
export type Workspace = {
  users: Account[];
  preferences: { mute?: boolean; private?: boolean; read_ids?: string[] };
  layouts: {
    lab_id: string;
    cols: number;
    supervisor?: string;
    archived: boolean;
  }[];
  archived: string[];
  jobs: {
    id: string;
    equipment_id: string;
    technician_id: string;
    date: string;
    status: string;
    note: string;
    updated_at: string;
  }[];
  details: {
    incident_id: string;
    technician_id?: string;
    details: Partial<
      Pick<
        Incident,
        | "title"
        | "category"
        | "start"
        | "inputs"
        | "file"
        | "specialization"
        | "hypotheses"
      >
    > & { critical?: boolean };
  }[];
  activities: {
    incident_id: string;
    user_id: string;
    text: string;
    created_at: string;
    evidence?: Incident["inputs"];
  }[];
  sessions: Summary[];
  attempts: (Outcome & {
    action_id: string;
    session_id: string;
    incident_id: string;
    shared: boolean;
    feedback: string;
  })[];
};
export type Stats = {
  total: number;
  active: number;
  resolved: number;
  distribution: Partial<Record<Health, number>>;
};
export type Queue = {
  equipment: Asset[];
  incidents: Report[];
  recurring: { equipment_id: string; category: string; count: number }[];
};
