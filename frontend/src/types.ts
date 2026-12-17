export type Role = 'student' | 'technician' | 'admin'
export type Health = 'operational' | 'attention' | 'faulty' | 'maintenance'
export type User = { id: string; name: string; username: string; role: Role }
export type Lab = { id: string; name: string; building: string; floor: string; description: string }
export type Asset = {
  id: string; laboratory_id: string; asset_code: string; name: string; equipment_type: string
  manufacturer: string; model: string; operating_system: string
  specifications: Record<string, string>; status: Health; position: number
}
export type Incident = { id: string; equipment_id: string; symptoms: string; category: string; severity: string; status: string; created_at: string }
export type Result = 'worked' | 'failed' | 'unable' | 'technician'
export type Outcome = { id: string; action_id: string; action: string; result: Result; verification: string; created_at: string }
export type MemoryEvent = { id: string; incident_id: string; scope: string; source_id?: string; status: string; created_at: string }
export type Step = { id: string; title: string; description: string; reason: string; source: string; requires_technician: boolean }
export type Workflow = {
  issue_summary: string; memory_status: string; engine: string
  steps: Step[]; escalation_required: boolean
  relevant_observations: { observation: string; source: string; verification: string }[]
}
export type Session = { id: string; memory_enabled: boolean; state: string; workflow: Workflow; outcomes: Outcome[]; memory_events: MemoryEvent[] }
export type IncidentDetail = Incident & { equipment: Asset; sessions: Pick<Session, 'id' | 'state' | 'memory_enabled'>[] }
export type AssetDetail = Asset & { incidents: Incident[]; outcomes: Outcome[] }
export type Comparison = { on: Workflow; off: Workflow; changed: boolean }
export type Stats = { total: number; distribution: Record<string, number>; active: number; resolved: number; recent: Incident[]; attention: Asset[]; memories: (MemoryEvent & { equipment_id: string })[] }
export type Queue = { incidents: Incident[]; equipment: Asset[]; recurring: { equipment_id: string; category: string; count: number }[] }
export const healthLabels: Record<Health, string> = { operational: 'Operational', attention: 'Needs attention', faulty: 'Faulty', maintenance: 'Under maintenance' }
export const resultLabels: Record<Result, string> = { worked: 'Worked', failed: 'Did not work', unable: 'Unable to test', technician: 'Requires technician' }
