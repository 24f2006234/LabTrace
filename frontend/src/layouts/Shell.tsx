import { Activity, Boxes, ChevronDown, CircleUserRound, ClipboardList, Database, LayoutGrid, Menu, Search, Settings2, Wrench } from 'lucide-react'
import { createContext, useContext, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { api, useApi } from '../services/api'
import type { Asset, Lab, User } from '../types'

const Workspace = createContext<{ user: User; lab?: Lab; labs: Lab[] } | null>(null)
export function useWorkspace() {
  const workspace = useContext(Workspace)
  if (!workspace) throw new Error('Workspace is unavailable.')
  return workspace
}

export function Brand() {
  return <div className="brand"><span className="brand-icon"><Activity size={23}/></span><div>LabTrace<small>OPERATIONS CONSOLE</small></div></div>
}

const navigation = [
  ['Overview', '/', Activity], ['Laboratories', '/laboratories', LayoutGrid], ['Equipment', '/equipment', Boxes],
  ['Incidents', '/incidents', ClipboardList], ['Maintenance', '/maintenance', Wrench],
  ['Memory Explorer', '/memory', Database], ['Settings', '/settings', Settings2],
] as const

export function Shell({ user, onLogout }: { user: User; onLogout: () => void }) {
  const { data: labs = [] } = useApi<Lab[]>('/laboratories')
  const [selected, setSelected] = useState('')
  const lab = labs.find(item => item.id === selected) ?? labs[0]
  const connection = useApi<{ status: string }>('/memory/status')
  const { data: assets = [] } = useApi<Asset[]>(lab ? `/equipment?lab_id=${lab.id}` : null)
  const [search, setSearch] = useState('')
  const [menu, setMenu] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const navigate = useNavigate()
  const matches = search.trim() ? assets.filter(asset => `${asset.asset_code} ${asset.name}`.toLowerCase().includes(search.toLowerCase())).slice(0, 5) : []
  const status = connection.data?.status ?? (connection.error ? 'unavailable' : 'checking')
  const goTo = (asset: Asset) => { navigate(`/equipment/${asset.id}`); setSearch('') }
  return <Workspace.Provider value={{ user, lab, labs }}>
    <div className="shell">
      <aside className={`sidebar ${menu ? 'expanded' : ''}`}>
        <Link to="/" onClick={() => setMenu(false)}><Brand/></Link>
        <div className="nav-label">Workspace</div>
        <nav>{navigation.filter(([, path]) => path !== '/maintenance' || user.role !== 'student').map(([title, path, Icon]) =>
          <NavLink key={path} to={path} end={path === '/'} onClick={() => setMenu(false)}><Icon size={18}/>{title}</NavLink>)}</nav>
        <div className="sidebar-foot"><span className="live-dot"/><div>LabTrace demo<small>Synthetic laboratory</small></div></div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <button className="mobile-menu icon-button" onClick={() => setMenu(!menu)} aria-label="Toggle navigation"><Menu size={21}/></button>
          <label className="lab-select"><LayoutGrid size={16}/><select value={lab?.id ?? ''} onChange={event => { setSelected(event.target.value); setSearch('') }} aria-label="Current laboratory">
            {labs.length === 0 && <option value="">Select laboratory</option>}
            {labs.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select><ChevronDown size={14}/></label>
          <form className="search" onSubmit={event => { event.preventDefault(); if (matches[0]) goTo(matches[0]) }}>
            <Search size={16}/><input aria-label="Search equipment" placeholder="Search equipment…" value={search} onChange={event => setSearch(event.target.value)}/>
            {!!search.trim() && <div className="search-results">{matches.length ? matches.map(asset => <button type="button" key={asset.id} onClick={() => goTo(asset)}>{asset.asset_code} <small>{asset.name}</small></button>) : <small>No equipment found</small>}</div>}
          </form>
          <button className={`connection ${status}`} onClick={connection.refresh} title="Refresh Geniffy connection"><span className="live-dot"/>Geniffy <span>{status}</span></button>
          <details className="profile"><summary><CircleUserRound size={22}/><span>{user.name}<small>{user.role}</small></span><ChevronDown size={13}/></summary>
            <div className="profile-menu"><Link to="/settings">Settings</Link><button onClick={async () => {
              try { await api('/auth/logout', 'POST'); onLogout() } catch { setLogoutError('Sign-out failed. Try again.') }
            }}>Sign out</button>{logoutError && <small role="alert">{logoutError}</small>}</div>
          </details>
        </header>
        <main className="content"><Outlet/></main>
      </div>
    </div>
  </Workspace.Provider>
}
