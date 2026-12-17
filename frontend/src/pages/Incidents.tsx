import { ArrowRight, Database, GitCompareArrows, Wrench } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { dateLabel, Empty, PageHeader, Pending, Status } from '../components/ui'
import { useWorkspace } from '../layouts/Shell'
import { api, errorMessage, useApi } from '../services/api'
import { resultLabels, type Asset, type Comparison, type Incident, type IncidentDetail, type Queue, type Result, type Session, type Workflow } from '../types'

function IncidentRows({ rows }: { rows: Incident[] }) {
  return rows.length ? rows.map(row => <Link key={row.id} className="data-row" to={`/incidents/${row.id}`}><span><strong>{row.symptoms}</strong><small>{row.category} · {row.severity} priority · {dateLabel(row.created_at)}</small></span><Status value={row.status}/><ArrowRight size={15}/></Link>)
    : <Empty>No incidents match this view.</Empty>
}

export function Incidents() {
  const { lab } = useWorkspace()
  const response = useApi<Incident[]>(lab ? `/incidents?lab_id=${lab.id}` : null)
  return <><PageHeader kicker="Operations / Incidents" title="Incidents" description="Track reported issues and confirmed outcomes."><Link className="button primary" to="/incidents/new">Report issue</Link></PageHeader>
    <section className="panel"><h2>Incident log</h2>{response.data ? <IncidentRows rows={response.data}/> : <Pending error={response.error}/>}</section></>
}

export function Report() {
  const [params] = useSearchParams()
  const { lab } = useWorkspace()
  const assets = useApi<Asset[]>(lab ? `/equipment?lab_id=${lab.id}` : null)
  const requested = useApi<Asset>(params.get('asset') ? `/equipment/${params.get('asset')}` : null)
  const available = assets.data ?? []
  const options = requested.data && !available.some(asset => asset.id === requested.data?.id) ? [requested.data, ...available] : available
  const [asset, setAsset] = useState(params.get('asset') ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true); setError('')
    try {
      const report = await api<Incident>('/incidents', 'POST', values)
      navigate(`/incidents/${report.id}`)
    } catch (failure) { setError(errorMessage(failure)) } finally { setBusy(false) }
  }
  return <><PageHeader kicker="Operations / New incident" title="Report an issue" description="Describe the technical symptom and what you were doing when it appeared."/>
    <form className="panel stack narrow" onSubmit={submit}>
      <label>Equipment<select name="equipment_id" required value={asset} onChange={event => setAsset(event.target.value)}><option value="">Choose a workstation</option>{options.map(item => <option key={item.id} value={item.id}>{item.asset_code} · {item.name}</option>)}</select></label>
      <label>Symptom<textarea name="symptoms" rows={4} required maxLength={500} placeholder="An Arduino board disconnects during upload…"/></label>
      <div className="form-grid"><label>Category<select name="category"><option value="usb">USB and peripherals</option><option value="software">Software</option><option value="network">Network</option><option value="display">Display</option><option value="other">Other</option></select></label>
      <label>Severity<select name="severity" defaultValue="medium"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label></div>
      <small>Use synthetic or consented technical information. Leave out names, passwords and personal files.</small>
      {error && <Pending error={error}/>}<button className="button primary" disabled={busy || !options.length}>{busy ? 'Reporting…' : 'Report issue'} <ArrowRight size={16}/></button>
    </form></>
}

const memoryLabels: Record<string, string> = { off: 'History disabled', empty: 'No matching memory yet', retrieved: 'Geniffy briefing received', partial: 'Partial Geniffy response', unavailable: 'Geniffy unavailable' }

function PlanView({ workflow, title }: { workflow: Workflow; title: string }) {
  return <div className="panel comparison-plan"><div className="spread"><h3>{title}</h3><span className="engine-label">{workflow.engine === 'gemini' ? 'Gemini' : 'Local planner'}</span></div>
    <p className="memory-caption"><Database size={15}/> {memoryLabels[workflow.memory_status]}</p>
    <ol className="step-list">{workflow.steps.map(step => <li key={step.id}><strong>{step.title}</strong><small>{step.reason}</small></li>)}</ol>
    {workflow.relevant_observations.map(item => <p className="evidence" key={item.observation}>{item.observation}<small>{item.source.replaceAll('_', ' ')} · {item.verification.replaceAll('_', ' ')}</small></p>)}
  </div>
}

export function IncidentPage() {
  const { id } = useParams()
  const { user } = useWorkspace()
  const incident = useApi<IncidentDetail>(`/incidents/${id}`)
  const [chosen, setChosen] = useState('')
  const [updated, setUpdated] = useState<Session>()
  const [comparison, setComparison] = useState<Comparison>()
  const [memoryOn, setMemoryOn] = useState(true)
  const [share, setShare] = useState(false)
  const [savePrivate, setSavePrivate] = useState(false)
  const [publishLab, setPublishLab] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [repairAction, setRepairAction] = useState('')
  const [repairResult, setRepairResult] = useState('worked')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const defaultSession = incident.data?.sessions[0]?.id
  const sessionId = chosen || defaultSession
  const current = useApi<Session>(sessionId ? `/troubleshooting/${sessionId}` : null)
  const session = updated?.id === sessionId ? updated : current.data
  const eventStatus = useApi<{ events: Session['memory_events'] }>(
    session?.memory_events.some(event => event.scope !== 'user') && incident.data ? `/memory/equipment/${incident.data.equipment_id}` : null,
  )
  const privateStatus = useApi<{ events: Session['memory_events'] }>(
    session?.memory_events.some(event => event.scope === 'user') ? '/memory/me' : null,
  )
  const [memoryRefresh, setMemoryRefresh] = useState(false)
  const scopedEvents = session?.memory_events.map(event => memoryRefresh
    ? (event.scope === 'user' ? privateStatus : eventStatus).data?.events.find(item => item.id === event.id) ?? event : event) ?? []
  function refreshMemory() { setMemoryRefresh(true); eventStatus.refresh(); privateStatus.refresh() }
  const report = incident.data

  async function action<T>(name: string, operation: () => Promise<T>, apply?: (result: T) => void) {
    setBusy(name); setError('')
    try { const result = await operation(); apply?.(result); incident.refresh() }
    catch (failure) { setError(errorMessage(failure)) }
    finally { setBusy('') }
  }

  function switchSession(value: Session) { setUpdated(value); setChosen(value.id) }
  if (!report) return <Pending error={incident.error}/>
  const isStaff = user.role !== 'student'
  const active = report.status !== 'resolved'
  const allowOutcomes = session?.state === 'active' && active
  const currentSteps = session?.workflow.steps ?? []
  return <>
    <PageHeader kicker={`Operations / ${report.equipment.asset_code}`} title="Incident workspace" description={report.symptoms}><Status value={report.status}/></PageHeader>
    <section className="panel spread wrap">
      <div><strong>{report.equipment.asset_code} · {report.equipment.name}</strong><p>{report.category} · {report.severity} priority</p></div>
      <div className="actions">
        {active && <><label className="check"><input type="checkbox" checked={memoryOn} onChange={event => setMemoryOn(event.target.checked)}/>Recall Geniffy memory</label><button className="button primary" disabled={!!busy} onClick={() => action('start', () => api<Session>('/troubleshooting/start', 'POST', { incident_id: id, memory_enabled: memoryOn }), switchSession)}>{busy === 'start' ? 'Retrieving and planning…' : session ? 'Start new workflow' : 'Generate workflow'}</button></>}
        <button className="button" disabled={!!busy} onClick={() => action('compare', () => api<Comparison>('/troubleshooting/compare', 'POST', { incident_id: id }), setComparison)}><GitCompareArrows size={17}/>{busy === 'compare' ? 'Comparing…' : 'Compare memory ON / OFF'}</button>
      </div>
    </section>
    {error && <Pending error={error}/>}
    {comparison && <section className="section"><h2>Same incident, two workflows</h2><p>{comparison.changed ? 'The step order differs. Review the supporting observations in the memory-enabled plan.' : 'The step order is the same for this comparison.'}</p><div className="comparison-grid"><PlanView workflow={comparison.off} title="Memory OFF"/><PlanView workflow={comparison.on} title="Memory ON"/></div></section>}
    {sessionId && !session && <Pending error={current.error}/>}
    {session && <section className="panel">
      <div className="spread wrap"><h2>Ordered workflow</h2><span className="memory-caption"><Database size={16}/>{memoryLabels[session.workflow.memory_status]} · {session.workflow.engine === 'gemini' ? 'Gemini' : 'Local planner'}</span></div>
      {allowOutcomes && <div className="stack outcome-controls"><label className="check"><input type="checkbox" checked={share} onChange={event => setShare(event.target.checked)}/>Share confirmed technical outcomes with equipment memory</label><label className="check"><input type="checkbox" checked={savePrivate} onChange={event => setSavePrivate(event.target.checked)}/>Save confirmed outcomes to my private memory</label><label>Optional incident note<input value={feedback} maxLength={500} onChange={event => setFeedback(event.target.value)} placeholder="Stays in the incident record"/></label></div>}
      {allowOutcomes ? <ol className="workflow-list">{currentSteps.map(step => <li key={step.id}>
        <h3>{step.title}</h3><p>{step.description}</p><small>{step.reason}</small>
        <div className="actions">{(Object.keys(resultLabels) as Result[]).filter(result => isStaff || !step.requires_technician || result === 'unable' || result === 'technician').map(result => <button key={result} className={`button ${result === 'worked' ? 'success' : ''}`} disabled={!!busy} onClick={() => action(step.id, () => api<Session>(`/troubleshooting/${session.id}/outcomes`, 'POST', { action_id: step.id, result, feedback, share_technical_outcome: share, save_private: savePrivate }), value => { switchSession(value); setFeedback(''); setMemoryRefresh(false) })}>{resultLabels[result]}</button>)}</div>
      </li>)}</ol> : <Status value={session.state}/>}
      {session.outcomes.length > 0 && <><h3>Recorded outcomes</h3>{session.outcomes.map(item => <div className="data-row" key={item.id}><span><strong>{item.action}</strong><small>{item.verification.replaceAll('_', ' ')}</small></span>{resultLabels[item.result]}</div>)}</>}
      {scopedEvents.length > 0 && <><div className="spread wrap"><h3>Geniffy processing</h3><button className="button" onClick={refreshMemory}>Refresh processing</button></div>{scopedEvents.map(item => <div className="data-row" key={item.id}><span>{item.scope === 'user' ? 'Private' : item.scope} memory</span><Status value={item.status}/>{['retry', 'queued'].includes(item.status) && <button className="button" disabled={!!busy} onClick={() => action('retry', () => api(`/memory/events/${item.id}/retry`, 'POST'), refreshMemory)}>Retry save</button>}</div>)}</>}
    </section>}
    {active && <section className="panel"><div className="spread wrap"><h2><Wrench size={18}/> Resolution</h2><div className="actions">
      {report.status !== 'escalated' && <button className="button" disabled={!!busy} onClick={() => action('escalate', () => api(`/incidents/${id}/escalate`, 'POST'))}>Escalate to technician</button>}
      {isStaff && <button className="button" disabled={!!busy} onClick={() => action('resolve', () => api(`/incidents/${id}/resolve`, 'POST'))}>Resolve incident</button>}
    </div></div>
    {isStaff && (comparison?.on.steps ?? currentSteps).length > 0 && <form className="stack" onSubmit={event => {
      event.preventDefault(); action('repair', () => api<Session>(`/maintenance/${id}/repair`, 'POST', { action_id: repairAction, result: repairResult, share_technical_outcome: share, publish_to_lab: publishLab, feedback }), switchSession)
    }}><div className="form-grid"><label>Repair action<select required value={repairAction} onChange={event => setRepairAction(event.target.value)}><option value="">Choose action performed</option>{(comparison?.on.steps ?? currentSteps).map(step => <option key={step.id} value={step.id}>{step.title}</option>)}</select></label><label>Verified outcome<select value={repairResult} onChange={event => setRepairResult(event.target.value)}><option value="worked">Worked</option><option value="failed">Did not work</option></select></label></div>
      <label className="check"><input type="checkbox" checked={share} onChange={event => setShare(event.target.checked)}/>Save verified technical outcome to equipment memory</label>
      <label className="check"><input type="checkbox" checked={publishLab} disabled={!share || repairResult !== 'worked'} onChange={event => setPublishLab(event.target.checked)}/>Share verified successful action with the laboratory</label><button className="button primary" disabled={!!busy}>Record verified repair</button></form>}
    </section>}
  </>
}

export function Maintenance() {
  const { lab, user } = useWorkspace()
  const response = useApi<Queue>(lab && user.role !== 'student' ? `/maintenance/queue?lab_id=${lab.id}` : null)
  if (user.role === 'student') return <Pending error="Maintenance is available to technicians and administrators."/>
  return <><PageHeader kicker="Operations / Maintenance" title="Maintenance centre" description="Triage escalations, inspect equipment and record verified repairs."/>
    {!response.data ? <Pending error={response.error}/> : <div className="dashboard-grid"><section className="panel"><h2>Incident queue</h2><IncidentRows rows={response.data.incidents}/></section>
      <section className="panel"><h2>Equipment requiring attention</h2>{response.data.equipment.length ? response.data.equipment.map(item => <Link className="data-row" key={item.id} to={`/equipment/${item.id}`}><strong>{item.asset_code}</strong><Status value={item.status}/></Link>) : <Empty>All assets are operational.</Empty>}</section>
      <section className="panel"><h2>Recurring resolved issues</h2>{response.data.recurring.length ? response.data.recurring.map(item => <Link className="data-row" key={item.equipment_id + item.category} to={`/equipment/${item.equipment_id}`}><strong>{item.category}</strong><span>{item.count} resolved incidents</span></Link>) : <Empty>No equipment has multiple resolved incidents in the same category.</Empty>}</section></div>}
  </>
}
