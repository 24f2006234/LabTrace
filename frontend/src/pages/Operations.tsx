import { ArrowRight, Activity, TriangleAlert, CheckCircle2, Boxes, Database, Monitor, MapPin } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { QRCodeSVG } from 'qrcode.react'
import { dateLabel, Empty, PageHeader, Pending, Status } from '../components/ui'
import { useWorkspace } from '../layouts/Shell'
import { api, errorMessage, useApi } from '../services/api'
import { healthLabels, resultLabels, type Asset, type AssetDetail, type Health, type Stats } from '../types'

const colors: Record<Health, string> = { operational: '#4ed6ac', attention: '#e8b865', faulty: '#f77b81', maintenance: '#83a7e3' }

export function Overview() {
  const { lab } = useWorkspace()
  const { data, error } = useApi<Stats>(lab ? `/dashboard/stats?lab_id=${lab.id}` : null)
  const totals = [
    ['Equipment', data?.total, Boxes],
    ['Operational', data?.distribution.operational ?? 0, CheckCircle2],
    ['Needs attention', data?.distribution.attention ?? 0, TriangleAlert],
    ['Faulty', data?.distribution.faulty ?? 0, Activity],
    ['Active incidents', data?.active, Activity],
    ['Resolved incidents', data?.resolved, CheckCircle2],
  ] as const
  const health = Object.entries(healthLabels).map(([key, label]) => ({ key, label, count: data?.distribution[key] ?? 0 }))
  return <>
    <PageHeader kicker="Infrastructure / Overview" title="Lab operations" description={lab?.name}>
      <Link className="button primary" to="/laboratories">Open floor plan <ArrowRight size={16}/></Link>
    </PageHeader>
    {!data ? <Pending error={error}/> : <>
      <div className="metrics">{totals.map(([label, value, Icon]) => <div className="panel metric" key={label}><div><Icon size={17}/>{label}</div><strong>{value ?? 0}</strong></div>)}</div>
      <div className="dashboard-grid">
        <section className="panel"><h2>Equipment health</h2>
          <div className="health-chart"><div className="chart">
            {data.total > 0 && <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={health} dataKey="count" nameKey="label" cx="50%" cy="50%" innerRadius="64%" outerRadius="95%" stroke="none" paddingAngle={2}>{health.map(item => <Cell key={item.key} fill={colors[item.key as Health]}/>)}</Pie><Tooltip contentStyle={{ background: '#182229', border: '1px solid #34444c', color: '#e7f0f0' }}/></PieChart></ResponsiveContainer>}
            <div className="chart-center"><strong>{data.total}</strong><small>ASSETS</small></div>
          </div><div className="stack">{health.map(item => <div className="spread" key={item.key}><Status value={item.key}/><strong>{item.count}</strong></div>)}</div></div>
        </section>
        <section className="panel"><h2>Technician attention</h2>{!data.attention.length && <Empty>All assets are operational.</Empty>}{data.attention.map(asset => <Link className="data-row" key={asset.id} to={`/equipment/${asset.id}`}><span><strong>{asset.asset_code}</strong><small>{asset.name}</small></span><Status value={asset.status}/><ArrowRight size={15}/></Link>)}</section>
        <section className="panel"><h2>Recent laboratory activity</h2>{!data.recent.length && <Empty>No incidents have been reported in this laboratory yet.</Empty>}{data.recent.map(incident => <Link className="data-row" key={incident.id} to={`/incidents/${incident.id}`}><span><strong>{incident.symptoms}</strong><small>{dateLabel(incident.created_at)}</small></span><Status value={incident.status}/></Link>)}</section>
        <section className="panel"><h2><Database size={18}/> Processed memories</h2>{!data.memories.length && <Empty>Confirmed outcomes appear here after Geniffy finishes processing.</Empty>}{data.memories.map(event => <Link className="data-row" key={event.id} to={`/memory?asset=${event.equipment_id}`}><span><strong>{event.scope} observation</strong><small>{dateLabel(event.created_at)}</small></span><Status value={event.status}/></Link>)}</section>
      </div>
    </>}
  </>
}

export function FloorPlan() {
  const { lab } = useWorkspace()
  const assets = useApi<Asset[]>(lab ? `/laboratories/${lab.id}/equipment` : null)
  const [selection, setSelection] = useState('')
  const [filter, setFilter] = useState<Health | ''>('')
  const active = assets.data?.find(asset => asset.id === selection)
  const details = useApi<AssetDetail>(active ? `/equipment/${active.id}` : null)
  const byPosition = new Map(assets.data?.filter(asset => asset.position < 24).map(asset => [asset.position, asset]))
  return <>
    <PageHeader kicker="Infrastructure / Laboratories" title={lab?.name ?? 'Laboratory floor plan'} description={lab ? `${lab.building} · ${lab.floor} · ${lab.description}` : undefined}/>
    <div className="floor-layout">
      <section className="panel floor-panel">
        <div className="spread wrap"><h2><MapPin size={18}/> Laboratory floor plan</h2><select aria-label="Filter equipment status" value={filter} onChange={event => setFilter(event.target.value as Health | '')}><option value="">All statuses</option>{Object.entries(healthLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div>
        <div className="floor-scroller">
          <div className="floor">
            <div className="floor-front"><span className="entrance">ENTRANCE</span><div className="instructor"><Monitor size={18}/> Instructor desk</div><span className="wall-screen">PRESENTATION WALL</span></div>
            {Array.from({ length: 4 }, (_, row) => <div className="desk-row" key={row}>
              <span className="row-label">{String.fromCharCode(65 + row)}</span>
              {Array.from({ length: 6 }, (_, column) => {
                const asset = byPosition.get(row * 6 + column)
                const matching = asset && (!filter || asset.status === filter)
                return asset ? <button type="button" key={column} disabled={!matching}
                  className={`desk ${asset.status} ${selection === asset.id ? 'selected' : ''}`}
                  aria-label={`${asset.asset_code} · ${healthLabels[asset.status]}`} aria-pressed={selection === asset.id}
                  onClick={() => setSelection(asset.id)}><Monitor size={22}/><span>{asset.asset_code}</span><i/></button>
                  : <span className="desk vacant" key={column}/>
              })}
            </div>)}
            <div className="floor-bottom"><span>REAR AISLE</span><span>{byPosition.size} WORKSTATIONS</span></div>
          </div>
        </div>
        <div className="legend">{Object.keys(healthLabels).map(key => <Status value={key} key={key}/>)}</div>
        {assets.error && <Pending error={assets.error}/>}
      </section>
      <section className="panel asset-side">
        {!active ? <><h2><Monitor size={18}/> Workstation details</h2><Empty>Select a workstation to see its specifications and recent incidents.</Empty></> : <>
          <div className="eyebrow">Selected workstation</div><h2 className="asset-title">{active.asset_code}</h2><Status value={active.status}/>
          <dl className="specs"><div><dt>Model</dt><dd>{active.model}</dd></div><div><dt>Operating system</dt><dd>{active.operating_system}</dd></div>{Object.entries(active.specifications).slice(0, 3).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
          <h3>Recent incidents</h3>{!details.data ? <Pending error={details.error}/> : details.data.incidents.length ? details.data.incidents.slice(0, 3).map(item => <Link className="data-row" key={item.id} to={`/incidents/${item.id}`}><span>{item.symptoms}</span><Status value={item.status}/></Link>) : <Empty>No visible incidents for this workstation.</Empty>}
          <div className="stack"><Link className="button primary" to={`/incidents/new?asset=${active.id}`}>Report issue <ArrowRight size={15}/></Link><Link className="button" to={`/equipment/${active.id}`}>Equipment details</Link><Link className="button" to={`/memory?asset=${active.id}`}>Memory Explorer</Link></div>
        </>}
      </section>
    </div>
  </>
}

export function EquipmentList() {
  const { lab, user } = useWorkspace()
  const assets = useApi<Asset[]>(lab ? `/equipment?lab_id=${lab.id}` : null)
  const [filter, setFilter] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!lab) return
    const form = new FormData(event.currentTarget)
    setBusy(true); setError('')
    try {
      await api(`/laboratories/${lab.id}/equipment`, 'POST', {
        asset_code: form.get('code'), name: form.get('name'), manufacturer: form.get('manufacturer'), model: form.get('model'),
        operating_system: form.get('os'), equipment_type: form.get('type'), status: 'operational',
        specifications: Object.fromEntries(['Processor', 'Memory', 'Storage'].map(field => [field, String(form.get(field) || 'Unspecified')])),
        position: Number(form.get('position')),
      })
      assets.refresh(); setShowAdd(false)
    } catch (failure) { setError(errorMessage(failure)) } finally { setBusy(false) }
  }
  return <><PageHeader kicker="Infrastructure / Inventory" title="Equipment" description="Browse asset condition and maintenance history.">{user.role === 'admin' && <button className="button primary" onClick={() => setShowAdd(!showAdd)}>{showAdd ? 'Close form' : 'Add equipment'}</button>}</PageHeader>
    {showAdd && <form className="panel form-grid" onSubmit={add}>{[['code', 'Asset code'], ['name', 'Name'], ['type', 'Equipment type'], ['manufacturer', 'Manufacturer'], ['model', 'Model'], ['os', 'Operating system'], ['Processor', 'Processor'], ['Memory', 'Memory'], ['Storage', 'Storage']].map(([key, label]) => <label key={key}>{label}<input name={key} required={key === key.toLowerCase()}/></label>)}<label>Position<input type="number" name="position" min={24} max={99} defaultValue={24} required/></label>{error && <Pending error={error}/>}<button className="button primary" disabled={busy}>Add asset</button></form>}
    <section className="panel"><div className="spread"><h2>Asset inventory</h2><input aria-label="Filter equipment" placeholder="Filter by asset or status" value={filter} onChange={event => setFilter(event.target.value)}/></div>
      {!assets.data ? <Pending error={assets.error}/> : assets.data.filter(item => `${item.asset_code} ${item.name} ${healthLabels[item.status]}`.toLowerCase().includes(filter.toLowerCase())).map(asset =>
        <Link className="data-row" key={asset.id} to={`/equipment/${asset.id}`}><span><strong>{asset.asset_code} · {asset.name}</strong><small>{asset.manufacturer} {asset.model}</small></span><Status value={asset.status}/><ArrowRight size={15}/></Link>)}
    </section></>
}

export function EquipmentPage() {
  const { id } = useParams()
  const { user } = useWorkspace()
  const response = useApi<AssetDetail>(`/equipment/${id}`)
  const [error, setError] = useState('')
  const asset = response.data
  if (!asset) return <Pending error={response.error}/>
  return <><PageHeader kicker="Equipment / Asset record" title={`${asset.asset_code} · ${asset.name}`} description={`${asset.manufacturer} ${asset.model} · ${asset.operating_system}`}><Link className="button primary" to={`/incidents/new?asset=${id}`}>Report issue</Link></PageHeader>
    <div className="dashboard-grid">
      <section className="panel"><h2>Condition and specifications</h2><Status value={asset.status}/><dl className="specs">{Object.entries(asset.specifications).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
      {user.role !== 'student' && <label>Update equipment condition<select value={asset.status} onChange={async event => { setError(''); try { await api(`/equipment/${id}/status`, 'PATCH', { status: event.target.value }); response.refresh() } catch (failure) { setError(errorMessage(failure)) } }}>{
        Object.entries(healthLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>}{error && <Pending error={error}/>}</section>
      <section className="panel"><h2>Asset identification</h2><div className="qr"><QRCodeSVG value={window.location.origin + `/equipment/${id}`} size={126} marginSize={2}/></div><div className="actions"><Link className="button" to={`/memory?asset=${id}`}>Explore equipment memory</Link></div></section>
      <section className="panel"><h2>Incident timeline</h2>{!asset.incidents.length && <Empty>No visible incidents.</Empty>}{asset.incidents.map(item => <Link className="data-row" key={item.id} to={`/incidents/${item.id}`}><span><strong>{item.symptoms}</strong><small>{dateLabel(item.created_at)}</small></span><Status value={item.status}/></Link>)}</section>
      <section className="panel"><h2>Confirmed outcomes</h2>{!asset.outcomes.length && <Empty>No outcomes have been recorded for your visible incidents.</Empty>}{asset.outcomes.map(item => <div className="data-row" key={item.id}><span><strong>{item.action}</strong><small>{item.verification.replaceAll('_', ' ')}</small></span>{resultLabels[item.result]}</div>)}</section>
    </div>
  </>
}
