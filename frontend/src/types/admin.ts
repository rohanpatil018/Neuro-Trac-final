import type { Role } from './auth'

export interface AdminUserRow {
  id: number
  email: string
  role: Role
  active: boolean
  created_at: number
}

export interface DatasetRecord {
  id: string
  name: string
  modality: 'speech' | 'eyes' | 'text' | 'multimodal'
  person_count: number | null
  recording_count: number | null
  status: 'ready' | 'pending' | 'archived'
}

export interface ModelRegistryEntry {
  id: string
  name: string
  version: string
  modality: 'speech' | 'eyes' | 'text' | 'multimodal'
  experimental: true
  status: 'active' | 'candidate' | 'unavailable'
  metrics_summary: string
}

export interface ResearchConfig {
  baseline_sessions: number
  watch_threshold: number
  notable_threshold: number
  mad_floor_ratio: number
  require_consent: boolean
}

export interface AuditLogEntry {
  id: string
  timestamp: number
  actor_email: string
  action: string
  target: string
}

export interface SystemSettings {
  environment: string
  storage_backend: 'local' | 's3'
  store_raw_media: boolean
  rag_enabled: boolean
  ml_enabled: boolean
}
