import { Database, RotateCcw, Search, ShieldCheck, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { dateLabel, Empty, PageHeader, Pending, Status } from '../components/ui'
import { useWorkspace } from '../layouts/Shell'
import { api, errorMessage, useApi } from '../services/api'
import type { Asset, MemoryEvent } from '../types'

type MemoryFeed = { status: string; briefing: string; events: MemoryEvent[] }
type Context = { context: string; empty?: boolean; memories?: { id: number; title?: string; text?: string; source?: { title?: string } }[] }

export function MemoryPage() {
  const { lab, user } = useWorkspace()
  const assetList = useApi<Asset[]>(lab ? `/equipment?lab_id=${lab.id}` : null)
  const [params, setParams] = useSearchParams()
  const [question, setQuestion] = useState('')
  const [result, setResult] = useState<{ asset: string; data: Context }>()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [correction, setCorrection] = useState(false)
  const [message, setMessage] = useState('')
  const asset = params.get('asset') || assetList.data?.[0]?.id || ''
  const explicitAsset = useApi<Asset>(params.get('asset') ? `/equipment/${params.get('asset')}` : null)
  const options = assetList.data ?? []
  const known = explicitAsset.data && !options.some(item => item.id === explicitAsset.data?.id) ? [explicitAsset.data, ...options] : options
  const feed = useApi<MemoryFeed>(asset ? `/memory/equipment/${asset}` : null)

  async function run(operation: () => Promise<void>) {
    setError(''); setPending(true); setMessage('')
    try { await operation() } catch (failure) { setError(errorMessage(failure)) } finally { setPending(false) }
  }

  function search(event: FormEvent) {
    event.preventDefault()
    run(async () => {
      const response = await api<{ context: Context }>(`/memory/equipment/${asset}/query`, 'POST', { question })
      setResult({ asset, data: response.context })
    })
  }

  function correct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    if (!window.confirm('Replace the selected equipment memory with this confirmed technical correction?')) return
    run(async () => {
      await api('/memory/correct', 'POST', { equipment_id: asset, memory_id: Number(data.get('memory_id')), text: data.get('text'), confirmed_technical: true })
      setResult(undefined); feed.refresh(); setMessage('Correction submitted to Geniffy.')
    })
  }

  return <><PageHeader kicker="Knowledge / Geniffy" title="Memory Explorer" description="Inspect the institutional evidence available to a workstation."/>
    <section className="panel spread wrap"><label>Equipment scope<select value={asset} onChange={event => { setParams({ asset: event.target.value }); setError(''); setMessage('') }}><option value="">Choose equipment</option>{known.map(item => <option key={item.id} value={item.id}>{item.asset_code} · {item.name}</option>)}</select></label>
      <button className="button" onClick={feed.refresh} disabled={!asset}><RotateCcw size={16}/> Refresh briefing and events</button></section>
    <div className="dashboard-grid">
      <section className="panel"><div className="spread"><h2><Database size={18}/> Equipment briefing</h2>{feed.data && <Status value={feed.data.status}/>}</div>
        {feed.error ? <Pending error={feed.error}/> : feed.data?.briefing ? <p className="briefing">{feed.data.briefing}</p> : <Empty>{feed.data?.status === 'unavailable' ? 'Geniffy did not return a briefing. Check the connection and retry.' : feed.data?.status === 'empty' ? 'No saved observations have been returned for this asset.' : 'Choose equipment or wait for the briefing.'}</Empty>}
      </section>
      <section className="panel"><h2>Ask equipment memory</h2><form className="stack" onSubmit={search}><label>Technical question<input value={question} required maxLength={500} onChange={event => setQuestion(event.target.value)} placeholder="Which checks have resolved USB disconnects?"/></label><button className="button primary" disabled={pending || !asset}><Search size={16}/> Retrieve context</button></form>
        {result?.asset === asset && <><p className="briefing">{result.data.context || 'No relevant context returned.'}</p>{result.data.memories?.map(memory => <div className="data-row" key={memory.id}><span>{memory.title || memory.text || `Memory ${memory.id}`}<small>Memory {memory.id}{memory.source?.title ? ` · ${memory.source.title}` : ''}</small></span></div>)}</>}
      </section>
      <section className="panel"><h2>Processing history</h2>{!feed.data?.events.length && <Empty>No Geniffy sources are tracked for this equipment yet.</Empty>}{feed.data?.events.map(event => <div className="data-row" key={event.id}><span><strong>{event.scope} memory</strong><small>{dateLabel(event.created_at)}{event.source_id ? ` · Source ${event.source_id}` : ''}</small></span><Link to={`/incidents/${event.incident_id}`}>Incident</Link><Status value={event.status}/></div>)}</section>
      {user.role !== 'student' && <section className="panel"><div className="spread"><h2>Correct an observation</h2><button className="button" onClick={() => setCorrection(!correction)}>{correction ? 'Close' : 'Correct memory'}</button></div>
        {correction && <form className="stack" onSubmit={correct}><label>Geniffy memory ID<input type="number" name="memory_id" required min={1}/></label><label>Corrected observation<textarea name="text" required maxLength={500} rows={3}/></label><label className="check"><input type="checkbox" required/>Confirmed technical information with no personal data</label><button className="button primary" disabled={!asset || pending}>Submit correction</button></form>}
      </section>}
    </div>
    {message && <p className="notice" role="status">{message}</p>}{error && <Pending error={error}/>}
  </>
}

export function SettingsPage() {
  const { user } = useWorkspace()
  const history = useApi<MemoryFeed>('/memory/me')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function forget() {
    if (!window.confirm('Permanently clear your private LabTrace Geniffy space?')) return
    setBusy(true); setError(''); setMessage('')
    try { await api('/memory/me', 'DELETE'); history.refresh(); setMessage('Your private LabTrace memory has been cleared.') }
    catch (failure) { setError(errorMessage(failure)) }
    finally { setBusy(false) }
  }
  return <><PageHeader kicker="Workspace / Preferences" title="Settings"/>
    <div className="dashboard-grid"><section className="panel"><h2>Signed-in account</h2><dl className="specs"><div><dt>Name</dt><dd>{user.name}</dd></div><div><dt>Username</dt><dd>{user.username}</dd></div><div><dt>Role</dt><dd>{user.role}</dd></div></dl></section>
      <section className="panel"><h2><ShieldCheck size={18}/> Private memory</h2><p>View confirmed outcomes you saved privately to Geniffy.</p>
        {history.error ? <Pending error={history.error}/> : history.data?.briefing
          ? <p className="briefing">{history.data.briefing}</p>
          : <Empty>{history.data?.status === 'unavailable' ? 'Geniffy could not retrieve private history.' : history.data ? 'No private history yet.' : 'Retrieving private history…'}</Empty>}
        {history.data?.events.map(event => <div className="data-row" key={event.id}><Link to={`/incidents/${event.incident_id}`}>{dateLabel(event.created_at)}</Link><Status value={event.status}/></div>)}
        <div className="actions"><button className="button" onClick={history.refresh}><RotateCcw size={16}/> Refresh history</button><button className="button danger" onClick={forget} disabled={busy}><Trash2 size={16}/> Forget me</button></div></section></div>
    {message && <p className="notice" role="status">{message}</p>}{error && <Pending error={error}/>}
  </>
}
