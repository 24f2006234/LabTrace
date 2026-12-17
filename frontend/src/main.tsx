import { lazy, StrictMode, Suspense, useEffect, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { ArrowRight, Monitor, ShieldCheck } from 'lucide-react'
import { Brand, Shell } from './layouts/Shell'
import { IncidentPage, Incidents, Maintenance, Report } from './pages/Incidents'
import { MemoryPage, SettingsPage } from './pages/Memory'
import { Pending } from './components/ui'
import { ApiError, api, errorMessage } from './services/api'
import type { User } from './types'
import './styles.css'

const Overview = lazy(() => import('./pages/Operations').then(page => ({ default: page.Overview })))
const FloorPlan = lazy(() => import('./pages/Operations').then(page => ({ default: page.FloorPlan })))
const EquipmentList = lazy(() => import('./pages/Operations').then(page => ({ default: page.EquipmentList })))
const EquipmentPage = lazy(() => import('./pages/Operations').then(page => ({ default: page.EquipmentPage })))

function SignIn({ onUser }: { onUser: (user: User) => void }) {
  const [role, setRole] = useState('student')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('')
    try { onUser(await api<User>('/auth/login', 'POST', { username: role, password })) }
    catch (failure) { setError(errorMessage(failure)) }
    finally { setBusy(false) }
  }
  return <main className="signin"><div className="signin-frame">
    <section className="signin-identity"><Brand/><div><div className="eyebrow">Laboratory operations</div><h1>Every failure teaches the next user.</h1><p>Find your workstation, troubleshoot an issue, and preserve what worked for the next person.</p></div><div className="signin-meta"><Monitor size={17}/> Synthetic laboratory demo</div></section>
    <section className="signin-form"><ShieldCheck className="sign-icon" size={26}/><h2>Sign in to LabTrace</h2><p>Use a seeded account to enter the operations console.</p><form className="stack" onSubmit={submit}>
      <label>Demo account<select value={role} onChange={event => setRole(event.target.value)}><option value="student">Student</option><option value="technician">Technician</option><option value="admin">Administrator</option></select></label>
      <label>Password<input autoComplete="current-password" type="password" value={password} onChange={event => setPassword(event.target.value)} required/></label>
      {error && <Pending error={error}/>}<button className="button primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}<ArrowRight size={16}/></button>
    </form><small className="demo-hint">Demo password <code>LabTrace-Demo2026!</code></small></section>
  </div></main>
}

function App() {
  const [user, setUser] = useState<User | null | undefined>()
  const [error, setError] = useState('')
  const location = useLocation()
  useEffect(() => {
    const controller = new AbortController()
    api<User>('/auth/me', 'GET', undefined, controller.signal).then(setUser).catch(failure => {
      if (controller.signal.aborted) return
      if (failure instanceof ApiError && failure.status === 401) setUser(null)
      else setError(errorMessage(failure))
    })
    return () => controller.abort()
  }, [])
  if (user === undefined) return <main className="startup"><Pending error={error}/>{error && <button className="button" onClick={() => window.location.reload()}>Retry connection</button>}</main>
  if (!user) return <SignIn onUser={setUser}/>
  return <Suspense fallback={<main className="startup"><Pending/></main>}><Routes location={location}><Route element={<Shell user={user} onLogout={() => setUser(null)}/>}>
    <Route index element={<Overview/>}/><Route path="laboratories" element={<FloorPlan/>}/>
    <Route path="equipment" element={<EquipmentList/>}/><Route path="equipment/:id" element={<EquipmentPage key={location.pathname}/>}/>
    <Route path="incidents" element={<Incidents/>}/><Route path="incidents/new" element={<Report key={location.search}/>}/>
    <Route path="incidents/:id" element={<IncidentPage key={location.pathname}/>}/><Route path="maintenance" element={<Maintenance/>}/>
    <Route path="memory" element={<MemoryPage/>}/><Route path="settings" element={<SettingsPage/>}/>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Route></Routes></Suspense>
}

createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter><App/></BrowserRouter></StrictMode>)
