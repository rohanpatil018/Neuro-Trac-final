export type { Role, BackendRole, UserPublic, TokenResponse } from './auth'

export type ModuleName = 'speech' | 'eyes' | 'text'

export type KeystrokeEvent = [downMs: number, upMs: number, isBackspace: 0 | 1]

export interface TypingPayload {
  participant: string
  consent: boolean
  text: string
  keys: KeystrokeEvent[]
  seconds: number
  prompt_id?: string | null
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
  prompt_id?: string | null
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

export interface QualityLogItem {
  id: number
  pid: string
  module: ModuleName
  version: string
  ts: number
  ok: boolean
  reasons: string[]
}

export interface QualityReportResponse {
  participant: string
  total: int_or_num
  accepted: int_or_num
  rejected: int_or_num
  items: QualityLogItem[]
}

type int_or_num = number

export interface ParticipantSummaryItem {
  participant_id: string
  session_count: number
  accepted_count: number
  rejected_count: number
  modules_present: ModuleName[]
  latest_ts: number | null
  latest_prompt_id?: string | null
}

export interface ParticipantsResponse {
  participants: ParticipantSummaryItem[]
}

export interface ExperimentalShapItem {
  feature: string
  value: number
  shap_value: number
  direction: 'increases' | 'decreases'
}

export interface ExperimentalModelResponse {
  available: boolean
  experimental: boolean
  label: string
  status: string
  reason: string | null
  model_name: string | null
  probability: number | null
  intercept?: number | null
  logit?: number | null
  contribution_method?: string
  contribution_note?: string
  shap: ExperimentalShapItem[]
  note: string
}
