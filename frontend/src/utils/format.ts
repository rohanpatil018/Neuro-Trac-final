import type { ModuleName } from '../types/api'

export const MODULE_ORDER: ModuleName[] = ['speech', 'eyes', 'text']

export const MODULE_LABELS: Record<ModuleName, string> = {
  speech: 'Speech',
  eyes: 'Eyes',
  text: 'Typing',
}

export function formatFeatureName(name: string): string {
  return name.replace(/_/g, ' ')
}

export function formatTimestamp(ts: number): string {
  return new Date(ts * 1000).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export function getStatusBadgeClass(status: string): string {
  const s = status.toLowerCase()
  if (s.includes('notable')) return 'bg-rose-50 text-rose-800 border-rose-200'
  if (s.includes('watch')) return 'bg-amber-50 text-amber-800 border-amber-200'
  if (s.includes('usual')) return 'bg-brand-50 text-brand-700 border-brand-200'
  return 'bg-slate-100 text-slate-700 border-slate-200'
}
