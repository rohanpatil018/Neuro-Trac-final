export type { Role, BackendRole, UserPublic, TokenResponse } from './auth'

export type ModuleName = 'speech' | 'eyes' | 'text'

export type KeystrokeEvent = [downMs: number, upMs: number, isBackspace: 0 | 1]

export interface TypingPayload {
  participant: string
  consent: boolean
  text: string
  keys: KeystrokeEvent[]
  seconds: number
}

export interface AttributionItem {
  feature: string
  value: number
  usual: number
  z: number
  points: number
  share_pct: number
}

export interface QualitySchema {
  ok: boolean
  reasons: string[]
}

export interface SessionResult {
  module: ModuleName
  version: string
  features: Record<string, number | null>
  quality: QualitySchema
  status: string
  z: Record<string, number>
  score: number | null
  persistent: string[]
  why: AttributionItem[]
}

export interface HistoryItem extends SessionResult {
  ts: number
}

export interface ReportResponse {
  overall: number | null
  status: string
  modules_used: number
  explanation: string[]
  history: HistoryItem[]
}

export interface DeleteResponse {
  deleted: string
}
