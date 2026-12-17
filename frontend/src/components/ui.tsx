import { Dot, LoaderCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { healthLabels, type Health } from '../types'

export function PageHeader({ kicker, title, description, children }: { kicker: string; title: string; description?: string; children?: ReactNode }) {
  return <header className="page-heading"><div><div className="eyebrow">{kicker}</div><h1>{title}</h1>{description && <p>{description}</p>}</div>{children}</header>
}

export function Status({ value }: { value: string }) {
  const label = healthLabels[value as Health] ?? value.replaceAll('_', ' ')
  return <span className={`status status-${value}`}><Dot size={16} strokeWidth={5}/>{label}</span>
}

export function Pending({ error, text = 'Loading workspace…' }: { error?: string; text?: string }) {
  return error ? <p className="notice error" role="alert">{error}</p> : <p className="notice"><LoaderCircle size={17} className="spin"/>{text}</p>
}

export function Empty({ children }: { children: ReactNode }) { return <p className="empty">{children}</p> }

export function dateLabel(date: string) {
  return new Date(/[Z+]|-\d\d:\d\d$/.test(date) ? date : date + 'Z').toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}
