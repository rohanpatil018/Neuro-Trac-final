import type {
  AdminUserRow,
  AuditLogEntry,
  DatasetRecord,
  ModelRegistryEntry,
  ResearchConfig,
  SystemSettings,
} from '../types/admin'
import type { ServiceResult } from '../types/service'
import { unavailableResult } from './http'

export async function listUsers(): Promise<ServiceResult<AdminUserRow[]>> {
  return unavailableResult('Admin user management API is not yet connected on the backend.')
}

export async function listDatasets(): Promise<ServiceResult<DatasetRecord[]>> {
  return unavailableResult('Dataset management API is not yet connected on the backend.')
}

export async function listModels(): Promise<ServiceResult<ModelRegistryEntry[]>> {
  return unavailableResult('Model registry API is not yet connected on the backend.')
}

export async function getResearchConfig(): Promise<ServiceResult<ResearchConfig>> {
  return unavailableResult('Research configuration API is not yet connected on the backend.')
}

export async function listAuditLogs(): Promise<ServiceResult<AuditLogEntry[]>> {
  return unavailableResult('Audit log API is not yet connected on the backend.')
}

export async function getSystemSettings(): Promise<ServiceResult<SystemSettings>> {
  return unavailableResult('System settings API is not yet connected on the backend.')
}
